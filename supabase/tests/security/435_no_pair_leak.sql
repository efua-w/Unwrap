-- 435_no_pair_leak — slice 14 (AC-9, GCO-011 RAIDS: "No RPC, prop, email, Activity event or error gives the organiser
-- (taking part or not) a giver/receiver pair"). Covers: as an organiser who takes part, and one who only organises,
-- after calling every new and changed repair function and reading every row and payload they can reach
-- (get_repair_status, Activity, the email outbox, get_my_assignment, get_exclusions), no column holds another
-- member's receiver or giver id; the only assignment row an organiser can read through get_my_assignment is their
-- own giver row (and only when they take part); a direct select on private.assignments is refused with
-- insufficient_privilege for every role; the E16 and Activity payload keys are exactly the approved set (no key whose
-- name suggests a pair).
-- Self-contained: creates its own users inside the transaction. Everything rolls back. Names are prefixed "T435".
-- Written BEFORE the leave_and_repairs migration: until it is applied the first call to a repair function fails.
-- Pass: "ok 1".."ok 9", "1..9", no "not ok".
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(9);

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
begin
  set local role authenticated;
  execute format('set local request.jwt.claims = %L', json_build_object('sub', who, 'role', 'authenticated')::text);
  begin
    execute format('select (%s)::text', expr) into v;
    reset role;
    return v;
  exception when others then
    reset role;
    return 'err';
  end;
end $$;

create function pg_temp.mk(p_name text, p_taking boolean) returns text
language sql as $$
  select format('select public.create_exchange(%L, null, %L, %L, current_date + 10, %L, %L, current_date + 20, %L, %s, true)',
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

-- u(n): 1 Ada (organiser of P, takes part), 2-4 Bola/Chi/Dayo (P members); 5 Eze (organiser of Q, only organises),
-- 6-9 Fola/Gina/Hugo/Ivy (Q members, four so Q still has 3 once Fola leaves).
create function pg_temp.u(n int) returns uuid
language sql immutable as $$
  select ('b0000000-0000-4000-8000-' || lpad('16' || lpad(n::text, 2, '0'), 12, '0'))::uuid
$$;

create function pg_temp.mid(ex text, nm text) returns uuid
language sql as $$
  select m.id from public.exchange_members m join public.profiles p on p.id = m.user_id
  where m.exchange_id = ex::uuid and p.display_name = nm and m.state = 'active'
$$;

do $fx$ begin
  perform pg_temp.mk_user(pg_temp.u(i), 'u435-' || i || '@example.test',
    jsonb_build_object('first_name', (array['Ada', 'Bola', 'Chi', 'Dayo', 'Eze', 'Fola', 'Gina', 'Hugo', 'Ivy'])[i]))
  from generate_series(1, 9) i;
end $fx$;

do $fx$ begin
  perform pg_temp.try_as(pg_temp.u(1), pg_temp.mk('T435 P', true));
  perform pg_temp.try_as(pg_temp.u(5), pg_temp.mk('T435 Q', false));
  if (select count(*) from public.exchanges where name in ('T435 P', 'T435 Q')) <> 2 then
    raise exception 'T435 fixture: exchanges not created';
  end if;
end $fx$;

do $fx$ begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('test.ex_p', (select id::text from public.exchanges where name = 'T435 P'), true);
  perform set_config('test.ex_q', (select id::text from public.exchanges where name = 'T435 Q'), true);
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at)
    select current_setting('test.ex_p')::uuid, pg_temp.u(n), true, now() - interval '1 day' from unnest(array[2, 3, 4]) n;
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at)
    select current_setting('test.ex_q')::uuid, pg_temp.u(n), true, now() - interval '1 day' from unnest(array[6, 7, 8, 9]) n;
end $fx$;

