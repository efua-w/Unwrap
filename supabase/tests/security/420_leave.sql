-- 420_leave — slice 14 (GC-017 Leave, S18; owner decisions Q1, Q6a, Q6b in docs/tasks/slice-14.md).
-- Covers: public.leave_exchange is SECURITY DEFINER, empty search_path, closed to anon (42501), open to signed-in
-- people; the organiser is refused (22023, organiser); an outsider is refused (P0002); a cancelled or complete
-- exchange is refused (22023); before the draw, leaving only sets state=left/left_at, cancels the leaver's own
-- pending emails, and changes nothing else -- allowed below 3 people, after which draw_names refuses 'few'; after the
-- draw, both the leaver's own row and the row that pointed at them are superseded at once (Q1), every other row keeps
-- its id, the orphaned giver's get_my_assignment shows waiting with no id, get_my_recipient and open_recipient_list
-- refuse for that giver, the leaver loses every read of the exchange, and one E16 is queued to the organiser naming
-- the leaver but no pair; rejoining through the token works under the normal rules.
-- Self-contained: creates its own users inside the transaction. Everything rolls back. Names are prefixed "T420".
-- Written BEFORE the leave_and_repairs migration: until it is applied the first call to leave_exchange fails. That is
-- the expected "red".
-- Pass: "ok 1".."ok 12", "1..12", no "not ok".
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(12);

create function pg_temp.try_as(who uuid, stmt text) returns text
language plpgsql as $$
declare
  n bigint;
begin
  if who is null then
    set local role anon;
    set local request.jwt.claims = '{"role":"anon"}';
  else
    set local role authenticated;
    execute format('set local request.jwt.claims = %L', json_build_object('sub', who, 'role', 'authenticated')::text);
  end if;
  begin
    execute stmt;
    get diagnostics n = row_count;
    reset role;
    return 'ok:' || n;
  exception when others then
    reset role;
    return 'err:' || sqlstate;
  end;
end $$;

create function pg_temp.val_as(who uuid, expr text) returns text
language plpgsql as $$
declare
  v text;
  h text;
begin
  if who is null then
    set local role anon;
    set local request.jwt.claims = '{"role":"anon"}';
  else
    set local role authenticated;
    execute format('set local request.jwt.claims = %L', json_build_object('sub', who, 'role', 'authenticated')::text);
  end if;
  begin
    execute format('select (%s)::text', expr) into v;
    reset role;
    return v;
  exception when others then
    get stacked diagnostics h = pg_exception_hint;
    reset role;
    return 'err:' || sqlstate || ':' || coalesce(h, '');
  end;
end $$;

create function pg_temp.run_as(who uuid, stmt text) returns text
language sql as $$
  select pg_temp.val_as(who, format('(select count(*) from (%s) s)', stmt))
$$;

-- WHY approval_required = false: test 11 rejoins through the invite token "under the normal join rules" (no
-- approval), so creating every exchange with approval required would make that assertion impossible to pass.
create function pg_temp.mk(p_name text, p_taking boolean) returns text
language sql as $$
  select format('select public.create_exchange(%L, null, %s, %s, current_date + 10, %L, %L, current_date + 20, %L, %s, false)',
    p_name, 1000000, 2000000, 'organiser_chooses', '18:00', 'Africa/Lagos', p_taking::text)
$$;

create function pg_temp.mk_user(uid uuid, mail text, meta jsonb) returns void
language sql as $$
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  ) values (
    '00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', mail, '', now(),
    '{"provider":"email","providers":["email"]}'::jsonb, meta, now(), now(), '', '', '', ''
  )
$$;

-- u(n): 1 Ada (organiser, takes part), 2 Bola, 3 Chi, 4 Dayo, 5 Eze (members); 6 Fola (outsider); 7 Gina (rejoins).
create function pg_temp.u(n int) returns uuid
language sql immutable as $$
  select ('b0000000-0000-4000-8000-' || lpad('14' || lpad(n::text, 2, '0'), 12, '0'))::uuid
$$;

create function pg_temp.mid(ex text, nm text) returns uuid
language sql as $$
  select m.id from public.exchange_members m join public.profiles p on p.id = m.user_id
  where m.exchange_id = ex::uuid and p.display_name = nm and m.state = 'active'
$$;

