-- 445_remove_after_draw — slice 14 (GCO-007 Edge "Removing someone after the draw"; owner decision Q15 in
-- docs/tasks/slice-14.md: remove_member runs the inline rematch when one is possible, otherwise leaves the repair as
-- a block, either way with no E16, since the organiser made the change themselves).
-- Covers: remove_member is allowed while drawn and after the gift day; refused once complete or cancelled (as
-- before, refused for the organiser's own row and an inactive member); the removed person's own row and the row
-- that pointed at them are superseded; a feasible rematch runs inline in the same call, with no E16 queued; when no
-- rematch is possible, the repair is left as a block for the organiser (also no E16); E12 is queued exactly as
-- before either way.
-- Self-contained: creates its own users inside the transaction. Everything rolls back. Names are prefixed "T445".
-- Written BEFORE the leave_and_repairs migration: until it is applied remove_member's new behaviour cannot be
-- proven, and this test is expected to fail (red) until then.
-- Pass: "ok 1".."ok 10", "1..10", no "not ok".
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(10);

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

-- u(n): 1 Ada (organiser of R, takes part), 2-4 Bola/Chi/Dayo (R members: a single 4-cycle, no mutual pair, so
-- removing Bola always needs exactly a rematch); 5 Eze (organiser of X, exchange with no repair possible: removing
-- the one giver who had drawn their partner mutually forces a redraw block instead).
create function pg_temp.u(n int) returns uuid
language sql immutable as $$
  select ('b0000000-0000-4000-8000-' || lpad('18' || lpad(n::text, 2, '0'), 12, '0'))::uuid
$$;

create function pg_temp.mid(ex text, nm text) returns uuid
language sql as $$
  select m.id from public.exchange_members m join public.profiles p on p.id = m.user_id
  where m.exchange_id = ex::uuid and p.display_name = nm and m.state = 'active'
$$;

do $fx$ begin
  perform pg_temp.mk_user(pg_temp.u(i), 'u445-' || i || '@example.test',
    jsonb_build_object('first_name', (array['Ada', 'Bola', 'Chi', 'Dayo', 'Eze', 'Fola', 'Gina', 'Hugo'])[i]))
  from generate_series(1, 8) i;
end $fx$;

do $fx$ begin
  perform pg_temp.try_as(pg_temp.u(1), pg_temp.mk('T445 R', true));
  perform pg_temp.try_as(pg_temp.u(5), pg_temp.mk('T445 X', true));
  if (select count(*) from public.exchanges where name in ('T445 R', 'T445 X')) <> 2 then
    raise exception 'T445 fixture: exchanges not created';
  end if;
end $fx$;

do $fx$ begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('test.ex_r', (select id::text from public.exchanges where name = 'T445 R'), true);
  perform set_config('test.ex_x', (select id::text from public.exchanges where name = 'T445 X'), true);
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at)
    select current_setting('test.ex_r')::uuid, pg_temp.u(n), true, now() - interval '1 day' from unnest(array[2, 3, 4]) n;
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at)
    select current_setting('test.ex_x')::uuid, pg_temp.u(n), true, now() - interval '1 day' from unnest(array[6, 7, 8]) n;
  -- R: a single 4-cycle Ada->Bola->Chi->Dayo->Ada (no mutual pair, so removing Bola always rematches).
  insert into private.assignments (exchange_id, giver_member_id, receiver_member_id, draw_round, kind) values
    (current_setting('test.ex_r')::uuid, pg_temp.mid(current_setting('test.ex_r'), 'Ada'), pg_temp.mid(current_setting('test.ex_r'), 'Bola'), 1, 'full'),
    (current_setting('test.ex_r')::uuid, pg_temp.mid(current_setting('test.ex_r'), 'Bola'), pg_temp.mid(current_setting('test.ex_r'), 'Chi'), 1, 'full'),
    (current_setting('test.ex_r')::uuid, pg_temp.mid(current_setting('test.ex_r'), 'Chi'), pg_temp.mid(current_setting('test.ex_r'), 'Dayo'), 1, 'full'),
    (current_setting('test.ex_r')::uuid, pg_temp.mid(current_setting('test.ex_r'), 'Dayo'), pg_temp.mid(current_setting('test.ex_r'), 'Ada'), 1, 'full');
  -- X: two mutual pairs Eze<->Fola, Gina<->Hugo (GCO-011's own "had drawn each other" case), so removing Fola forces
  -- a redraw, which remove_member must leave as a block (Q15), never attempting a rematch that cannot exist.
  insert into private.assignments (exchange_id, giver_member_id, receiver_member_id, draw_round, kind) values
    (current_setting('test.ex_x')::uuid, pg_temp.mid(current_setting('test.ex_x'), 'Eze'), pg_temp.mid(current_setting('test.ex_x'), 'Fola'), 1, 'full'),
    (current_setting('test.ex_x')::uuid, pg_temp.mid(current_setting('test.ex_x'), 'Fola'), pg_temp.mid(current_setting('test.ex_x'), 'Eze'), 1, 'full'),
    (current_setting('test.ex_x')::uuid, pg_temp.mid(current_setting('test.ex_x'), 'Gina'), pg_temp.mid(current_setting('test.ex_x'), 'Hugo'), 1, 'full'),
    (current_setting('test.ex_x')::uuid, pg_temp.mid(current_setting('test.ex_x'), 'Hugo'), pg_temp.mid(current_setting('test.ex_x'), 'Gina'), 1, 'full');
  update public.exchanges set draw_round = 1 where id in (current_setting('test.ex_r')::uuid, current_setting('test.ex_x')::uuid);
end $fx$;

-- 1. remove_member keeps its existing refusals: the organiser's own row, and a non-active member.
select is(
  pg_temp.run_as(pg_temp.u(1), format('select public.remove_member(%L)', pg_temp.mid(current_setting('test.ex_r'), 'Ada')))
  || '/' || (select state from public.exchange_members where id = pg_temp.mid(current_setting('test.ex_r'), 'Ada')),
  'err:22023:organiser/active', 'the organiser still cannot remove themself (22023, organiser)');

-- 2. remove_member is allowed while drawn: Bola is removed from R. Her own row (Bola->Chi) and the row pointing at
-- her (Ada->Bola) are both superseded, every other row keeps its id, and a feasible rematch runs inline in the same
-- call -- no separate confirm needed -- with E12 queued and NO E16 (Q15: the organiser made this change themself).
do $fx$ begin
  perform set_config('test.rows_before_r', (select coalesce(array_agg(id order by id), '{}'::uuid[])::text
    from private.assignments where exchange_id = current_setting('test.ex_r')::uuid and superseded_at is null
      and giver_member_id <> pg_temp.mid(current_setting('test.ex_r'), 'Bola')
      and receiver_member_id <> pg_temp.mid(current_setting('test.ex_r'), 'Bola')), true);
end $fx$;
select is(
  pg_temp.run_as(pg_temp.u(1), format('select public.remove_member(%L)', pg_temp.mid(current_setting('test.ex_r'), 'Bola'))),
  '1', 'removing Bola runs without error');

-- 3. Confirm the state, the kept rows, the inline rematch and the two emails (one E12, none E16) in detail.
select is(
  (select state::text from public.exchange_members m join public.profiles p on p.id = m.user_id
   where m.exchange_id = current_setting('test.ex_r')::uuid and p.display_name = 'Bola')
  || '/' || (select bool_and(a.id::text = any (string_to_array(trim(both '{}' from current_setting('test.rows_before_r')), ',')))
             from private.assignments a
             where a.exchange_id = current_setting('test.ex_r')::uuid and a.superseded_at is null and a.kind = 'full')::text
  || '/' || (select count(*)::text from private.assignments
             where exchange_id = current_setting('test.ex_r')::uuid and superseded_at is null and kind = 'rematch')
  || '/' || (select count(*)::text from private.email_outbox o join public.profiles p on p.id = o.recipient_user_id
             where o.template = 'E12' and o.exchange_id = current_setting('test.ex_r')::uuid and p.display_name = 'Bola')
  || '/' || (select count(*)::text from private.email_outbox
             where template = 'E16' and exchange_id = current_setting('test.ex_r')::uuid),
  'removed/true/1/1/0',
  'Bola is removed, the untouched rows keep their ids, exactly one inline rematch row is written, E12 goes to Bola, and no E16 is queued');

-- 4. get_repair_status for R shows no repair pending: the inline rematch already resolved it.
select is(
  pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.get_repair_status(%L))', current_setting('test.ex_r'))),
  '0', 'no repair is pending for R after the inline rematch');

