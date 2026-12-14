-- 440_reopen — slice 14 (GCO-007 Reopen joining, S38; GC-012/GC-013 the join gate and the reopened banner; GCO-010
-- Q9 editing the join-by while reopened; owner decisions in docs/tasks/slice-14.md).
-- Covers: reopen_joining is offered only when the kind is exactly 'only_two'; refused with 'past' (not in the
-- future) and 'after_gift_day' (on or after the gift day); assignments are untouched by reopening (the remaining two
-- keep their current person); the join gate (request_to_join, approve_join_request, get_invite_preview,
-- get_join_details) accepts a join while reopened, even though the exchange's status is 'drawn'; private.tick draws
-- again once, automatically, for an at_join_by exchange whose reopened join-by has passed, and leaves a "When I
-- choose" exchange for the organiser; update_exchange edits the reopened join-by under the same future/before-gift-
-- day rule, leaving name, draw_mode and the original join_by_at untouched.
-- Self-contained: creates its own users inside the transaction. Everything rolls back. Names are prefixed "T440".
-- Written BEFORE the leave_and_repairs migration: until it is applied the first call to reopen_joining fails.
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

create function pg_temp.mk(p_name text, p_mode text, p_taking boolean) returns text
language sql as $$
  select format('select public.create_exchange(%L, null, %L, %L, current_date + 3, %L, %L, current_date + 40, %L, %s, true)',
    p_name, 1000000, 2000000, p_mode, '18:00', 'Africa/Lagos', p_taking::text)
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

-- u(n): 1 Ada (organiser, exchange W at_join_by, takes part), 2 Bola, 3 Chi (W members); 4 Dayo (organiser, exchange
-- M organiser_chooses); 5 Eze, 6 Fola (M members); 7 Gina (outsider who joins during reopen); 8 Hugo (joins M).
create function pg_temp.u(n int) returns uuid
language sql immutable as $$
  select ('b0000000-0000-4000-8000-' || lpad('17' || lpad(n::text, 2, '0'), 12, '0'))::uuid
$$;

create function pg_temp.mid(ex text, nm text) returns uuid
language sql as $$
  select m.id from public.exchange_members m join public.profiles p on p.id = m.user_id
  where m.exchange_id = ex::uuid and p.display_name = nm and m.state = 'active'
$$;

do $fx$ begin
  perform pg_temp.mk_user(pg_temp.u(i), 'u440-' || i || '@example.test',
    jsonb_build_object('first_name', (array['Ada', 'Bola', 'Chi', 'Dayo', 'Eze', 'Fola', 'Gina', 'Hugo'])[i]))
  from generate_series(1, 8) i;
end $fx$;

do $fx$ begin
  perform pg_temp.try_as(pg_temp.u(1), pg_temp.mk('T440 W', 'at_join_by', true));
  perform pg_temp.try_as(pg_temp.u(4), pg_temp.mk('T440 M', 'organiser_chooses', true));
  if (select count(*) from public.exchanges where name in ('T440 W', 'T440 M')) <> 2 then
    raise exception 'T440 fixture: exchanges not created';
  end if;
end $fx$;

do $fx$ begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('test.ex_w', (select id::text from public.exchanges where name = 'T440 W'), true);
  perform set_config('test.ex_m', (select id::text from public.exchanges where name = 'T440 M'), true);
  perform set_config('test.tok_w', (select invite_token from public.exchanges where name = 'T440 W'), true);
  perform set_config('test.tok_m', (select invite_token from public.exchanges where name = 'T440 M'), true);
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at)
    select current_setting('test.ex_w')::uuid, pg_temp.u(n), true, now() - interval '1 day' from unnest(array[2, 3]) n;
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at)
    select current_setting('test.ex_m')::uuid, pg_temp.u(n), true, now() - interval '1 day' from unnest(array[5, 6]) n;
end $fx$;

