-- 480_hand_over — slice 15 (GCO-014 Hand over organising; GC-007 Activity; GCO-006/007/012 what the new organiser can and cannot read;
-- plan docs/tasks/slice-15.md round 2, M4; owner decisions Q4, Q6, C1, OC-2 and the E14 spec).
-- Covers:
--   public.hand_over_organiser(p_exchange, p_member)   42501 signed out; P0002 unless the caller is the organiser (p_member is only the
--                                  TARGET, never who is acting); the row is locked, then the cancelled / complete guard; allowed
--                                  while the gift day has passed; 22023 not_eligible unless the target is an ACTIVE member who TAKES
--                                  PART, in this exchange, and is not the caller (not someone who left, not someone not taking part,
--                                  not the caller, not a member of another exchange, not an unknown id). Sets organiser_id and
--                                  nothing else of the exchange (approval setting, zone, dates, exclusions, join requests stay and
--                                  so move with the role, Q4). An old organiser who takes part stays in; one who only organised is
--                                  set to left and their unsent emails are cancelled. Returns whether the old organiser left.
--   Activity                       became_organiser to the new organiser (no subject); organiser_changed to every other active member
--                                  AND the old organiser, subject = the new organiser (Q6); never to someone who left or asked.
--   email E14                      one to the new organiser, the old organiser as sender, the payload only the exchange id and a
--                                  next_step block (draw facts and the wishlist count): no pair, no address.
--   OC-2                           the old organiser's unsent organiser-only emails (E08, E15, E16) are cancelled, nothing re-queued;
--                                  their other emails (a reminder as a member) stay.
--   public.get_hand_over_candidates(p_exchange)   the organiser's picker: active, taking-part members except the caller, NAMES ONLY (C1:
--                                  no address column); no rows for anyone else and for a cancelled or complete exchange.
--   after the hand-over            the new organiser reads participants (with addresses, but not their own), requests, exclusions,
--                                  the repair status and the invite link; the old organiser reads none of those; the new organiser's
--                                  own draw read is still their own row only and the draw table is still refused; the new organiser
--                                  cannot leave, the old one (taking part) can; the role can be passed on again, and back.
-- Self-contained: creates its own users inside the transaction (needs the migrations through slice 15 applied, not seed.sql).
-- Everything rolls back. Names are prefixed "T480".
-- Written BEFORE the hand_over migration: until it is applied the first call to public.hand_over_organiser fails (red).
-- Pass: "ok 1".."ok N", "1..N", no "not ok".
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(40);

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

create function pg_temp.claim_json() returns jsonb
language plpgsql as $$
declare
  v jsonb;
begin
  set local role service_role;
  set local request.jwt.claims = '{"role":"service_role"}';
  select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb) into v from public.claim_due_emails(50) c;
  reset role;
  return v;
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

-- u(n): 1 Ada, 2 Bola, 3 Chi (take part), 4 Dayo (active, not taking part), 5 Eze (left), 6 Pat (only organises), 7 Fola (outsider / a request).
create function pg_temp.u(n int) returns uuid
language sql immutable as $$
  select ('b0000000-0000-4000-8000-' || lpad('48' || lpad(n::text, 2, '0'), 12, '0'))::uuid
$$;

create function pg_temp.mkx(p_name text, p_org uuid, p_join_by timestamptz, p_gift date, p_org_takes_part boolean default false) returns uuid
language plpgsql as $$
declare
  v uuid;
begin
  insert into public.exchanges (organiser_id, name, budget_min_kobo, budget_max_kobo, join_by_at, draw_mode, gift_day, organiser_tz, tint, approval_required)
  values (p_org, p_name, 1000000, 2000000, p_join_by, 'organiser_chooses', p_gift, 'Africa/Lagos', 'clay', true)
  returning id into v;
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at)
  values (v, p_org, p_org_takes_part, now() - interval '300 days');
  return v;
end $$;

create function pg_temp.mem(p_ex uuid, p_n int, p_joined timestamptz, p_taking boolean default true,
                            p_state public.exchange_member_state default 'active') returns void
language sql as $$
  insert into public.exchange_members (exchange_id, user_id, taking_part, state, joined_at, left_at)
  values (p_ex, pg_temp.u(p_n), p_taking, p_state, p_joined,
          case when p_state = 'active' then null else p_joined + interval '1 hour' end)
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