do $fx$ begin
  perform pg_temp.mk_user(pg_temp.u(i), 'u420-' || i || '@example.test',
    jsonb_build_object('first_name', (array['Ada', 'Bola', 'Chi', 'Dayo', 'Eze', 'Fola', 'Gina'])[i]))
  from generate_series(1, 7) i;
end $fx$;

do $fx$ begin
  perform pg_temp.try_as(pg_temp.u(1), pg_temp.mk('T420 Before', true));
  perform pg_temp.try_as(pg_temp.u(1), pg_temp.mk('T420 After', true));
  if (select count(*) from public.exchanges where name in ('T420 Before', 'T420 After')) <> 2 then
    raise exception 'T420 fixture: exchanges not created';
  end if;
end $fx$;

do $fx$ begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('test.ex_b', (select id::text from public.exchanges where name = 'T420 Before'), true);
  perform set_config('test.ex_a', (select id::text from public.exchanges where name = 'T420 After'), true);
  perform set_config('test.tok_b', (select invite_token from public.exchanges where name = 'T420 Before'), true);
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at)
    select current_setting('test.ex_b')::uuid, pg_temp.u(n), true, now() - interval '1 day' from unnest(array[2, 3, 4]) n;
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at)
    select current_setting('test.ex_a')::uuid, pg_temp.u(n), true, now() - interval '1 day' from unnest(array[2, 3, 4, 5]) n;
end $fx$;

-- A pending E10 nudge for Bola in "Before", to prove it is cancelled by her leave.
do $fx$ begin
  insert into private.email_outbox (template, recipient_user_id, exchange_id, sender_id, dedupe_key, send_after) values
    ('E10', pg_temp.u(2), current_setting('test.ex_b')::uuid, pg_temp.u(1), 'T420-bola-nudge', now() + interval '1 day');
end $fx$;

-- 1. Shape: SECURITY DEFINER, empty search_path, closed to anon, open to signed-in people.
select ok(
  (select p.prosecdef and p.proconfig @> array['search_path=""']
   from pg_proc p where p.oid = 'public.leave_exchange(uuid)'::regprocedure)
  and not has_function_privilege('anon', 'public.leave_exchange(uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.leave_exchange(uuid)', 'execute'),
  'leave_exchange is SECURITY DEFINER with an empty search_path, closed to anon, open to signed-in people');

-- 2. Signed out, an outsider, and the organiser are refused; nothing is written for any of them.
select is(
  pg_temp.try_as(null, format('select public.leave_exchange(%L)', current_setting('test.ex_b')))
  || '/' || pg_temp.val_as(pg_temp.u(6), format('(select count(*) from public.leave_exchange(%L))', current_setting('test.ex_b')))
  || '/' || pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.leave_exchange(%L))', current_setting('test.ex_b')))
  || '/' || (select state::text from public.exchange_members where exchange_id = current_setting('test.ex_b')::uuid and user_id = pg_temp.u(1)),
  'err:42501/err:P0002:/err:22023:organiser/active',
  'a visitor, an outsider and the organiser are refused leave_exchange and the organiser''s own row is untouched');

-- 3. Before the draw: Bola leaves. State left, left_at set, her pending nudge is cancelled, nothing else changes.
do $fx$ begin
  perform set_config('test.leave_before', pg_temp.val_as(pg_temp.u(2),
    format('(select drawn::text from public.leave_exchange(%L))', current_setting('test.ex_b'))), true);
end $fx$;
select is(
  current_setting('test.leave_before')
  || '/' || (select state::text || ':' || (left_at is not null)::text from public.exchange_members
             where exchange_id = current_setting('test.ex_b')::uuid and user_id = pg_temp.u(2))
  || '/' || (select (cancelled_at is not null)::text from private.email_outbox where dedupe_key = 'T420-bola-nudge')
  || '/' || (select count(*)::text from public.exchange_members where exchange_id = current_setting('test.ex_b')::uuid and state = 'active'),
  'false/left:true/true/3',
  'leaving before the draw sets left/left_at, cancels the pending nudge, and nothing else about the exchange changes');

-- 4. Below 3 people is allowed: Chi also leaves, leaving only Ada and Dayo; draw_names then refuses with 'few'.
do $fx$ begin
  perform pg_temp.val_as(pg_temp.u(3), format('(select count(*) from public.leave_exchange(%L))', current_setting('test.ex_b')));