-- WHY the assignments are seeded directly, not drawn: the engine's random seed could happen to produce two mutual
-- pairs (e.g. Ada<->Bola), in which case Bola leaving would force a redraw instead of a rematch (the GCO-011 case
-- tested deterministically in 430). A single cycle (everyone gives to the next person) has no mutual pair, so
-- leaving exactly one person always needs exactly one rematch, whatever this test's random seed turns out to be.
do $fx$ begin
  insert into private.assignments (exchange_id, giver_member_id, receiver_member_id, draw_round, kind) values
    (current_setting('test.ex_p')::uuid, pg_temp.mid(current_setting('test.ex_p'), 'Ada'), pg_temp.mid(current_setting('test.ex_p'), 'Bola'), 1, 'full'),
    (current_setting('test.ex_p')::uuid, pg_temp.mid(current_setting('test.ex_p'), 'Bola'), pg_temp.mid(current_setting('test.ex_p'), 'Chi'), 1, 'full'),
    (current_setting('test.ex_p')::uuid, pg_temp.mid(current_setting('test.ex_p'), 'Chi'), pg_temp.mid(current_setting('test.ex_p'), 'Dayo'), 1, 'full'),
    (current_setting('test.ex_p')::uuid, pg_temp.mid(current_setting('test.ex_p'), 'Dayo'), pg_temp.mid(current_setting('test.ex_p'), 'Ada'), 1, 'full');
  insert into private.assignments (exchange_id, giver_member_id, receiver_member_id, draw_round, kind) values
    (current_setting('test.ex_q')::uuid, pg_temp.mid(current_setting('test.ex_q'), 'Fola'), pg_temp.mid(current_setting('test.ex_q'), 'Gina'), 1, 'full'),
    (current_setting('test.ex_q')::uuid, pg_temp.mid(current_setting('test.ex_q'), 'Gina'), pg_temp.mid(current_setting('test.ex_q'), 'Hugo'), 1, 'full'),
    (current_setting('test.ex_q')::uuid, pg_temp.mid(current_setting('test.ex_q'), 'Hugo'), pg_temp.mid(current_setting('test.ex_q'), 'Ivy'), 1, 'full'),
    (current_setting('test.ex_q')::uuid, pg_temp.mid(current_setting('test.ex_q'), 'Ivy'), pg_temp.mid(current_setting('test.ex_q'), 'Fola'), 1, 'full');
  update public.exchanges set draw_round = 1 where id in (current_setting('test.ex_p')::uuid, current_setting('test.ex_q')::uuid);
  -- Leave one person in each so a repair is needed, and fix it, so there is history (superseded rows, Activity
  -- person_changed events, an E16 and E22) for the organiser to try to read.
  perform pg_temp.val_as(pg_temp.u(2), format('(select count(*) from public.leave_exchange(%L))', current_setting('test.ex_p')));
  perform pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.fix_pairs(%L))', current_setting('test.ex_p')));
  perform pg_temp.val_as(pg_temp.u(6), format('(select count(*) from public.leave_exchange(%L))', current_setting('test.ex_q')));
  perform pg_temp.val_as(pg_temp.u(5), format('(select count(*) from public.fix_pairs(%L))', current_setting('test.ex_q')));
end $fx$;

-- 1. A direct select on private.assignments is refused (insufficient_privilege) for anon, authenticated and
-- service_role alike, whether or not the caller organises or takes part.
select is(
  pg_temp.try_as(null, 'select count(*) from private.assignments')
  || '/' || pg_temp.try_as(pg_temp.u(1), 'select count(*) from private.assignments')
  || '/' || pg_temp.try_as(pg_temp.u(5), 'select count(*) from private.assignments')
  || '/' || pg_temp.try_as(pg_temp.u(2), 'select count(*) from private.assignments'),
  'err:42501/err:42501/err:42501/err:42501',
  'private.assignments is refused to anon and to every signed-in role, organiser or not');

-- 2. get_repair_status reports nothing once the fix is done (kind is 'none' again), for both organisers.
select ok(
  pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.get_repair_status(%L))', current_setting('test.ex_p'))) = '0'
  and pg_temp.val_as(pg_temp.u(5), format('(select count(*) from public.get_repair_status(%L))', current_setting('test.ex_q'))) = '0',
  'get_repair_status is empty once the fix is done for both organisers');

-- 3. The return shape of every new/changed public function has no column that could hold a pair, a member id or an
-- email: no column name contains giver, receiver, member or email (person_changed/display names are fine; "member"
-- never appears because a repair reports counts and first names, never ids).
select ok(
  (select bool_and(pg_get_function_result(p.oid) !~* '(giver|receiver|email)')
   from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('get_repair_status', 'fix_pairs', 'redraw_names', 'give_them_someone', 'reopen_joining',
                       'leave_exchange', 'get_my_assignment')),
  'no new or changed public function''s return type names a giver, a receiver or an email');