-- act: the Activity rows of an exchange for one kind, as "Reader[:Subject]" names, sorted.
create function pg_temp.act(p_ex uuid, p_kind public.activity_kind) returns text
language sql as $$
  select coalesce((select string_agg(r.display_name || coalesce(':' || s.display_name, ''), '|' order by r.display_name)
           from public.activity_events ae
           join public.profiles r on r.id = ae.user_id
           left join public.profiles s on s.id = ae.subject_user_id
          where ae.exchange_id = p_ex and ae.kind = p_kind), '')
$$;

create function pg_temp.org(p_ex uuid) returns text
language sql as $$
  select p.display_name from public.exchanges e join public.profiles p on p.id = e.organiser_id where e.id = p_ex
$$;

do $fx$ begin
  perform pg_temp.mk_user(pg_temp.u(i), 'u480-' || i || '@example.test',
    jsonb_build_object('first_name', (array['Ada', 'Bola', 'Chi', 'Dayo', 'Eze', 'Pat', 'Fola'])[i]))
  from generate_series(1, 7) i;
end $fx$;

-- Fixtures.
--   H1 Taking      organiser Ada TAKES PART; Bola and Chi take part, Dayo does not, Eze left, Fola has a pending request; drawn as a ring
--                  (Ada, Bola, Chi); one exclusion (Bola, Chi); Chi has a list attached; unsent E08, E15, E16, E24 to Ada and E24 to Bola.
--   H2 Only        organiser Pat only organises; Ada, Bola, Chi drawn as a ring; unsent E08 and E24 to Pat.
--   H3 Cancelled   H4 Complete   H5 NeverDrawn (gift day passed, nobody drawn)   (organiser Pat; Ada and Bola in each)
--   H7 Early       organiser Ada takes part; Bola, Chi; not drawn (leave and pass-on checks).
do $fx$ begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('test.h1', pg_temp.mkx('T480 H1 Taking', pg_temp.u(1), now() + interval '5 days', current_date + 20, true)::text, true);
  perform set_config('test.h2', pg_temp.mkx('T480 H2 Only', pg_temp.u(6), now() - interval '5 days', current_date + 20)::text, true);
  perform set_config('test.h3', pg_temp.mkx('T480 H3 Cancelled', pg_temp.u(6), now() + interval '5 days', current_date + 20)::text, true);
  perform set_config('test.h4', pg_temp.mkx('T480 H4 Complete', pg_temp.u(6), now() - interval '40 days', current_date - 20)::text, true);
  perform set_config('test.h5', pg_temp.mkx('T480 H5 NeverDrawn', pg_temp.u(6), now() - interval '30 days', current_date - 3)::text, true);
  perform set_config('test.h7', pg_temp.mkx('T480 H7 Early', pg_temp.u(1), now() + interval '5 days', current_date + 20, true)::text, true);
  if (select count(*) from public.exchanges where name like 'T480 H%') <> 6 then
    raise exception 'T480 fixture: expected 6 exchanges, found %', (select count(*) from public.exchanges where name like 'T480 H%');
  end if;

  perform pg_temp.mem(current_setting('test.h1')::uuid, 2, now() - interval '30 days');
  perform pg_temp.mem(current_setting('test.h1')::uuid, 3, now() - interval '29 days');
  perform pg_temp.mem(current_setting('test.h1')::uuid, 4, now() - interval '28 days', false);
  perform pg_temp.mem(current_setting('test.h1')::uuid, 5, now() - interval '27 days', true, 'left');
  perform pg_temp.mem(current_setting('test.h2')::uuid, 1, now() - interval '30 days');
  perform pg_temp.mem(current_setting('test.h2')::uuid, 2, now() - interval '29 days');
  perform pg_temp.mem(current_setting('test.h2')::uuid, 3, now() - interval '28 days');
  perform pg_temp.mem(current_setting('test.h3')::uuid, 1, now() - interval '3 days');
  perform pg_temp.mem(current_setting('test.h3')::uuid, 2, now() - interval '2 days');
  perform pg_temp.mem(current_setting('test.h4')::uuid, 1, now() - interval '100 days');
  perform pg_temp.mem(current_setting('test.h4')::uuid, 2, now() - interval '99 days');
  perform pg_temp.mem(current_setting('test.h5')::uuid, 1, now() - interval '50 days');
  perform pg_temp.mem(current_setting('test.h5')::uuid, 2, now() - interval '49 days');
  perform pg_temp.mem(current_setting('test.h7')::uuid, 2, now() - interval '3 days');
  perform pg_temp.mem(current_setting('test.h7')::uuid, 3, now() - interval '2 days');

  perform pg_temp.ring(current_setting('test.h1')::uuid);
  perform pg_temp.ring(current_setting('test.h2')::uuid);
  update public.exchanges set draw_round = 1 where id in (current_setting('test.h1')::uuid, current_setting('test.h2')::uuid);
  update public.exchanges set cancelled_at = now() where id = current_setting('test.h3')::uuid;
  update public.exchanges set completed_at = now() - interval '2 days' where id = current_setting('test.h4')::uuid;

  insert into public.join_requests (exchange_id, user_id) values (current_setting('test.h1')::uuid, pg_temp.u(7));
  insert into public.exclusions (exchange_id, first_member_id, second_member_id)
    values (current_setting('test.h1')::uuid, pg_temp.mid(current_setting('test.h1')::uuid, 2), pg_temp.mid(current_setting('test.h1')::uuid, 3));
  insert into public.wishlists (owner_id, name) values (pg_temp.u(3), 'T480 Chi list');
  insert into public.wishlist_items (wishlist_id, name, priority)
    values ((select id from public.wishlists where name = 'T480 Chi list'), 'T480 Item', 'most_wanted');
  update public.exchange_members set attached_wishlist_id = (select id from public.wishlists where name = 'T480 Chi list')
    where exchange_id = current_setting('test.h1')::uuid and user_id = pg_temp.u(3);

  insert into private.email_outbox (template, recipient_user_id, exchange_id, send_after, dedupe_key) values
    ('E08', pg_temp.u(1), current_setting('test.h1')::uuid, now() + interval '1 hour', 'T480-h1-e08'),
    ('E15', pg_temp.u(1), current_setting('test.h1')::uuid, now() + interval '1 hour', 'T480-h1-e15'),
    ('E16', pg_temp.u(1), current_setting('test.h1')::uuid, now() + interval '1 hour', 'T480-h1-e16'),
    ('E24', pg_temp.u(1), current_setting('test.h1')::uuid, now() + interval '1 hour', 'T480-h1-e24-ada'),
    ('E24', pg_temp.u(2), current_setting('test.h1')::uuid, now() + interval '1 hour', 'T480-h1-e24-bola'),
    ('E08', pg_temp.u(6), current_setting('test.h2')::uuid, now() + interval '1 hour', 'T480-h2-e08'),
    ('E24', pg_temp.u(6), current_setting('test.h2')::uuid, now() + interval '1 hour', 'T480-h2-e24');
  perform set_config('test.tok1', (select invite_token from public.exchanges where id = current_setting('test.h1')::uuid), true);
  perform set_config('test.rows1', (select array_agg(id order by id)::text from private.assignments
                                    where exchange_id = current_setting('test.h1')::uuid and superseded_at is null), true);
  perform set_config('test.rows2', (select array_agg(id order by id)::text from private.assignments
                                    where exchange_id = current_setting('test.h2')::uuid and superseded_at is null), true);
  perform set_config('test.snap1', (select format('%s/%s/%s/%s/%s/%s', approval_required, organiser_tz, gift_day, join_by_at, draw_mode, name)
                                    from public.exchanges where id = current_setting('test.h1')::uuid), true);
  -- Park every other exchange and email so the claim below reads only fixtures (this transaction rolls back).
  update public.exchanges set cancelled_at = now() where cancelled_at is null and name not like 'T480 H%';
  update private.email_outbox set cancelled_at = now()
    where sent_at is null and cancelled_at is null
      and (exchange_id is null or exchange_id not in (select id from public.exchanges where name like 'T480 H%'));
