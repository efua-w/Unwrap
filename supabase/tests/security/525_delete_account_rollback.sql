-- 525_delete_account_rollback — slice 16 (GC-028; owner decision BC1: deletion is ONE transaction; plan docs/tasks/slice-16.md round 2, M4;
-- risk R6, AC-27). The test the one-transaction decision demands.
-- A person organises three exchanges, A (someone can take over), B (nobody else: it will be cancelled) and C (someone can take over), and is a
-- member of a drawn fourth, D. The calls below fail at different points, and after EACH the whole database must be exactly as it was
-- (one hash over every table the deletion touches):
--   1. a valid hand-over (A), then a cancel (B), then an INELIGIBLE target (C, a member of a different exchange): 22023 not_eligible, raised by
--      hand_over_organiser itself, after A was handed over and B cancelled;
--   2. a valid hand-over (A) and then a missing choice for C: 22023 handover_required, raised after A was handed over;
--   3. every choice valid, everything done (hand-overs, the cancel, the leave of D with its repair mail, the scrub, the anonymising, E26), and
--      then the very last step, the delete of the login, FAILS (a trigger planted by this test): P0001, and still nothing changed.
-- Finally, with the planted trigger gone, the same valid call succeeds, so the failures above were the only thing in the way.
-- Self-contained: creates its own users inside the transaction (needs the migrations through slice 16 M4 applied, not seed.sql).
-- Everything rolls back. Names are prefixed "T525".
-- Written BEFORE the delete_account migration: until it is applied delete_my_account does not exist (red).
-- Pass: "ok 1".."ok N", "1..N", no "not ok".
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(21);

create function pg_temp.val_as(who uuid, expr text) returns text
language plpgsql as $$
declare
  v text;
  h text;
begin
  set local role authenticated;
  execute format('set local request.jwt.claims = %L', json_build_object('sub', who, 'role', 'authenticated')::text);
  begin
    execute format('select (%s)::text', expr) into v;
    reset role;
    return coalesce(v, 'null');
  exception when others then
    get stacked diagnostics h = pg_exception_hint;
    reset role;
    return 'err:' || sqlstate || ':' || case when sqlstate = '42501' then '' else coalesce(h, '') end;
  end;
end $$;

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

-- u(n): 1 Rob (deleted), 2 Sam, 3 Tom, 4 Una, 5 Fay (organises the drawn exchange D).
create function pg_temp.u(n int) returns uuid
language sql immutable as $$
  select ('b0000000-0000-4000-8000-' || lpad('525' || lpad(n::text, 2, '0'), 12, '0'))::uuid
$$;

-- created_at is set explicitly so the deletion walks A, then B, then C, whatever the ids are.
create function pg_temp.mkx(p_name text, p_org uuid, p_taking boolean, p_age interval) returns uuid
language plpgsql as $$
declare
  v uuid;
begin
  insert into public.exchanges (organiser_id, name, budget_min_kobo, budget_max_kobo, join_by_at, draw_mode, gift_day, organiser_tz, tint, approval_required, created_at)
  values (p_org, p_name, 1000000, 2000000, now() + interval '5 days', 'organiser_chooses', current_date + 20, 'Africa/Lagos', 'clay', true, now() - p_age)
  returning id into v;
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at) values (v, p_org, p_taking, now() - interval '300 days');
  return v;
end $$;

create function pg_temp.mem(p_ex uuid, p_n int, p_joined timestamptz) returns uuid
language sql as $$
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at) values (p_ex, pg_temp.u(p_n), true, p_joined) returning id
$$;

create function pg_temp.x(p_key text) returns uuid
language sql stable as $$ select current_setting('test.' || p_key)::uuid $$;

create function pg_temp.mid(p_ex uuid, n int) returns uuid
language sql as $$
  select m.id from public.exchange_members m where m.exchange_id = p_ex and m.user_id = pg_temp.u(n) order by m.joined_at desc limit 1
$$;

create function pg_temp.call(p_handovers jsonb) returns text
language sql as $$
  select pg_temp.val_as(pg_temp.u(1), format('select count(*) from (select public.delete_my_account(%L::jsonb)) s', p_handovers::text))
$$;

create function pg_temp.pick(p_ex uuid, p_member uuid) returns jsonb
language sql as $$ select jsonb_build_object('exchange', p_ex, 'member', p_member) $$;