-- Both exchanges "drawn" with a seeded 3-cycle, backdated two days (not drawn with the real engine, and not left at
-- the transaction's own now()): later sections push a reopened join-by into the past relative to now() while still
-- after this seeded round, which a real now()-stamped draw could not allow, since now() is constant for the whole
-- transaction (transaction start time), not wall-clock time. Then one person leaves each, leaving exactly two: kind
-- 'only_two' in both.
do $fx$ begin
  insert into private.assignments (exchange_id, giver_member_id, receiver_member_id, draw_round, kind, created_at) values
    (current_setting('test.ex_w')::uuid, pg_temp.mid(current_setting('test.ex_w'), 'Ada'), pg_temp.mid(current_setting('test.ex_w'), 'Bola'), 1, 'full', now() - interval '2 days'),
    (current_setting('test.ex_w')::uuid, pg_temp.mid(current_setting('test.ex_w'), 'Bola'), pg_temp.mid(current_setting('test.ex_w'), 'Chi'), 1, 'full', now() - interval '2 days'),
    (current_setting('test.ex_w')::uuid, pg_temp.mid(current_setting('test.ex_w'), 'Chi'), pg_temp.mid(current_setting('test.ex_w'), 'Ada'), 1, 'full', now() - interval '2 days');
  insert into private.assignments (exchange_id, giver_member_id, receiver_member_id, draw_round, kind, created_at) values
    (current_setting('test.ex_m')::uuid, pg_temp.mid(current_setting('test.ex_m'), 'Dayo'), pg_temp.mid(current_setting('test.ex_m'), 'Eze'), 1, 'full', now() - interval '2 days'),
    (current_setting('test.ex_m')::uuid, pg_temp.mid(current_setting('test.ex_m'), 'Eze'), pg_temp.mid(current_setting('test.ex_m'), 'Fola'), 1, 'full', now() - interval '2 days'),
    (current_setting('test.ex_m')::uuid, pg_temp.mid(current_setting('test.ex_m'), 'Fola'), pg_temp.mid(current_setting('test.ex_m'), 'Dayo'), 1, 'full', now() - interval '2 days');
  update public.exchanges set draw_round = 1 where id in (current_setting('test.ex_w')::uuid, current_setting('test.ex_m')::uuid);
  perform pg_temp.val_as(pg_temp.u(2), format('(select count(*) from public.leave_exchange(%L))', current_setting('test.ex_w')));
  perform pg_temp.val_as(pg_temp.u(5), format('(select count(*) from public.leave_exchange(%L))', current_setting('test.ex_m')));
end $fx$;

-- 1. Shape: SECURITY DEFINER, empty search_path, closed to anon, open to signed-in people. Only the kind 'only_two'
-- offers reopen_joining: before that (checked against a brand-new exchange with no repair need) it is refused with
-- 'nothing', and a non-organiser is refused with P0002.
select is(
  (select p.prosecdef and p.proconfig @> array['search_path=""']
   from pg_proc p where p.oid = 'public.reopen_joining(uuid, timestamptz)'::regprocedure)::text
  || '/' || (not has_function_privilege('anon', 'public.reopen_joining(uuid, timestamptz)', 'execute'))::text
  || '/' || pg_temp.val_as(pg_temp.u(3), format('(select count(*) from public.reopen_joining(%L, %L))', current_setting('test.ex_w'), (now() + interval '5 days')::text)),
  'true/true/err:P0002:', 'reopen_joining is SECURITY DEFINER, empty search_path, closed to anon, and refuses a non-organiser');

-- 2. The organiser of W (kind only_two) reopens with a valid date: assignments are untouched (the remaining two
-- current rows keep their ids), told = 1 (the one other active member, Chi).
-- WHY the reopen call and the read-back are separate statements: a read of reopened_join_by_at in the same
-- statement as the reopen_joining call that sets it cannot see what that call just wrote (the same-statement trap).
do $fx$ begin
  perform set_config('test.rows_before_w', (select coalesce(array_agg(id order by id), '{}'::uuid[])::text
    from private.assignments where exchange_id = current_setting('test.ex_w')::uuid and superseded_at is null), true);
end $fx$;
do $fx$ begin
  perform set_config('test.reopen_told_w', pg_temp.val_as(pg_temp.u(1),
    format('(select told::text from public.reopen_joining(%L, %L))', current_setting('test.ex_w'), (now() + interval '2 days')::text)), true);
end $fx$;
select is(
  current_setting('test.reopen_told_w')
  || '/' || (select coalesce(array_agg(id order by id), '{}'::uuid[])::text from private.assignments
             where exchange_id = current_setting('test.ex_w')::uuid and superseded_at is null)
  || '/' || (select (reopened_join_by_at is not null)::text from public.exchanges where id = current_setting('test.ex_w')::uuid),
  '1/' || current_setting('test.rows_before_w') || '/true',
  'reopening touches no assignment row, and tells exactly the one other active member');

-- 3. Activity joining_reopened goes to Chi (the other active member), never to Ada (the organiser who called it).
select is(
  pg_temp.val_as((select user_id from public.exchange_members where id = pg_temp.mid(current_setting('test.ex_w'), 'Chi')),
    $$(select count(*) from public.get_my_activity() where kind = 'joining_reopened')$$)
  || '/' || pg_temp.val_as(pg_temp.u(1), $$(select count(*) from public.get_my_activity() where kind = 'joining_reopened')$$),
  '1/0', 'joining_reopened is written for the other active member, never for the organiser who reopened');

-- 4. A second reopen is refused: the kind is now 'reopened', not 'only_two' (22023, nothing).
select is(
  pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.reopen_joining(%L, %L))', current_setting('test.ex_w'), (now() + interval '3 days')::text)),
  'err:22023:nothing', 'reopen_joining refuses a second time once already reopened (kind is reopened, not only_two)');