end $fx$;

-- 1-2. Signed out: 42501. Only the organiser acts: a member, an outsider and an unknown exchange get P0002; p_member never decides who acts.
select is(pg_temp.val_as(null, format('(select count(*) from public.hand_over_organiser(%L, %L))', current_setting('test.h1'), pg_temp.mid(current_setting('test.h1')::uuid, 2))),
  'err:42501:', 'a signed-out caller is refused (42501)');
select is(
  pg_temp.val_as(pg_temp.u(2), format('(select count(*) from public.hand_over_organiser(%L, %L))', current_setting('test.h1'), pg_temp.mid(current_setting('test.h1')::uuid, 2)))
  || '/' || pg_temp.val_as(pg_temp.u(7), format('(select count(*) from public.hand_over_organiser(%L, %L))', current_setting('test.h1'), pg_temp.mid(current_setting('test.h1')::uuid, 2)))
  || '/' || pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.hand_over_organiser(%L, %L))', gen_random_uuid(), pg_temp.mid(current_setting('test.h1')::uuid, 2))),
  'err:P0002:/err:P0002:/err:P0002:', 'a member (even naming themself), an outsider and an unknown exchange get P0002');
select is(pg_temp.org(current_setting('test.h1')::uuid), 'Ada', 'those refusals changed nobody');

