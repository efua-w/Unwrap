-- 485_no_pair_leak_slice15 — slice 15 (AC-26, AC-27: cancel, hand over and complete leak no pair, no address and no draw row; the core
-- security rule "asymmetric visibility"; the same job test 435 does for slice 14).
-- Covers, for the six new functions (complete_exchange, cancel_exchange, get_cancelled_exchange, get_my_cancelled_exchanges,
-- get_hand_over_candidates, hand_over_organiser) and the emails and Activity they write:
--   the return shapes carry no giver, receiver or address column; the sources never name the draw table or a reservation;
--   the claim (claim_due_emails) has no pair column; the draw table is still refused to every role, the old and the new organiser included;
--   an organiser who only organises and hands over reads no draw row afterwards, and the new organiser reads exactly their own;
--   E13 and E14 payloads hold the exchange id (and E14 a block of draw facts and a count) and nothing else: no person id, no member id,
--   no address; every E13 of an exchange has the SAME payload, so nothing in it can differ per person (a pair would);
--   the Activity events these write name only the new organiser (organiser_changed) and carry no subject otherwise;
--   the picker lists names without addresses; the two private helpers are closed to every API role.
-- Self-contained: creates its own users inside the transaction (needs the migrations through slice 15 applied, not seed.sql).
-- Everything rolls back. Names are prefixed "T485".
-- Pass: "ok 1".."ok N", "1..N", no "not ok".
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(18);

-- Helpers live in pg_temp so nothing is left in `public` (it would break the allowlist test 030).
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
    return coalesce(v, 'null');
  exception when others then
    get stacked diagnostics h = pg_exception_hint;
    reset role;
    return 'err:' || sqlstate || ':' || coalesce(h, '');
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

-- u(n): 1 Ada, 2 Bola, 3 Chi (take part), 6 Pat (organiser of P, only organises).
create function pg_temp.u(n int) returns uuid
language sql immutable as $$
  select ('b0000000-0000-4000-8000-' || lpad('49' || lpad(n::text, 2, '0'), 12, '0'))::uuid
$$;

create function pg_temp.mkx(p_name text, p_org uuid, p_join_by timestamptz, p_gift date) returns uuid
language plpgsql as $$
declare
  v uuid;
begin
  insert into public.exchanges (organiser_id, name, budget_min_kobo, budget_max_kobo, join_by_at, draw_mode, gift_day, organiser_tz, tint)
  values (p_org, p_name, 1000000, 2000000, p_join_by, 'organiser_chooses', p_gift, 'Africa/Lagos', 'clay')
  returning id into v;
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at)
  values (v, p_org, false, now() - interval '300 days');
  return v;
end $$;

create function pg_temp.mem(p_ex uuid, p_n int, p_joined timestamptz) returns void
language sql as $$
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at) values (p_ex, pg_temp.u(p_n), true, p_joined)
$$;

create function pg_temp.mid(p_ex uuid, n int) returns uuid
language sql as $$
  select m.id from public.exchange_members m where m.exchange_id = p_ex and m.user_id = pg_temp.u(n) order by m.joined_at desc limit 1
$$;

create function pg_temp.ring(p_ex uuid) returns void
language sql as $$
  with ms as (
    select m.id, row_number() over (order by m.joined_at, m.id) as rn, count(*) over () as n
      from public.exchange_members m
     where m.exchange_id = p_ex and m.state = 'active' and m.taking_part
  )
  insert into private.assignments (exchange_id, giver_member_id, receiver_member_id, draw_round, kind)
  select p_ex, a.id, b.id, 1, 'full' from ms a join ms b on b.rn = (a.rn % a.n) + 1
$$;

-- leaks: how many outbox rows of an exchange have a payload that mentions a person id, a member id or an address.
create function pg_temp.leaks(p_ex uuid, p_template text) returns bigint
language sql as $$
  select count(*) from private.email_outbox o
   where o.exchange_id = p_ex and o.template = p_template
     and (o.payload::text like '%@%'
          or exists (select 1 from public.exchange_members m where o.payload::text like '%' || m.id::text || '%' or o.payload::text like '%' || m.user_id::text || '%'))
$$;