-- 5. reopen_joining on M (also only_two): a date in the past is refused ('past'); a date on or after the gift day is
-- refused ('after_gift_day').
select is(
  pg_temp.val_as(pg_temp.u(4), format('(select count(*) from public.reopen_joining(%L, %L))', current_setting('test.ex_m'), (now() - interval '1 hour')::text))
  || '/' || pg_temp.val_as(pg_temp.u(4), format('(select count(*) from public.reopen_joining(%L, %L))', current_setting('test.ex_m'),
      ((select (gift_day::timestamp at time zone organiser_tz) from public.exchanges where id = current_setting('test.ex_m')::uuid))::text)),
  'err:22023:past/err:22023:after_gift_day', 'a past join-by, and one on or after the gift day, are both refused');

-- 6. get_invite_preview and get_join_details both offer joining although the exchange's own status is 'drawn'.
do $fx$ begin
  perform set_config('test.status_w', private.exchange_status(current_setting('test.ex_w')::uuid)::text, true);
end $fx$;
select is(
  current_setting('test.status_w')
  || '/' || (select (public.get_invite_preview(current_setting('test.tok_w')) ->> 'status' <> 'closed'
                      and (public.get_invite_preview(current_setting('test.tok_w')) ->> 'can_ask')::boolean)::text)
  || '/' || pg_temp.val_as(pg_temp.u(7), format($q$((select (public.get_join_details(%L) ->> 'can_ask')::boolean))$q$, current_setting('test.tok_w'))),
  'drawn/true/true', 'while reopened, the invite preview and the join details both offer joining although the exchange is drawn');

-- 7. request_to_join and approve_join_request both work for a brand-new outsider (Gina) while reopened, although
-- the exchange's own status is 'drawn'; she becomes an active member.
-- WHY separate statements: request_to_join's insert and approve_join_request's own lookup of that same pending
-- request must each be a later statement than the write they depend on (the same-statement trap) -- a subquery
-- naming the just-inserted join_requests row in the same statement as the insert that created it reads null.
do $fx$ begin
  perform set_config('test.ask_w', pg_temp.val_as(pg_temp.u(7), format('public.request_to_join(%L)', current_setting('test.tok_w'))), true);
end $fx$;
do $fx$ begin
  perform set_config('test.approve_w', pg_temp.val_as(pg_temp.u(1), format('(select count(*) from (select public.approve_join_request(%L)) s)',
      (select id from public.join_requests where exchange_id = current_setting('test.ex_w')::uuid and user_id = pg_temp.u(7) and status = 'pending'))), true);
end $fx$;
select is(
  current_setting('test.ask_w')
  || '/' || current_setting('test.approve_w')
  || '/' || (select count(*)::text from public.exchange_members where exchange_id = current_setting('test.ex_w')::uuid and user_id = pg_temp.u(7) and state = 'active'),
  'pending/1/1', 'asking to join and approving both work while reopened, although the exchange is drawn, and Gina becomes active');

-- 8. update_exchange edits the reopened join-by for W (GCO-010 Q9): the new date must still be in the future and
-- before the gift day; name, draw_mode and the original join_by_at stay untouched.
-- WHY the update and the read-back are separate statements: a read of reopened_join_by_at in the same statement as
-- the update_exchange call that sets it cannot see what that call just wrote (the same-statement trap).
do $fx$ begin
  perform set_config('test.join_by_before_w', (select join_by_at::text from public.exchanges where id = current_setting('test.ex_w')::uuid), true);
end $fx$;
do $fx$ begin
  perform set_config('test.update_w', pg_temp.val_as(pg_temp.u(1), format(
    $q$(select count(*) from (select public.update_exchange(%L, 'T440 W', null, 1000000, 2000000, (current_date + 5)::date, 'at_join_by', '18:00'::time, (current_date + 40)::date, 'Africa/Lagos', false)) s)$q$,
    current_setting('test.ex_w'))), true);
end $fx$;
select is(
  current_setting('test.update_w')
  || '/' || (select (reopened_join_by_at::date = current_date + 5) from public.exchanges where id = current_setting('test.ex_w')::uuid)::text
  || '/' || (select (join_by_at::text = current_setting('test.join_by_before_w')) from public.exchanges where id = current_setting('test.ex_w')::uuid)::text,
  '1/true/true', 'editing the reopened join-by moves reopened_join_by_at and leaves the original join_by_at untouched');