-- 3. Not eligible (22023, not_eligible): someone who left, someone not taking part, the caller, a member of another exchange, an unknown id.
select is(
  pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.hand_over_organiser(%L, %L))', current_setting('test.h1'), pg_temp.mid(current_setting('test.h1')::uuid, 5)))
  || '/' || pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.hand_over_organiser(%L, %L))', current_setting('test.h1'), pg_temp.mid(current_setting('test.h1')::uuid, 4)))
  || '/' || pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.hand_over_organiser(%L, %L))', current_setting('test.h1'), pg_temp.mid(current_setting('test.h1')::uuid, 1)))
  || '/' || pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.hand_over_organiser(%L, %L))', current_setting('test.h1'), pg_temp.mid(current_setting('test.h2')::uuid, 2)))
  || '/' || pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.hand_over_organiser(%L, %L))', current_setting('test.h1'), gen_random_uuid())),
  'err:22023:not_eligible/err:22023:not_eligible/err:22023:not_eligible/err:22023:not_eligible/err:22023:not_eligible',
  'a person who left, one not taking part, the organiser themself, a member of another exchange and an unknown id are all not eligible');
select is(pg_temp.org(current_setting('test.h1')::uuid), 'Ada', 'and nobody changed');

-- 4. The picker: names only; the organiser sees the people taking part except themself; others and a dead exchange see nothing.
select is(pg_temp.val_as(pg_temp.u(1), format('(select string_agg(display_name, ''|'' order by display_name) from public.get_hand_over_candidates(%L))', current_setting('test.h1'))),
  'Bola|Chi', 'the organiser''s picker lists Bola and Chi (not themself, not Dayo who takes no part, not Eze who left, not Fola who only asked)');
select is(
  pg_temp.val_as(pg_temp.u(2), format('(select count(*) from public.get_hand_over_candidates(%L))', current_setting('test.h1')))
  || '/' || pg_temp.val_as(pg_temp.u(7), format('(select count(*) from public.get_hand_over_candidates(%L))', current_setting('test.h1')))
  || '/' || pg_temp.val_as(pg_temp.u(6), format('(select count(*) from public.get_hand_over_candidates(%L))', current_setting('test.h3')))
  || '/' || pg_temp.val_as(pg_temp.u(6), format('(select count(*) from public.get_hand_over_candidates(%L))', current_setting('test.h4'))),
  '0/0/0/0', 'a member, an outsider, and the organiser of a cancelled or a complete exchange get no candidates');
select is(pg_temp.val_as(null, format('(select count(*) from public.get_hand_over_candidates(%L))', current_setting('test.h1'))),
  'err:42501:', 'a signed-out caller is refused the picker (42501)');
select ok(
  pg_get_function_result('public.get_hand_over_candidates(uuid)'::regprocedure) = 'TABLE(member_id uuid, display_name text)'
  and pg_get_function_result('public.hand_over_organiser(uuid, uuid)'::regprocedure) = 'TABLE(left_exchange boolean)',
  'the picker returns a member id and a name only (no address: C1) and the hand-over returns one flag');

-- 5. Refused when cancelled or complete; allowed once the gift day has passed (H5, never drawn).
select is(
  pg_temp.val_as(pg_temp.u(6), format('(select count(*) from public.hand_over_organiser(%L, %L))', current_setting('test.h3'), pg_temp.mid(current_setting('test.h3')::uuid, 1)))
  || '/' || pg_temp.val_as(pg_temp.u(6), format('(select count(*) from public.hand_over_organiser(%L, %L))', current_setting('test.h4'), pg_temp.mid(current_setting('test.h4')::uuid, 1))),
  'err:22023:cancelled/err:22023:complete', 'a cancelled and a complete exchange cannot be handed over');