do $fx$ begin
  perform pg_temp.mk_user(pg_temp.u(i), 'u485-' || i || '@example.test',
    jsonb_build_object('first_name', (array['Ada', 'Bola', 'Chi', 'Dayo', 'Eze', 'Pat'])[i]))
  from generate_series(1, 6) i;
end $fx$;

-- P: organiser Pat only organises; Ada, Bola, Chi drawn as a ring. P2: drawn, the gift day passed, to be completed.
do $fx$ begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('test.p', pg_temp.mkx('T485 P', pg_temp.u(6), now() - interval '5 days', current_date + 20)::text, true);
  perform set_config('test.p2', pg_temp.mkx('T485 P2', pg_temp.u(6), now() - interval '40 days', current_date - 3)::text, true);
  perform pg_temp.mem(current_setting('test.p')::uuid, 1, now() - interval '30 days');
  perform pg_temp.mem(current_setting('test.p')::uuid, 2, now() - interval '29 days');
  perform pg_temp.mem(current_setting('test.p')::uuid, 3, now() - interval '28 days');
  perform pg_temp.mem(current_setting('test.p2')::uuid, 1, now() - interval '100 days');
  perform pg_temp.mem(current_setting('test.p2')::uuid, 2, now() - interval '99 days');
  perform pg_temp.mem(current_setting('test.p2')::uuid, 3, now() - interval '98 days');
  perform pg_temp.ring(current_setting('test.p')::uuid);
  perform pg_temp.ring(current_setting('test.p2')::uuid);
  update public.exchanges set draw_round = 1 where id in (current_setting('test.p')::uuid, current_setting('test.p2')::uuid);
end $fx$;

-- 1. Return shapes: no column that could hold a pair or an address (the same rule as test 435 for slice 14).
select ok(
  (select bool_and(pg_get_function_result(p.oid) !~* '(giver|receiver|email|pair)')
     from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('complete_exchange', 'cancel_exchange', 'get_cancelled_exchange', 'get_my_cancelled_exchanges',
                        'get_hand_over_candidates', 'hand_over_organiser')),
  'none of the six new public functions returns a giver, a receiver, an address or a pair');
select ok(
  (select count(*) = 6 from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('complete_exchange', 'cancel_exchange', 'get_cancelled_exchange', 'get_my_cancelled_exchanges',
                        'get_hand_over_candidates', 'hand_over_organiser')),
  'and all six exist (so the shape check above is not vacuous)');
select ok(
  pg_get_function_result('public.claim_due_emails(integer)'::regprocedure) !~* '(giver|receiver|pair|assign)',
  'the sender''s claim has no column for a giver, a receiver or a pair');

-- 2. Sources: none of the new functions or helpers names the draw table or a reservation.
select ok(
  not exists (
    select 1 from pg_proc p
    where p.oid in ('public.complete_exchange(uuid)'::regprocedure, 'private.complete_exchange(uuid)'::regprocedure,
                    'public.cancel_exchange(uuid)'::regprocedure, 'public.get_cancelled_exchange(uuid)'::regprocedure,
                    'public.get_my_cancelled_exchanges()'::regprocedure, 'public.get_hand_over_candidates(uuid)'::regprocedure,
                    'public.hand_over_organiser(uuid, uuid)'::regprocedure, 'private.assert_exchange_writable(uuid)'::regprocedure)
      and (p.prosrc ilike '%assign%' or p.prosrc ilike '%reserv%')),
  'no new function or helper reads an assignment or a reservation');