-- 5. In X, removing Fola (one half of a mutual pair) orphans Eze both ways (the GCO-011 "had drawn each other"
-- case): no rematch is attempted (none exists), the repair is left as a block, and still no E16.
do $fx$ begin
  perform set_config('test.fola_id', pg_temp.mid(current_setting('test.ex_x'), 'Fola')::text, true);
end $fx$;
select is(
  pg_temp.run_as(pg_temp.u(5), format('select public.remove_member(%L)', current_setting('test.fola_id'))),
  '1', 'removing Fola from X runs without error even though no rematch is possible');

select is(
  (select state::text from public.exchange_members m join public.profiles p on p.id = m.user_id
   where m.exchange_id = current_setting('test.ex_x')::uuid and p.display_name = 'Fola')
  || '/' || pg_temp.val_as(pg_temp.u(5), format('(select kind from public.get_repair_status(%L))', current_setting('test.ex_x')))
  || '/' || (select count(*)::text from private.email_outbox o join public.profiles p on p.id = o.recipient_user_id
             where o.template = 'E12' and o.exchange_id = current_setting('test.ex_x')::uuid and p.display_name = 'Fola')
  || '/' || (select count(*)::text from private.email_outbox
             where template = 'E16' and exchange_id = current_setting('test.ex_x')::uuid),
  'removed/redraw/1/0',
  'Fola is removed, the kind is redraw (left for the organiser), E12 goes to Fola, and no E16 is queued');