select is(pg_temp.val_as(pg_temp.u(6), format('(select left_exchange from public.hand_over_organiser(%L, %L))', current_setting('test.h5'), pg_temp.mid(current_setting('test.h5')::uuid, 1))),
  'true', 'a hand-over is allowed after the gift day (names never drawn); the organiser who only organised leaves');
select is(pg_temp.org(current_setting('test.h5')::uuid), 'Ada', 'and Ada is now the organiser of H5');

-- 6. H1: Ada (taking part) hands over to Bola.
select is(pg_temp.val_as(pg_temp.u(1), format('(select left_exchange from public.hand_over_organiser(%L, %L))', current_setting('test.h1'), pg_temp.mid(current_setting('test.h1')::uuid, 2))),
  'false', 'Ada, who takes part, hands over to Bola and stays in the exchange');
-- helper for the constraint checks (the migration role, no policy involved): the SQLSTATE of a statement, or 'ok'.
create function pg_temp.try(stmt text) returns text
language plpgsql as $$
begin
  begin
    execute stmt;
    return 'ok';
  exception when others then
    return 'err:' || sqlstate;
  end;
end $$;

select is(
  pg_temp.org(current_setting('test.h1')::uuid)
  || '/' || (select m.state::text || ':' || m.taking_part::text from public.exchange_members m where m.id = pg_temp.mid(current_setting('test.h1')::uuid, 1)),
  'Bola/active:true', 'Bola is the organiser and Ada is still an active member who takes part');
select is(
  (select format('%s/%s/%s/%s/%s/%s', approval_required, organiser_tz, gift_day, join_by_at, draw_mode, name)
     from public.exchanges where id = current_setting('test.h1')::uuid),
  current_setting('test.snap1'), 'the approval setting, the zone, the dates, the mode and the name carried over unchanged');
select is(
  (select count(*)::text from public.exclusions where exchange_id = current_setting('test.h1')::uuid)
  || '/' || (select count(*)::text from public.join_requests where exchange_id = current_setting('test.h1')::uuid and status = 'pending'),
  '1/1', 'the exclusion and the pending join request stay on the exchange, so they move with the role (Q4)');

-- 7. What the new organiser (Bola) can read; the participants' addresses, but not her own.
select is(
  pg_temp.val_as(pg_temp.u(2), format('(select count(*) from public.get_participants(%L))', current_setting('test.h1')))
  || '/' || pg_temp.val_as(pg_temp.u(2), format('(select count(*) from public.get_join_requests(%L))', current_setting('test.h1')))
  || '/' || pg_temp.val_as(pg_temp.u(2), format('(select count(*) from public.get_exclusions(%L))', current_setting('test.h1')))
  || '/' || pg_temp.val_as(pg_temp.u(2), format('(select count(*) from public.get_repair_status(%L))', current_setting('test.h1')))
  || '/' || (pg_temp.val_as(pg_temp.u(2), format('public.get_exchange_invite_token(%L)', current_setting('test.h1'))) = current_setting('test.tok1'))::text,
  '4/1/1/0/true', 'the new organiser reads the participants, the request, the exclusion and the invite link');
select is(
  pg_temp.val_as(pg_temp.u(2), format('(select string_agg(display_name || '':'' || (email is null)::text, ''|'' order by display_name) from public.get_participants(%L))', current_setting('test.h1'))),
  'Ada:false|Bola:true|Chi:false|Dayo:false', 'participants show an address for everyone but the reader''s own row');
-- 8. What the old organiser (Ada) can no longer read.
select is(
  pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.get_participants(%L))', current_setting('test.h1')))
  || '/' || pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.get_join_requests(%L))', current_setting('test.h1')))
  || '/' || pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.get_exclusions(%L))', current_setting('test.h1')))
  || '/' || pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.get_repair_status(%L))', current_setting('test.h1')))
  || '/' || pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.get_hand_over_candidates(%L))', current_setting('test.h1')))
  || '/' || pg_temp.val_as(pg_temp.u(1), format('public.get_exchange_invite_token(%L)', current_setting('test.h1'))),
  '0/0/0/0/0/err:P0002:', 'the old organiser reads none of those any more, and cannot ask for the invite link');