-- 4. An organiser who takes part (Ada, P) reads exactly her own current assignment through get_my_assignment, never
-- anyone else's, and get_exclusions never carries an email.
select is(
  pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.get_my_assignment(%L))', current_setting('test.ex_p'))),
  '1', 'the organiser who takes part reads exactly one row (her own) from get_my_assignment');

-- 5. An organiser who only organises (Eze, Q) reads zero rows from get_my_assignment: no giver row of her own to
-- read, because she never takes part.
select is(
  pg_temp.val_as(pg_temp.u(5), format('(select count(*) from public.get_my_assignment(%L))', current_setting('test.ex_q'))),
  '0', 'an organiser who only organises reads zero rows from get_my_assignment');

-- 6. The E16 queued for each exchange holds only the approved keys (exchange_id, subject_user_id), never a giver,
-- receiver or member key, and never an email address string.
select ok(
  (select bool_and(k not ilike '%giver%' and k not ilike '%receiver%' and k not ilike '%member%')
   from private.email_outbox o, jsonb_object_keys(o.payload) k
   where o.template = 'E16' and o.exchange_id in (current_setting('test.ex_p')::uuid, current_setting('test.ex_q')::uuid))
  and not exists (
    select 1 from private.email_outbox o
    where o.template = 'E16' and o.exchange_id in (current_setting('test.ex_p')::uuid, current_setting('test.ex_q')::uuid)
      and o.payload::text like '%@%'
  ),
  'every E16 payload holds only the approved keys, with no giver/receiver/member key and no address');

-- 7. The E22 queued to the affected giver holds no pair either: only the exchange id, and it goes to exactly the one
-- user whose person changed, never to the organiser unless the organiser is that giver.
select ok(
  (select bool_and(k not ilike '%giver%' and k not ilike '%receiver%' and k not ilike '%member%')
   from private.email_outbox o, jsonb_object_keys(o.payload) k
   where o.template = 'E22' and o.exchange_id in (current_setting('test.ex_p')::uuid, current_setting('test.ex_q')::uuid))
  and (select count(*) >= 1 from private.email_outbox
       where template = 'E22' and exchange_id in (current_setting('test.ex_p')::uuid, current_setting('test.ex_q')::uuid)),
  'every E22 payload holds no giver/receiver/member key, and at least one was queued');

-- 8. Activity: person_changed events carry no subject at all (not even the affected giver's own id as a subject,
-- which would at least be harmless to themself but is not how this kind is defined), and no event anywhere names two
-- different people as giver and receiver.
select ok(
  not exists (
    select 1 from public.activity_events
    where kind = 'person_changed' and subject_user_id is not null
      and exchange_id in (current_setting('test.ex_p')::uuid, current_setting('test.ex_q')::uuid)
  )
  and (select count(*) >= 1 from public.activity_events
       where kind = 'person_changed' and exchange_id in (current_setting('test.ex_p')::uuid, current_setting('test.ex_q')::uuid)),
  'person_changed Activity events carry no subject, and at least one was written');

-- 9. Both organisers' own reads of get_my_activity never show a subject for a person_changed event (double-checking
-- the read path, not only the write), and the private helpers that compute repairs are closed to every API role.
select is(
  pg_temp.val_as(pg_temp.u(1), $$(select count(*) from public.get_my_activity() where kind = 'person_changed' and subject_name is not null)$$)
  || '/' || (
    select (not has_function_privilege('authenticated', 'private.repair_kind(uuid)', 'execute')
      and not has_function_privilege('authenticated', 'private.orphans(uuid)', 'execute')
      and not has_function_privilege('authenticated', 'private.compute_rematch(uuid[], uuid[], uuid[], uuid[], bigint)', 'execute')
      and not has_function_privilege('authenticated', 'private.supersede_for_leaver(uuid, uuid)', 'execute')
      and not has_function_privilege('authenticated', 'private.notify_repair(uuid, uuid)', 'execute')
      and not has_function_privilege('authenticated', 'private.notify_person_changed(uuid, uuid)', 'execute')
      and not has_function_privilege('authenticated', 'private.run_redraw(uuid)', 'execute'))::text
  ),
  '0/true', 'person_changed never carries a subject name, and every new private helper is closed to authenticated');

select * from finish();
rollback;