-- 6. The organiser can still confirm the left-over repair afterwards through the ordinary repair functions
-- (fix_pairs refuses, since the kind is redraw, not rematch) -- proving remove_member really left it pending rather
-- than silently dropping it.
select is(
  pg_temp.val_as(pg_temp.u(5), format('(select count(*) from public.fix_pairs(%L))', current_setting('test.ex_x'))),
  'err:22023:nothing', 'fix_pairs still refuses the left-over X repair (it is a redraw, not a rematch)');

-- 7. remove_member is refused once complete or cancelled (as before), even after the gift day it would otherwise be
-- allowed, and it is refused for an inactive member (already removed).
select is(
  pg_temp.run_as(pg_temp.u(5), format('select public.remove_member(%L)', current_setting('test.fola_id'))),
  'err:22023:inactive', 'removing someone already removed refuses with 22023 (inactive)');
do $fx$ begin
  update public.exchanges set completed_at = now() where id = current_setting('test.ex_r')::uuid;
end $fx$;
select is(
  pg_temp.run_as(pg_temp.u(1), format('select public.remove_member(%L)', pg_temp.mid(current_setting('test.ex_r'), 'Chi'))),
  'err:22023:closed', 'remove_member refuses once the exchange is complete (22023, closed)');
do $fx$ begin
  update public.exchanges set completed_at = null, cancelled_at = now() where id = current_setting('test.ex_r')::uuid;
end $fx$;
select is(
  pg_temp.run_as(pg_temp.u(1), format('select public.remove_member(%L)', pg_temp.mid(current_setting('test.ex_r'), 'Chi'))),
  'err:22023:cancelled', 'remove_member refuses once the exchange is cancelled (22023, cancelled)');

select * from finish();
rollback;