select is(pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.hand_over_organiser(%L, %L))', current_setting('test.h1'), pg_temp.mid(current_setting('test.h1')::uuid, 3))),
  'err:P0002:', 'the old organiser cannot hand over again (P0002)');

-- 9. Pair secrecy: each still reads only their own draw row; the draw rows are untouched; the draw table is refused to the new organiser.
select is(
  pg_temp.val_as(pg_temp.u(2), format('(select count(*) from public.get_my_assignment(%L))', current_setting('test.h1')))
  || '/' || pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.get_my_assignment(%L))', current_setting('test.h1')))
  || '/' || pg_temp.val_as(pg_temp.u(2), 'select count(*) from private.assignments')
  || '/' || (select array_agg(id order by id)::text from private.assignments where exchange_id = current_setting('test.h1')::uuid and superseded_at is null)
  || '/' || (select count(*)::text from private.assignments where exchange_id = current_setting('test.h1')::uuid),
  '1/1/err:42501:/' || current_setting('test.rows1') || '/3',
  'the new organiser reads exactly her own draw row, the draw table is refused, and no draw row changed or was added');

-- 10. Activity: Bola is told she is the organiser (no subject); everyone else active, the old organiser included, "{Bola} is now the
-- organiser" with Bola as the subject; nobody who left or only asked.
select is(
  pg_temp.act(current_setting('test.h1')::uuid, 'became_organiser') || '/' || pg_temp.act(current_setting('test.h1')::uuid, 'organiser_changed'),
  'Bola/Ada:Bola|Chi:Bola|Dayo:Bola', 'became_organiser goes to Bola alone; organiser_changed (subject Bola) to Ada, Chi and Dayo, not to Eze or Fola');

-- 11. E14: one to Bola, from Ada, the payload only the exchange id and a next_step block with the draw facts and the wishlist count
-- (Bola, Ada and Chi take part; only Chi has a list: 1 of 3). No address, no pair.
select is(
  (select count(*)::text || ':' || bool_and(o.sender_id = pg_temp.u(1) and o.cancelled_at is null and o.sent_at is null and o.recipient_email is null)::text
     from private.email_outbox o where o.template = 'E14' and o.exchange_id = current_setting('test.h1')::uuid and o.recipient_user_id = pg_temp.u(2)),
  '1:true', 'exactly one E14 was queued for Bola, from Ada, still to send');
select is(
  (select (select string_agg(k, ',' order by k) from jsonb_object_keys(o.payload) k)
          || '/' || (o.payload -> 'next_step' ->> 'wishlists_in') || '/' || (o.payload -> 'next_step' ->> 'wishlists_of')
          || '/' || (o.payload -> 'next_step' ->> 'drawn') || '/' || (o.payload::text like '%@%')::text
     from private.email_outbox o where o.template = 'E14' and o.exchange_id = current_setting('test.h1')::uuid and o.recipient_user_id = pg_temp.u(2)),
  'exchange_id,next_step/1/3/true/false', 'the E14 payload holds only the exchange id and next_step (1 of 3 wishlists in, drawn), and no address');
select is(
  (select count(*)::text from private.email_outbox o, jsonb_each(o.payload -> 'next_step') kv
    where o.template = 'E14' and o.exchange_id = current_setting('test.h1')::uuid
      and kv.key not in ('drawn', 'draw_mode', 'draw_at', 'wishlists_in', 'wishlists_of')),
  '0', 'next_step holds only the draw facts and the wishlist count: nothing about who gives to whom');