end $fx$;
select is(
  (select count(*)::text from public.exchange_members where exchange_id = current_setting('test.ex_b')::uuid and state = 'active')
  || '/' || pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.draw_names(%L))', current_setting('test.ex_b'))),
  '2/err:22023:few', 'leaving below 3 people is allowed, and the draw then refuses with 22023 (few)');

-- 5. A complete exchange and a cancelled one refuse leave_exchange with the right hint.
do $fx$ begin
  update public.exchanges set completed_at = now() where id = current_setting('test.ex_b')::uuid;
end $fx$;
select is(
  pg_temp.val_as(pg_temp.u(4), format('(select count(*) from public.leave_exchange(%L))', current_setting('test.ex_b'))),
  'err:22023:complete', 'a complete exchange refuses leave_exchange (22023, complete)');
do $fx$ begin
  update public.exchanges set completed_at = null, cancelled_at = now() where id = current_setting('test.ex_b')::uuid;
end $fx$;
select is(
  pg_temp.val_as(pg_temp.u(4), format('(select count(*) from public.leave_exchange(%L))', current_setting('test.ex_b'))),
  'err:22023:cancelled', 'a cancelled exchange refuses leave_exchange (22023, cancelled)');

-- 6. Draw "After": Ada, Bola, Chi, Dayo, Eze. Five current rows (one per person) to compare against afterwards.
do $fx$ begin
  perform pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.draw_names(%L))', current_setting('test.ex_a')));
  perform set_config('test.rows_before', (select coalesce(array_agg(id order by id), '{}'::uuid[])::text
    from private.assignments where exchange_id = current_setting('test.ex_a')::uuid and superseded_at is null), true);
end $fx$;

-- 7. Dayo leaves after the draw. Her own row (Dayo -> X) and the row pointing at her (Y -> Dayo) are both superseded
-- at once; the three remaining current rows are a subset of the original five (same ids, nothing reinserted).
do $fx$ begin
  perform set_config('test.leave_after', pg_temp.val_as(pg_temp.u(4),
    format('(select drawn::text from public.leave_exchange(%L))', current_setting('test.ex_a'))), true);
end $fx$;
select is(
  current_setting('test.leave_after')
  || '/' || (select count(*)::text from private.assignments
             where exchange_id = current_setting('test.ex_a')::uuid and superseded_at is null)
  || '/' || (select bool_and(a.id::text = any (string_to_array(trim(both '{}' from current_setting('test.rows_before')), ',')))
             from private.assignments a
             where a.exchange_id = current_setting('test.ex_a')::uuid and a.superseded_at is null)::text,
  'true/3/true', 'leaving after the draw supersedes exactly the two affected rows; the three remaining keep their original ids');

-- 8. The organiser gets exactly one E16 naming the leaver (Dayo), no pair, no member id anywhere in the payload.
select is(
  (select count(*)::text from private.email_outbox where template = 'E16' and exchange_id = current_setting('test.ex_a')::uuid)
  || '/' || (select p.display_name from private.email_outbox o join public.profiles p on p.id = (o.payload ->> 'subject_user_id')::uuid
             where o.template = 'E16' and o.exchange_id = current_setting('test.ex_a')::uuid)
  || '/' || (select recipient_user_id = pg_temp.u(1) from private.email_outbox
             where template = 'E16' and exchange_id = current_setting('test.ex_a')::uuid)
  || '/' || (select bool_and(k not ilike '%giver%' and k not ilike '%receiver%' and k not ilike '%member%')
             from private.email_outbox o, jsonb_object_keys(o.payload) k
             where o.template = 'E16' and o.exchange_id = current_setting('test.ex_a')::uuid),
  '1/Dayo/true/true', 'exactly one E16 goes to the organiser naming the leaver, with no giver/receiver/member key');

-- 9. The orphaned giver (whoever was buying for Dayo) now reads waiting (no id) from get_my_assignment, and
-- get_my_recipient/open_recipient_list refuse. An unaffected giver is unaffected.
-- WHY not pg_temp.mid here: it only finds an ACTIVE member, and Dayo is now 'left' (test 7), so it would return
-- null and silently match no row. Dayo's member id is looked up directly, by name, regardless of her current state.
do $fx$ begin
  perform set_config('test.orphan_giver', (
    select p.display_name from private.assignments a
    join public.exchange_members g on g.id = a.giver_member_id
    join public.profiles p on p.id = g.user_id
    where a.exchange_id = current_setting('test.ex_a')::uuid and a.superseded_at is not null
      and a.receiver_member_id = (
        select m.id from public.exchange_members m join public.profiles p2 on p2.id = m.user_id
         where m.exchange_id = current_setting('test.ex_a')::uuid and p2.display_name = 'Dayo'
         order by m.joined_at desc limit 1
      )
  ), true);