select ok(
  not has_function_privilege('authenticated', 'private.assert_exchange_writable(uuid)', 'execute')
  and not has_function_privilege('anon', 'private.assert_exchange_writable(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'private.complete_exchange(uuid)', 'execute')
  and not has_function_privilege('anon', 'private.complete_exchange(uuid)', 'execute'),
  'the two private helpers are closed to every API role');

-- 3. The picker lists names only (before the hand-over, as the organiser Pat).
select is(
  pg_temp.val_as(pg_temp.u(6), format('(select string_agg(display_name, ''|'' order by display_name) || ''/'' || bool_or(display_name like ''%%@%%'')::text from public.get_hand_over_candidates(%L))', current_setting('test.p'))),
  'Ada|Bola|Chi/false', 'the picker lists the three people taking part by name, none of them an address');

-- 4. Pat (only organising) hands over to Ada and leaves; E14 goes to Ada.
select is(pg_temp.val_as(pg_temp.u(6), format('(select left_exchange from public.hand_over_organiser(%L, %L))', current_setting('test.p'), pg_temp.mid(current_setting('test.p')::uuid, 1))),
  'true', 'Pat hands over to Ada and leaves');
select is(
  (select count(*)::text || ':' || (select string_agg(k, ',' order by k) from jsonb_object_keys(min(o.payload::text)::jsonb) k)
     from private.email_outbox o where o.template = 'E14' and o.exchange_id = current_setting('test.p')::uuid),
  '1:exchange_id,next_step', 'one E14 was queued, its payload holding only the exchange id and next_step');
select is(pg_temp.leaks(current_setting('test.p')::uuid, 'E14')::text, '0',
  'the E14 payload mentions no person id, no member id and no address');

-- 5. Pat can read no draw row now; Ada reads exactly her own; nobody reads the draw table, old or new organiser included.
select is(
  pg_temp.val_as(pg_temp.u(6), format('(select count(*) from public.get_my_assignment(%L))', current_setting('test.p')))
  || '/' || pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.get_my_assignment(%L))', current_setting('test.p'))),
  '0/1', 'the organiser who only organised and handed over reads no draw row; the new organiser reads exactly her own');
select is(
  pg_temp.val_as(null, 'select count(*) from private.assignments')
  || '/' || pg_temp.val_as(pg_temp.u(6), 'select count(*) from private.assignments')
  || '/' || pg_temp.val_as(pg_temp.u(1), 'select count(*) from private.assignments')
  || '/' || pg_temp.val_as(pg_temp.u(2), 'select count(*) from private.assignments'),
  'err:42501:/err:42501:/err:42501:/err:42501:', 'the draw table is refused to a signed-out caller, the old organiser, the new organiser and a member');

-- 6. Activity from the hand-over: only organiser_changed has a subject, and it is the new organiser (Ada), never anyone else.
select is(
  (select string_agg(distinct ae.kind::text || ':' || coalesce(ae.subject_user_id::text, '-'), '|' order by ae.kind::text || ':' || coalesce(ae.subject_user_id::text, '-'))
     from public.activity_events ae where ae.exchange_id = current_setting('test.p')::uuid),
  'became_organiser:-|organiser_changed:' || pg_temp.u(1)::text, 'the hand-over wrote became_organiser (no subject) and organiser_changed naming only Ada');

-- 7. Ada cancels P: Bola and Chi are told (Pat left); every E13 has the same payload (nothing per person), only the exchange id.
select is(pg_temp.val_as(pg_temp.u(1), format('(select told from public.cancel_exchange(%L))', current_setting('test.p'))),
  '2', 'Ada cancels P and tells Bola and Chi');
select is(
  (select count(*)::text || ':' || count(distinct o.payload::text)::text || ':' || min(o.payload::text)
     from private.email_outbox o where o.template = 'E13' and o.exchange_id = current_setting('test.p')::uuid),
  '2:1:' || jsonb_build_object('exchange_id', current_setting('test.p'))::text, 'both E13 rows carry the identical payload: just the exchange id');
select is(pg_temp.leaks(current_setting('test.p')::uuid, 'E13')::text, '0', 'the E13 payload mentions no person id, no member id and no address');
select is(
  (select string_agg(distinct ae.kind::text, ',' order by ae.kind::text) from public.activity_events ae where ae.exchange_id = current_setting('test.p')::uuid),
  'became_organiser,organiser_changed', 'cancelling added no Activity event: only the two from the hand-over remain');

-- 8. Completing P2 writes events with no subject and sends no email.
select is(pg_temp.val_as(pg_temp.u(6), format('public.complete_exchange(%L)', current_setting('test.p2'))),
  '', 'Pat completes P2');
select is(
  (select count(*)::text || ':' || count(*) filter (where ae.subject_user_id is not null)::text
     from public.activity_events ae where ae.exchange_id = current_setting('test.p2')::uuid and ae.kind = 'exchange_completed')
  || ':' || (select count(*)::text from private.email_outbox o where o.exchange_id = current_setting('test.p2')::uuid),
  '4:0:0', 'completion wrote one event per active member (Pat, Ada, Bola, Chi), none with a subject, and queued no email');

select * from finish();
rollback;