-- 12. OC-2: the old organiser's unsent organiser-only emails (E08, E15, E16) were cancelled and nothing re-queued; her member-level email
-- (E24) and Bola's are untouched.
select is(
  (select string_agg(o.template || ':' || (o.cancelled_at is not null)::text || ':' || coalesce(o.last_error_code, '-'), '|' order by o.template)
     from private.email_outbox o where o.exchange_id = current_setting('test.h1')::uuid and o.recipient_user_id = pg_temp.u(1) and o.template in ('E08', 'E15', 'E16'))
  || '/' || (select (o.cancelled_at is null)::text from private.email_outbox o where o.dedupe_key = 'T480-h1-e24-ada')
  || '/' || (select (o.cancelled_at is null)::text from private.email_outbox o where o.dedupe_key = 'T480-h1-e24-bola')
  || '/' || (select count(*)::text from private.email_outbox o where o.exchange_id = current_setting('test.h1')::uuid
               and o.recipient_user_id = pg_temp.u(1) and o.cancelled_at is null and o.template in ('E08', 'E15', 'E16')),
  'E08:true:handed_over|E15:true:handed_over|E16:true:handed_over/true/true/0',
  'her E08, E15 and E16 are cancelled and not re-queued; her reminder as a member and Bola''s stay');

-- 13. The new organiser cannot leave; passing it on again, back to Ada, works.
select is(pg_temp.val_as(pg_temp.u(2), format('(select count(*) from public.leave_exchange(%L))', current_setting('test.h1'))),
  'err:22023:organiser', 'the new organiser cannot leave (22023, organiser)');
select is(pg_temp.val_as(pg_temp.u(2), format('(select left_exchange from public.hand_over_organiser(%L, %L))', current_setting('test.h1'), pg_temp.mid(current_setting('test.h1')::uuid, 1))),
  'false', 'Bola passes it back to Ada');
select is(
  pg_temp.org(current_setting('test.h1')::uuid)
  || '/' || pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.get_participants(%L))', current_setting('test.h1')))
  || '/' || pg_temp.val_as(pg_temp.u(2), format('(select count(*) from public.get_participants(%L))', current_setting('test.h1')))
  || '/' || pg_temp.act(current_setting('test.h1')::uuid, 'became_organiser')
  || '/' || (select count(*)::text from private.email_outbox o where o.template = 'E14' and o.exchange_id = current_setting('test.h1')::uuid and o.cancelled_at is null),
  'Ada/4/0/Ada|Bola/2', 'Ada is the organiser again and reads the participants, Bola no longer does; each was told once, two E14 in all');

-- 14. H2: an organiser who only organises (Pat) hands over to Ada and leaves.
select is(pg_temp.val_as(pg_temp.u(6), format('(select left_exchange from public.hand_over_organiser(%L, %L))', current_setting('test.h2'), pg_temp.mid(current_setting('test.h2')::uuid, 1))),
  'true', 'Pat, who only organised, hands over to Ada and leaves');
select is(
  pg_temp.org(current_setting('test.h2')::uuid)
  || '/' || (select m.state::text || ':' || (m.left_at is not null)::text from public.exchange_members m where m.exchange_id = current_setting('test.h2')::uuid and m.user_id = pg_temp.u(6))
  || '/' || (select count(*)::text from private.email_outbox o where o.exchange_id = current_setting('test.h2')::uuid and o.recipient_user_id = pg_temp.u(6) and o.cancelled_at is null and o.sent_at is null),
  'Ada/left:true/0', 'Ada is the organiser, Pat has left, and none of Pat''s emails is still to send');
select is(
  pg_temp.val_as(pg_temp.u(6), format('(select count(*) from public.get_participants(%L))', current_setting('test.h2')))
  || '/' || pg_temp.val_as(pg_temp.u(6), format('(select count(*) from public.get_my_assignment(%L))', current_setting('test.h2')))
  || '/' || pg_temp.val_as(pg_temp.u(6), format('public.exchange_state(%L)', current_setting('test.h2')))
  || '/' || pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.get_my_assignment(%L))', current_setting('test.h2')))
  || '/' || (select array_agg(id order by id)::text from private.assignments where exchange_id = current_setting('test.h2')::uuid and superseded_at is null),
  '0/0/null/1/' || current_setting('test.rows2'), 'Pat reads nothing of H2 now, Ada reads her own draw row, and the draw rows are untouched');
select is(
  pg_temp.act(current_setting('test.h2')::uuid, 'became_organiser') || '/' || pg_temp.act(current_setting('test.h2')::uuid, 'organiser_changed'),
  'Ada/Bola:Ada|Chi:Ada|Pat:Ada', 'Ada is told she is the organiser; Bola, Chi and Pat (who left) read "{Ada} is now the organiser"');