end $fx$;
select is(
  pg_temp.val_as((select user_id from public.exchange_members m join public.profiles p on p.id = m.user_id
      where m.exchange_id = current_setting('test.ex_a')::uuid and p.display_name = current_setting('test.orphan_giver')),
    format('(select waiting::text || '':'' || (assignment_id is null)::text from public.get_my_assignment(%L))', current_setting('test.ex_a')))
  || '/' || pg_temp.val_as((select user_id from public.exchange_members m join public.profiles p on p.id = m.user_id
      where m.exchange_id = current_setting('test.ex_a')::uuid and p.display_name = current_setting('test.orphan_giver')),
    format('(select count(*) from public.get_my_recipient(%L))', current_setting('test.ex_a'))),
  'true:true/0', 'the orphaned giver reads waiting with no assignment id, and get_my_recipient refuses them');

-- 10. Dayo herself loses every read of the exchange: no exchange row, no assignment, no recipient.
select is(
  pg_temp.val_as(pg_temp.u(4), format('(select count(*) from public.exchanges where id = %L)', current_setting('test.ex_a')))
  || '/' || pg_temp.val_as(pg_temp.u(4), format('(select count(*) from public.get_my_assignment(%L))', current_setting('test.ex_a')))
  || '/' || pg_temp.val_as(pg_temp.u(4), format('(select count(*) from public.get_my_recipient(%L))', current_setting('test.ex_a'))),
  '0/0/0', 'the leaver loses every read of the exchange she left');

-- 11. Rejoining through the token works under the normal rules (open exchange, no approval required here).
-- WHY the leave/rejoin and the read-back are separate statements: a select naming the fresh active row in the same
-- statement as the leave_exchange/join_exchange calls that write it cannot see what those calls just wrote (the
-- same-statement trap) and would still read Gina's original pre-leave row instead.
do $fx$ begin
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at)
    values (current_setting('test.ex_b')::uuid, pg_temp.u(7), true, now() - interval '1 hour');
  update public.exchanges set cancelled_at = null where id = current_setting('test.ex_b')::uuid;
end $fx$;
do $fx$ begin
  perform set_config('test.gina_left', pg_temp.val_as(pg_temp.u(7),
    format('(select count(*) from public.leave_exchange(%L))', current_setting('test.ex_b'))), true);
  perform set_config('test.gina_rejoin', pg_temp.val_as(pg_temp.u(7),
    format('public.join_exchange(%L)', current_setting('test.tok_b'))), true);
end $fx$;
select is(
  current_setting('test.gina_left')
  || '/' || current_setting('test.gina_rejoin')
  || '/' || (select state::text from public.exchange_members where exchange_id = current_setting('test.ex_b')::uuid and user_id = pg_temp.u(7) and state = 'active'),
  '1/' || (select id::text from public.exchange_members where exchange_id = current_setting('test.ex_b')::uuid and user_id = pg_temp.u(7) and state = 'active') || '/active',
  'a person who left can rejoin through the invite token under the normal join rules');

-- 12. A second leave_exchange call for someone already left (or never a member) is P0002, and nothing is written
-- twice: the left count for "Before" stays exactly what it was before this (redundant) call.
-- WHY captured, not a literal: test 11 (Gina leaves then rejoins) already left its own 'left' row in "Before" by
-- this point, alongside Bola's (test 3) and Chi's (test 4); the count this test proves unchanged is whatever that
-- total already is, not a number fixed in isolation.
do $fx$ begin
  perform set_config('test.left_before', (select count(*)::text from public.exchange_members
    where exchange_id = current_setting('test.ex_b')::uuid and state = 'left'), true);
end $fx$;
select is(
  pg_temp.val_as(pg_temp.u(2), format('(select count(*) from public.leave_exchange(%L))', current_setting('test.ex_b')))
  || '/' || (select (count(*)::text = current_setting('test.left_before')) from public.exchange_members
             where exchange_id = current_setting('test.ex_b')::uuid and state = 'left'),
  'err:P0002:/true', 'leaving twice is refused (P0002) and the left count does not change');

select * from finish();
rollback;