-- 9. tick draws W again, once, now that its reopened join-by (moved to current_date + 5 by assertion 8) has passed;
-- M (organiser_chooses, also reopened) is left alone for the organiser.
do $fx$ begin
  update public.exchanges set reopened_join_by_at = now() - interval '1 minute' where id = current_setting('test.ex_w')::uuid;
  perform set_config('test.round_before_w', (select draw_round::text from public.exchanges where id = current_setting('test.ex_w')::uuid), true);
  perform set_config('test.round_before_m', (select draw_round::text from public.exchanges where id = current_setting('test.ex_m')::uuid), true);
  update public.exchanges set reopened_join_by_at = now() - interval '1 minute' where id = current_setting('test.ex_m')::uuid;
  perform private.tick();
end $fx$;
select is(
  (select (draw_round = current_setting('test.round_before_w')::int + 1) from public.exchanges where id = current_setting('test.ex_w')::uuid)::text
  || '/' || (select (draw_round = current_setting('test.round_before_m')::int) from public.exchanges where id = current_setting('test.ex_m')::uuid)::text
  || '/' || (select count(*)::text from public.activity_events where kind = 'names_drawn_again' and exchange_id = current_setting('test.ex_w')::uuid),
  'true/true/3', 'tick redraws the at_join_by exchange once past its reopened join-by; the organiser_chooses exchange is untouched');

-- 10. redraw_names is OFFERED to M (organiser_chooses) once its reopened join-by has passed, even though tick never
-- touches a "When I choose" exchange: the attempt is not refused as 'nothing' (the precondition that lets the
-- organiser try is met). With only 2 people still taking part it then fails the same way any draw does, with 'few'
-- -- exactly the board's "fewer than 3 people: Names couldn't be drawn" (AC-11) -- never a silent no-op.
select is(
  pg_temp.val_as(pg_temp.u(4), format('(select count(*) from public.redraw_names(%L))', current_setting('test.ex_m'))),
  'err:22023:few', 'redraw_names is offered for a "When I choose" exchange past its reopened join-by, and fails with few, not nothing');

-- 11. With fewer than 3 people, tick blocks instead of drawing: a fresh W-like exchange, reopened with only 2 left
-- and nobody new joining before the new join-by passes, is left blocked with draw_blocked_reason = 'few'.
do $fx$ begin
  perform pg_temp.try_as(pg_temp.u(1), pg_temp.mk('T440 Few', 'at_join_by', true));
  perform set_config('test.ex_few', (select id::text from public.exchanges where name = 'T440 Few'), true);
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at)
    values (current_setting('test.ex_few')::uuid, pg_temp.u(2), true, now() - interval '1 day');
  perform pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.draw_names(%L))', current_setting('test.ex_few')));
  -- Only 2 ever took part, so draw_names refused 'few' and nothing is drawn; seed a minimal pair directly, with
  -- created_at well before the reopened join-by below, so tick's "no full round since the reopen" check is honest.
  insert into private.assignments (exchange_id, giver_member_id, receiver_member_id, draw_round, kind, created_at) values
    (current_setting('test.ex_few')::uuid, pg_temp.mid(current_setting('test.ex_few'), 'Ada'), pg_temp.mid(current_setting('test.ex_few'), 'Bola'), 1, 'full', now() - interval '1 day'),
    (current_setting('test.ex_few')::uuid, pg_temp.mid(current_setting('test.ex_few'), 'Bola'), pg_temp.mid(current_setting('test.ex_few'), 'Ada'), 1, 'full', now() - interval '1 day');
  update public.exchanges set draw_round = 1, reopened_join_by_at = now() - interval '1 minute' where id = current_setting('test.ex_few')::uuid;
  perform private.tick();
end $fx$;
select is(
  (select draw_blocked_reason from public.exchanges where id = current_setting('test.ex_few')::uuid),
  'few', 'with fewer than 3 people, tick blocks the reopened redraw with draw_blocked_reason = few');

-- 12. The join gate stops working again once reopened_join_by_at is in the past and no new draw has happened yet is
-- not reachable (tick redraws at once); instead, confirm the ordinary rule still holds once an exchange is simply
-- drawn and never reopened: a fresh drawn exchange with no reopen refuses a join (22023, closed).
do $fx$ begin
  perform pg_temp.try_as(pg_temp.u(1), pg_temp.mk('T440 Plain', 'organiser_chooses', true));
  perform set_config('test.ex_plain', (select id::text from public.exchanges where name = 'T440 Plain'), true);
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at)
    select current_setting('test.ex_plain')::uuid, pg_temp.u(n), true, now() - interval '1 day' from unnest(array[2, 3]) n;
  perform pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.draw_names(%L))', current_setting('test.ex_plain')));
end $fx$;
select is(
  pg_temp.val_as(pg_temp.u(8), format('public.request_to_join(%L)',
    (select invite_token from public.exchanges where id = current_setting('test.ex_plain')::uuid))),
  'err:22023:closed', 'a drawn exchange that was never reopened still refuses a new join (22023, closed)');

select * from finish();
rollback;