-- 15. H7 (not drawn): Ada hands over to Bola, then Ada (taking part) can leave and Bola cannot.
select is(pg_temp.val_as(pg_temp.u(1), format('(select left_exchange from public.hand_over_organiser(%L, %L))', current_setting('test.h7'), pg_temp.mid(current_setting('test.h7')::uuid, 2))),
  'false', 'Ada hands H7 to Bola (before the draw) and stays');
-- WHY the two leaves are their own statement: the state read below must see what they wrote (a statement does not see its own writes).
do $fx$ begin
  perform set_config('test.lv', pg_temp.val_as(pg_temp.u(2), format('(select count(*) from public.leave_exchange(%L))', current_setting('test.h7')))
    || '/' || pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.leave_exchange(%L))', current_setting('test.h7'))), true);
end $fx$;
select is(
  current_setting('test.lv') || '/' || (select m.state::text from public.exchange_members m where m.id = pg_temp.mid(current_setting('test.h7')::uuid, 1)),
  'err:22023:organiser/1/left', 'the new organiser cannot leave, and the old one, now a member, can');

-- 16. The subject rule: organiser_changed, member_joined and join_requested need a subject; every other kind must have none.
select is(
  pg_temp.try(format('insert into public.activity_events (user_id, exchange_id, kind, subject_user_id) values (%L, %L, ''organiser_changed'', null)', pg_temp.u(1), current_setting('test.h1')))
  || '/' || pg_temp.try(format('insert into public.activity_events (user_id, exchange_id, kind, subject_user_id) values (%L, %L, ''became_organiser'', %L)', pg_temp.u(1), current_setting('test.h1'), pg_temp.u(2)))
  || '/' || pg_temp.try(format('insert into public.activity_events (user_id, exchange_id, kind, subject_user_id) values (%L, %L, ''member_joined'', null)', pg_temp.u(1), current_setting('test.h1')))
  || '/' || pg_temp.try(format('insert into public.activity_events (user_id, exchange_id, kind, subject_user_id) values (%L, %L, ''names_drawn'', %L)', pg_temp.u(1), current_setting('test.h1'), pg_temp.u(2)))
  || '/' || pg_temp.try(format('insert into public.activity_events (user_id, exchange_id, kind, subject_user_id) values (%L, %L, ''organiser_changed'', %L)', pg_temp.u(1), current_setting('test.h1'), pg_temp.u(2))),
  'err:23514/err:23514/err:23514/err:23514/ok', 'the subject rule holds for the new kinds and the old ones');

-- 17. The claim: an E14 names the new organiser and, as other_name, the one who handed over (no claim column added).
do $fx$ begin
  perform set_config('test.claim', pg_temp.claim_json()::text, true);
end $fx$;
select is(
  (select string_agg(c ->> 'to_name' || ':' || coalesce(c ->> 'other_name', '-') || ':' || (c ->> 'exchange_name'), '|' order by c ->> 'to_name')
     from jsonb_array_elements(current_setting('test.claim')::jsonb) c
    where c ->> 'template' = 'E14' and c ->> 'exchange_name' = 'T480 H2 Only'),
  'Ada:Pat:T480 H2 Only', 'a claimed E14 names the new organiser and, as other_name, the one who handed over');
select ok(
  not exists (select 1 from jsonb_array_elements(current_setting('test.claim')::jsonb) c, jsonb_each_text(c) kv
              where c ->> 'template' = 'E14' and kv.key <> 'to_email' and kv.value like '%@%'),
  'no claimed E14 value but to_email holds an address');

-- 18. Grants and what the functions may mention: signed-in only; no draw table in either function.
select ok(
  has_function_privilege('authenticated', 'public.hand_over_organiser(uuid, uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.get_hand_over_candidates(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.hand_over_organiser(uuid, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.get_hand_over_candidates(uuid)', 'execute'),
  'the two new functions are for signed-in people only');
select ok(
  not exists (
    select 1 from pg_proc p
    where p.oid in ('public.hand_over_organiser(uuid, uuid)'::regprocedure, 'public.get_hand_over_candidates(uuid)'::regprocedure)
      and (p.prosrc ilike '%assign%' or p.prosrc ilike '%reserv%'))
  and not exists (
    select 1 from pg_proc p where p.oid = 'public.get_hand_over_candidates(uuid)'::regprocedure and p.prosrc ilike '%email%'),
  'neither function reads the draw or a reservation, and the picker touches no address');

select * from finish();
rollback;