create function pg_temp.snap() returns text
language sql as $$
  select md5(
    coalesce((select string_agg(to_jsonb(t)::text, '|' order by t.id) from public.exchanges t where t.name like 'T525%'), '') ||
    coalesce((select string_agg(to_jsonb(t)::text, '|' order by t.id) from public.exchange_members t), '') ||
    coalesce((select string_agg(to_jsonb(t)::text, '|' order by t.id) from public.wishlists t where t.name like 'T525%'), '') ||
    coalesce((select string_agg(to_jsonb(t)::text, '|' order by t.id) from public.profiles t where t.id::text like 'b0000000-0000-4000-8000-0000000525%'), '') ||
    coalesce((select string_agg(to_jsonb(t)::text, '|' order by t.id) from public.join_requests t), '') ||
    coalesce((select string_agg(to_jsonb(t)::text, '|' order by t.id) from private.email_outbox t), '') ||
    coalesce((select string_agg(to_jsonb(t)::text, '|' order by t.id) from public.email_invites t), '') ||
    coalesce((select string_agg(to_jsonb(t)::text, '|' order by t.id) from private.assignments t), '') ||
    coalesce((select string_agg(to_jsonb(t)::text, '|' order by t.id) from public.activity_events t), '') ||
    coalesce((select string_agg(to_jsonb(t)::text, '|' order by t.user_id) from public.user_settings t where t.user_id::text like 'b0000000-0000-4000-8000-0000000525%'), '') ||
    (select count(*)::text from auth.users where id::text like 'b0000000-0000-4000-8000-0000000525%'))
$$;

do $fx$ begin
  perform pg_temp.mk_user(pg_temp.u(i), 'u525-' || i || '@example.test', jsonb_build_object('first_name', (array['Rob', 'Sam', 'Tom', 'Una', 'Fay'])[i]))
  from generate_series(1, 5) i;
end $fx$;

do $fx$
declare
  v_list uuid;
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('test.a', pg_temp.mkx('T525 A', pg_temp.u(1), false, interval '4 days')::text, true);
  perform set_config('test.b', pg_temp.mkx('T525 B', pg_temp.u(1), false, interval '3 days')::text, true);
  perform set_config('test.c', pg_temp.mkx('T525 C', pg_temp.u(1), true, interval '2 days')::text, true);
  perform set_config('test.d', pg_temp.mkx('T525 D', pg_temp.u(5), false, interval '1 day')::text, true);
  perform pg_temp.mem(pg_temp.x('a'), 2, now() - interval '30 days');
  perform pg_temp.mem(pg_temp.x('c'), 4, now() - interval '30 days');
  perform pg_temp.mem(pg_temp.x('d'), 1, now() - interval '30 days');
  perform pg_temp.mem(pg_temp.x('d'), 2, now() - interval '29 days');
  perform pg_temp.mem(pg_temp.x('d'), 3, now() - interval '28 days');
  insert into private.assignments (exchange_id, giver_member_id, receiver_member_id, draw_round, kind)
  select pg_temp.x('d'), a.id, b.id, 1, 'full'
    from (values (1, 2), (2, 3), (3, 1)) v(g, r)
    join public.exchange_members a on a.exchange_id = pg_temp.x('d') and a.user_id = pg_temp.u(v.g)
    join public.exchange_members b on b.exchange_id = pg_temp.x('d') and b.user_id = pg_temp.u(v.r);
  update public.exchanges set draw_round = 1 where id = pg_temp.x('d');
  insert into public.wishlists (owner_id, name) values (pg_temp.u(1), 'T525 Rob list') returning id into v_list;
  insert into public.wishlist_items (wishlist_id, name, priority) values (v_list, 'T525 item', 'most_wanted');
  insert into public.join_requests (exchange_id, user_id) values (pg_temp.x('a'), pg_temp.u(3));
  insert into public.email_invites (exchange_id, invited_address, sent_by) values (pg_temp.x('b'), 'b-525@example.test', pg_temp.u(1));
  insert into private.email_outbox (template, recipient_email, sender_id, dedupe_key, send_after)
    values ('E06', 'u525-1@example.test', pg_temp.u(5), 'T525-e06', now() + interval '1 hour');
end $fx$;

select set_config('test.snap0', pg_temp.snap(), true);

-- 1-4. A valid hand-over (A), a cancel (B), then an ineligible target (C: Sam's member id in A).
select is(pg_temp.call(jsonb_build_array(pg_temp.pick(pg_temp.x('a'), pg_temp.mid(pg_temp.x('a'), 2)), pg_temp.pick(pg_temp.x('c'), pg_temp.mid(pg_temp.x('a'), 2)))),
  'err:22023:not_eligible', 'the ineligible target for the third exchange fails the whole deletion');
select is(pg_temp.snap(), current_setting('test.snap0'), 'the hand-over of A, the cancel of B and everything else were rolled back');
select is((select (organiser_id = pg_temp.u(1))::text || '/' || (cancelled_at is null)::text from public.exchanges where id = pg_temp.x('a')), 'true/true', 'Rob still organises A');
select is((select (cancelled_at is null)::text from public.exchanges where id = pg_temp.x('b')), 'true', 'B is not cancelled');

-- 5-7. A missing choice for C, raised after A was handed over.
select is(pg_temp.call(jsonb_build_array(pg_temp.pick(pg_temp.x('a'), pg_temp.mid(pg_temp.x('a'), 2)))), 'err:22023:handover_required', 'a missing choice for C fails the whole deletion');
select is(pg_temp.snap(), current_setting('test.snap0'), 'nothing changed (the hand-over of A was rolled back)');
select is((select count(*) from private.email_outbox where template in ('E13', 'E14', 'E16', 'E26') and (exchange_id in (pg_temp.x('a'), pg_temp.x('b'), pg_temp.x('c'), pg_temp.x('d')) or sender_id = pg_temp.u(1))), 0::bigint, 'no mail was queued');

-- 8-12. Everything valid, and then the delete of the login itself fails (a trigger planted here): the last step rolls back all the others.
create function public.zz_boom() returns trigger language plpgsql as $$ begin raise exception 'boom'; end $$;
create trigger zz_boom before delete on auth.users for each row execute function public.zz_boom();
select is(pg_temp.call(jsonb_build_array(pg_temp.pick(pg_temp.x('a'), pg_temp.mid(pg_temp.x('a'), 2)), pg_temp.pick(pg_temp.x('c'), pg_temp.mid(pg_temp.x('c'), 4)))),
  'err:P0001:', 'a failure at the very last step (the login delete) fails the deletion');
select is(pg_temp.snap(), current_setting('test.snap0'), 'every hand-over, the cancel, the leave, the scrub and the anonymising were rolled back');
select is((select state::text from public.exchange_members where exchange_id = pg_temp.x('d') and user_id = pg_temp.u(1)), 'active', 'Rob is still in the drawn exchange D');
select is((select count(*) from private.assignments where exchange_id = pg_temp.x('d') and superseded_at is not null), 0::bigint, 'the draw rows of D were not superseded');
select is((select anonymised_at is null from public.profiles where id = pg_temp.u(1)), true, 'Rob''s profile is not anonymised');

-- 13-21. With the planted trigger gone, the same valid call succeeds, so those failures were the only thing in the way.
drop trigger zz_boom on auth.users;
drop function public.zz_boom();
select is(pg_temp.call(jsonb_build_array(pg_temp.pick(pg_temp.x('a'), pg_temp.mid(pg_temp.x('a'), 2)), pg_temp.pick(pg_temp.x('c'), pg_temp.mid(pg_temp.x('c'), 4)))),
  '1', 'the valid call succeeds');
select is((select organiser_id = pg_temp.u(2) from public.exchanges where id = pg_temp.x('a')), true, 'Sam organises A');
select is((select (cancelled_at is not null)::text from public.exchanges where id = pg_temp.x('b')), 'true', 'B is cancelled');
select is((select organiser_id = pg_temp.u(4) from public.exchanges where id = pg_temp.x('c')), true, 'Una organises C');
select is((select state::text from public.exchange_members where exchange_id = pg_temp.x('d') and user_id = pg_temp.u(1)), 'left', 'Rob left D');
select is((select count(*) from private.assignments where exchange_id = pg_temp.x('d') and superseded_at is not null), 2::bigint, 'the two draw rows of D involving Rob are superseded');
select is((select count(*) from private.email_outbox where template = 'E16' and recipient_user_id = pg_temp.u(5)), 1::bigint, 'Fay gets the repair mail');
select is((select count(*) from auth.users where id = pg_temp.u(1)), 0::bigint, 'the login is gone');
select is((select count(*) from private.email_outbox where lower(recipient_email) = 'u525-1@example.test'), 1::bigint, 'only the E26 holds the address (the E06 was re-keyed)');

select * from finish();
rollback;
