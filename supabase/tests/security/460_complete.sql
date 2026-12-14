-- 460_complete — slice 15 (GCO-015 Mark as complete; GC-007 Activity "exchange_completed"; GC-015 reads after completion; plan
-- docs/tasks/slice-15.md round 2, M2, and owner decision OC-4: marking complete is allowed while a repair is still pending).
-- Covers: public.complete_exchange(p_exchange) and private.complete_exchange(p_exchange), the one shared completion that both the
-- organiser's button and private.tick call.
--   public.complete_exchange   42501 signed out; P0002 for a member, an outsider and an unknown id (only the organiser may); the
--                              exchange row is locked, then the cancelled / complete guard (22023, hint cancelled / complete);
--                              22023 not_passed until the END of the gift day in the organiser's own zone (tested in a zone that is
--                              not Lagos, an hour either side of the boundary); 22023 not_drawn when no names were ever drawn;
--                              otherwise sets completed_at, writes one exchange_completed Activity event to every ACTIVE member
--                              (the organiser, someone not taking part, everyone; not someone who left) with no subject, and
--                              cancels every unsent email of the exchange (sent rows stay); a second call refuses (complete).
--   OC-4                       a pending repair (a giver without a person after the gift day) does not stop completion.
--   private.complete_exchange  true when it completed the exchange; false (writes nothing) when already complete, cancelled or never
--                              drawn. The caller holds the row lock.
--   private.tick               still completes at (gift day + 8) midnight in the organiser's zone, now through the shared function,
--                              so the automatic close also cancels unsent emails; never-drawn exchanges are still skipped.
--   afterwards                 the giver's reads refuse (get_my_recipient and open_recipient_list return nothing).
-- Self-contained: creates its own users inside the transaction (needs the migrations through slice 15 applied, not seed.sql).
-- Everything rolls back. Names are prefixed "T460". Every exchange that is not a fixture is cancelled inside this transaction so a
-- tick run completes only the fixtures.
-- Written BEFORE the complete_exchange migration: until it is applied the first call to public.complete_exchange fails (red).
-- Pass: "ok 1".."ok N", "1..N", no "not ok".
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(28);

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

-- u(n): 1 Ada, 2 Bola, 3 Chi (take part), 4 Dayo (active, not taking part), 5 Eze (left), 6 Pat (organiser, only organising), 7 Fola (outsider).
create function pg_temp.u(n int) returns uuid
language sql immutable as $$
  select ('b0000000-0000-4000-8000-' || lpad('46' || lpad(n::text, 2, '0'), 12, '0'))::uuid
$$;

create function pg_temp.mkx(p_name text, p_org uuid, p_gift date, p_tz text default 'Africa/Lagos') returns uuid
language plpgsql as $$
declare
  v uuid;
begin
  insert into public.exchanges (organiser_id, name, budget_min_kobo, budget_max_kobo, join_by_at, draw_mode, gift_day, organiser_tz, tint)
  values (p_org, p_name, 1000000, 2000000, now() - interval '200 days', 'organiser_chooses', p_gift, p_tz, 'clay')
  returning id into v;
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at)
  values (v, p_org, false, now() - interval '300 days');
  return v;
end $$;

create function pg_temp.mem(p_ex uuid, p_n int, p_joined timestamptz, p_taking boolean default true,
                            p_state public.exchange_member_state default 'active') returns void
language sql as $$
  insert into public.exchange_members (exchange_id, user_id, taking_part, state, joined_at, left_at)
  values (p_ex, pg_temp.u(p_n), p_taking, p_state, p_joined,
          case when p_state = 'active' then null else p_joined + interval '1 hour' end)
$$;

-- ring: each active member taking part gives to the next, in join order (a draw written straight into the table).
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

create function pg_temp.zone_at_hour(p_hour int) returns text
language sql as $$
  select s.z
  from (
    select o, format('Etc/GMT%s', case when o > 0 then '-' || o::text when o < 0 then '+' || (-o)::text else '' end) as z
    from generate_series(-12, 14) o
  ) s
  where extract(hour from now() at time zone s.z) = p_hour
  order by s.o
  limit 1
$$;

create function pg_temp.gd(p_tz text, p_plus int) returns date
language sql as $$
  select (now() at time zone p_tz)::date + p_plus
$$;

create function pg_temp.ev(p_ex uuid) returns text
language sql as $$
  select coalesce((select string_agg(p.display_name, '|' order by p.display_name)
           from public.activity_events ae join public.profiles p on p.id = ae.user_id
          where ae.kind = 'exchange_completed' and ae.exchange_id = p_ex), '')
$$;

do $fx$ begin
  perform pg_temp.mk_user(pg_temp.u(i), 'u460-' || i || '@example.test',
    jsonb_build_object('first_name', (array['Ada', 'Bola', 'Chi', 'Dayo', 'Eze', 'Pat', 'Fola'])[i]))
  from generate_series(1, 7) i;
end $fx$;

-- Fixtures.
--   D1 Done        gift day ended in a zone where it is now 0:xx: the boundary just passed. Drawn (ring), Dayo takes no part, Eze left.
--   D2 NotYet      the same, in a zone where it is 23:xx and the gift day is today: the boundary is an hour or less ahead.
--   D3 NeverDrawn  gift day three days ago in Lagos, nobody drawn.
--   D4 Repair      gift day three days ago in Lagos, drawn as a 4-ring, Bola left (her two rows superseded): Ada has no person.
--   D5 Cancelled   drawn, cancelled.   D6 AlreadyDone  drawn, complete.   D9 Direct  gift day passed, drawn: private function only.
--   D7 Tick        drawn, gift day ten days ago in Lagos: tick's own boundary (gift day + 8) has passed.   D8 TickNever  the same, never drawn.
do $fx$
declare
  v_zp text := pg_temp.zone_at_hour(0);
  v_zf text := pg_temp.zone_at_hour(23);
  k uuid;
begin
  if v_zp is null or v_zf is null then
    raise exception 'T460 fixture: no zone found (%, %)', v_zp, v_zf;
  end if;
  perform set_config('request.jwt.claims', '', true);
  perform set_config('test.zp', v_zp, true);
  perform set_config('test.zf', v_zf, true);
  perform set_config('test.d1', pg_temp.mkx('T460 D1 Done', pg_temp.u(6), pg_temp.gd(v_zp, -1), v_zp)::text, true);
  perform set_config('test.d2', pg_temp.mkx('T460 D2 NotYet', pg_temp.u(6), pg_temp.gd(v_zf, 0), v_zf)::text, true);
  perform set_config('test.d3', pg_temp.mkx('T460 D3 NeverDrawn', pg_temp.u(6), pg_temp.gd('Africa/Lagos', -3))::text, true);
  perform set_config('test.d4', pg_temp.mkx('T460 D4 Repair', pg_temp.u(6), pg_temp.gd('Africa/Lagos', -3))::text, true);
  perform set_config('test.d5', pg_temp.mkx('T460 D5 Cancelled', pg_temp.u(6), pg_temp.gd('Africa/Lagos', -3))::text, true);
  perform set_config('test.d6', pg_temp.mkx('T460 D6 AlreadyDone', pg_temp.u(6), pg_temp.gd('Africa/Lagos', -3))::text, true);
  perform set_config('test.d7', pg_temp.mkx('T460 D7 Tick', pg_temp.u(6), pg_temp.gd('Africa/Lagos', -10))::text, true);
  perform set_config('test.d8', pg_temp.mkx('T460 D8 TickNever', pg_temp.u(6), pg_temp.gd('Africa/Lagos', -10))::text, true);
  perform set_config('test.d9', pg_temp.mkx('T460 D9 Direct', pg_temp.u(6), pg_temp.gd('Africa/Lagos', -3))::text, true);
  if (select count(*) from public.exchanges where name like 'T460 D%') <> 9 then
    raise exception 'T460 fixture: expected 9 exchanges, found %', (select count(*) from public.exchanges where name like 'T460 D%');
  end if;

  foreach k in array array[current_setting('test.d1')::uuid, current_setting('test.d2')::uuid, current_setting('test.d3')::uuid,
                           current_setting('test.d4')::uuid, current_setting('test.d5')::uuid, current_setting('test.d6')::uuid,
                           current_setting('test.d7')::uuid, current_setting('test.d8')::uuid, current_setting('test.d9')::uuid] loop
    perform pg_temp.mem(k, 1, now() - interval '100 days');
    perform pg_temp.mem(k, 2, now() - interval '99 days');
    perform pg_temp.mem(k, 3, now() - interval '98 days');
  end loop;
  perform pg_temp.mem(current_setting('test.d1')::uuid, 4, now() - interval '97 days', false);
  perform pg_temp.mem(current_setting('test.d1')::uuid, 5, now() - interval '96 days', true, 'left');
  perform pg_temp.mem(current_setting('test.d4')::uuid, 4, now() - interval '97 days');

  foreach k in array array[current_setting('test.d1')::uuid, current_setting('test.d2')::uuid, current_setting('test.d4')::uuid,
                           current_setting('test.d5')::uuid, current_setting('test.d6')::uuid, current_setting('test.d7')::uuid,
                           current_setting('test.d9')::uuid] loop
    perform pg_temp.ring(k);
  end loop;
  update public.exchanges set draw_round = 1 where id in (select id from public.exchanges where name like 'T460 D%');
  -- D4: Bola leaves; her own row and the row that pointed at her are superseded, so Ada (who gave to Bola) has no person.
  update public.exchange_members set state = 'left', left_at = now()
    where exchange_id = current_setting('test.d4')::uuid and user_id = pg_temp.u(2);
  update private.assignments set superseded_at = now()
    where exchange_id = current_setting('test.d4')::uuid
      and (giver_member_id in (select id from public.exchange_members where exchange_id = current_setting('test.d4')::uuid and user_id = pg_temp.u(2))
        or receiver_member_id in (select id from public.exchange_members where exchange_id = current_setting('test.d4')::uuid and user_id = pg_temp.u(2)));
  update public.exchanges set cancelled_at = now() where id = current_setting('test.d5')::uuid;
  update public.exchanges set completed_at = now() - interval '2 days' where id = current_setting('test.d6')::uuid;

  -- Emails: D1 has one unsent E24 (Ada) and one already-sent E19 (Bola); D7 has an unsent E24 (Ada).
  insert into private.email_outbox (template, recipient_user_id, exchange_id, send_after)
    values ('E24', pg_temp.u(1), current_setting('test.d1')::uuid, now()), ('E24', pg_temp.u(1), current_setting('test.d7')::uuid, now());
  insert into private.email_outbox (template, recipient_user_id, exchange_id, send_after, sent_at)
    values ('E19', pg_temp.u(2), current_setting('test.d1')::uuid, now() - interval '5 days', now() - interval '5 days');

  -- Park every exchange that is not a fixture (this transaction rolls back).
  update public.exchanges set cancelled_at = now() where cancelled_at is null and name not like 'T460 D%';
end $fx$;

-- Bola gives to Chi in D1, and Chi has a list with one item attached there; before completion Bola's reads work (the same two reads
-- refuse afterwards).
do $fx$ begin
  insert into public.wishlists (owner_id, name) values (pg_temp.u(3), 'T460 Chi list');
  insert into public.wishlist_items (wishlist_id, name, priority)
    values ((select id from public.wishlists where name = 'T460 Chi list'), 'T460 Item', 'most_wanted');
  update public.exchange_members set attached_wishlist_id = (select id from public.wishlists where name = 'T460 Chi list')
    where exchange_id = current_setting('test.d1')::uuid and user_id = pg_temp.u(3);
  -- WHY revealed: the list read needs the giver to have tapped Reveal first.
  update private.assignments a set revealed_at = now()
    from public.exchange_members g
   where g.id = a.giver_member_id and a.exchange_id = current_setting('test.d1')::uuid and g.user_id = pg_temp.u(2);
  perform set_config('test.pre', pg_temp.val_as(pg_temp.u(2), format('(select count(*) from public.get_my_recipient(%L))', current_setting('test.d1')))
    || '/' || pg_temp.val_as(pg_temp.u(2), format('(select count(*) from public.open_recipient_list(%L))', current_setting('test.d1'))), true);
end $fx$;

-- 1. Signed out: 42501 (anon has no execute).
select is(pg_temp.val_as(null, format('public.complete_exchange(%L)', current_setting('test.d1'))),
  'err:42501:', 'a signed-out caller is refused (42501)');

-- 2. Only the organiser: a member, an outsider and an unknown id all get P0002.
select is(
  pg_temp.val_as(pg_temp.u(1), format('public.complete_exchange(%L)', current_setting('test.d1')))
  || '/' || pg_temp.val_as(pg_temp.u(7), format('public.complete_exchange(%L)', current_setting('test.d1')))
  || '/' || pg_temp.val_as(pg_temp.u(6), format('public.complete_exchange(%L)', gen_random_uuid())),
  'err:P0002:/err:P0002:/err:P0002:', 'a member, an outsider and an unknown id get P0002');
select is((select completed_at is null from public.exchanges where id = current_setting('test.d1')::uuid), true,
  'those refusals completed nothing');

-- 3. Before the end of the gift day in the organiser's own zone: 22023 not_passed. D2's zone is one where it is 23:xx and the gift day
-- is today there, so the boundary is within the hour AHEAD; D1's boundary is within the hour BEHIND (asserted, not assumed).
select is(pg_temp.val_as(pg_temp.u(6), format('public.complete_exchange(%L)', current_setting('test.d2'))),
  'err:22023:not_passed', 'Mark as complete is refused until the gift day has ended (22023, not_passed)');
select ok(
  (select ((x.gift_day + 1)::timestamp at time zone x.organiser_tz) > now()
          and ((x.gift_day + 1)::timestamp at time zone x.organiser_tz) <= now() + interval '1 hour'
     from public.exchanges x where x.id = current_setting('test.d2')::uuid)
  and (select ((x.gift_day + 1)::timestamp at time zone x.organiser_tz) <= now()
          and ((x.gift_day + 1)::timestamp at time zone x.organiser_tz) > now() - interval '1 hour'
     from public.exchanges x where x.id = current_setting('test.d1')::uuid),
  'D2''s end of gift day is at most an hour ahead and D1''s at most an hour behind, in zones that are not Lagos');

-- 4. Never drawn: 22023 not_drawn (the gift day has passed, but there is nothing to complete).
select is(pg_temp.val_as(pg_temp.u(6), format('public.complete_exchange(%L)', current_setting('test.d3'))),
  'err:22023:not_drawn', 'an exchange that was never drawn cannot be completed (22023, not_drawn)');

-- 5. Cancelled and already complete: the guard answers, whichever other rule would also apply.
select is(
  pg_temp.val_as(pg_temp.u(6), format('public.complete_exchange(%L)', current_setting('test.d5')))
  || '/' || pg_temp.val_as(pg_temp.u(6), format('public.complete_exchange(%L)', current_setting('test.d6'))),
  'err:22023:cancelled/err:22023:complete', 'a cancelled exchange and an already complete one refuse with the guard hint');

-- 6. The happy path, in a zone that is not Lagos, by an organiser who only organises: the call returns, completed_at is now.
select is(pg_temp.val_as(pg_temp.u(6), format('public.complete_exchange(%L)', current_setting('test.d1'))),
  '', 'the organiser completes D1 (a void answer)');
select is(
  (select (x.completed_at = now())::text from public.exchanges x where x.id = current_setting('test.d1')::uuid)
  || '/' || private.exchange_status(current_setting('test.d1')::uuid)::text
  || '/' || pg_temp.val_as(pg_temp.u(2), format('public.exchange_state(%L)', current_setting('test.d1'))),
  'true/complete/complete', 'completed_at is set to now and the exchange now reads complete, for the organiser and a member');

-- 7. One exchange_completed event per ACTIVE member (the organiser who only organises, someone not taking part, everyone taking part;
-- not Eze, who left), none with a subject, none on any other exchange.
select is(
  pg_temp.ev(current_setting('test.d1')::uuid)
  || '/' || (select count(*)::text from public.activity_events where kind = 'exchange_completed' and subject_user_id is not null
             and exchange_id = current_setting('test.d1')::uuid)
  || '/' || (select count(*)::text from public.activity_events where kind = 'exchange_completed' and exchange_id <> current_setting('test.d1')::uuid
             and exchange_id in (select id from public.exchanges where name like 'T460 D%')),
  'Ada|Bola|Chi|Dayo|Pat/0/0', 'one event per active member, naming no one, and none on another exchange');

-- 8. Unsent emails of the exchange are cancelled; the one already sent is left alone; another exchange's email is left alone.
select is(
  (select (o.cancelled_at is not null and o.sent_at is null)::text || ':' || coalesce(o.last_error_code, '-')
     from private.email_outbox o where o.exchange_id = current_setting('test.d1')::uuid and o.template = 'E24')
  || '/' || (select (o.cancelled_at is null and o.sent_at is not null)::text
               from private.email_outbox o where o.exchange_id = current_setting('test.d1')::uuid and o.template = 'E19')
  || '/' || (select (o.cancelled_at is null and o.sent_at is null)::text
               from private.email_outbox o where o.exchange_id = current_setting('test.d7')::uuid and o.template = 'E24'),
  'true:completed/true/true', 'unsent emails are cancelled, a sent one is untouched, and another exchange''s are untouched');

-- 9. After completion the giver's reads refuse. Before it, both worked.
select is(
  current_setting('test.pre')
  || '/' || pg_temp.val_as(pg_temp.u(2), format('(select count(*) from public.get_my_recipient(%L))', current_setting('test.d1')))
  || '/' || pg_temp.val_as(pg_temp.u(2), format('(select count(*) from public.open_recipient_list(%L))', current_setting('test.d1'))),
  '1/1/0/0', 'afterwards the recipient and the list refuse; just before, they worked');

-- 10. A second call: the guard says complete, and writes nothing (same events, same completion time).
do $fx$ begin
  perform set_config('test.snap', (select count(*)::text || '/' || x.completed_at::text from public.activity_events ae
    join public.exchanges x on x.id = ae.exchange_id where x.id = current_setting('test.d1')::uuid group by x.completed_at), true);
end $fx$;
select is(pg_temp.val_as(pg_temp.u(6), format('public.complete_exchange(%L)', current_setting('test.d1'))),
  'err:22023:complete', 'a second call refuses (22023, complete)');
select is((select count(*)::text || '/' || x.completed_at::text from public.activity_events ae
    join public.exchanges x on x.id = ae.exchange_id where x.id = current_setting('test.d1')::uuid group by x.completed_at),
  current_setting('test.snap'), 'and writes nothing: the same events and the same completion time');

-- 11. Once complete, the repair functions and the invite link refuse too (the writable guard, test 450, seen from here).
select is(
  pg_temp.val_as(pg_temp.u(6), format('(select count(*) from public.fix_pairs(%L))', current_setting('test.d1')))
  || '/' || pg_temp.val_as(pg_temp.u(6), format('public.get_exchange_invite_token(%L)', current_setting('test.d1'))),
  'err:22023:complete/err:22023:complete', 'a completed exchange refuses fix_pairs and hands out no invite link');

-- 12. OC-4: a pending repair does not stop completion. D4's kind is 'assign' (gift day passed, Ada has no person): complete works.
select is(private.repair_kind(current_setting('test.d4')::uuid), 'assign', 'D4 has a repair pending (a giver without a person after the gift day)');
select is(pg_temp.val_as(pg_temp.u(6), format('public.complete_exchange(%L)', current_setting('test.d4'))),
  '', 'the organiser can complete D4 although a repair is pending');
select is(
  private.exchange_status(current_setting('test.d4')::uuid)::text || '/' || private.repair_kind(current_setting('test.d4')::uuid)
  || '/' || pg_temp.ev(current_setting('test.d4')::uuid),
  'complete/none/Ada|Chi|Dayo|Pat', 'D4 is complete, needs no repair now, and every active member (not Bola, who left) has the event');

-- 13. The private function, called by the job: true on the first call, false after (already complete), cancelled, complete, never drawn.
select is(
  (select private.complete_exchange(current_setting('test.d9')::uuid))::text
  || '/' || (select private.complete_exchange(current_setting('test.d9')::uuid))::text
  || '/' || (select private.complete_exchange(current_setting('test.d5')::uuid))::text
  || '/' || (select private.complete_exchange(current_setting('test.d6')::uuid))::text
  || '/' || (select private.complete_exchange(current_setting('test.d3')::uuid))::text,
  'true/false/false/false/false', 'private.complete_exchange completes once, then is false; also false for cancelled, complete and never drawn');
select is(
  (select (x.cancelled_at is not null and x.completed_at is null)::text from public.exchanges x where x.id = current_setting('test.d5')::uuid)
  || '/' || (select (x.completed_at < now() - interval '1 day')::text from public.exchanges x where x.id = current_setting('test.d6')::uuid)
  || '/' || (select (x.completed_at is null)::text from public.exchanges x where x.id = current_setting('test.d3')::uuid),
  'true/true/true', 'the false answers wrote nothing: still cancelled, the old completion time, still not complete');
select is(pg_temp.ev(current_setting('test.d3')::uuid) || pg_temp.ev(current_setting('test.d5')::uuid), '',
  'and wrote no event for the never-drawn or the cancelled exchange');

-- 14. The two functions never mention the draw table: the shared function counts through the existing helper (the same rule test 220
-- applies to the email senders), so completion cannot be turned into a read of who gives to whom.
select ok(
  not exists (
    select 1 from pg_proc p
    where p.oid in ('public.complete_exchange(uuid)'::regprocedure, 'private.complete_exchange(uuid)'::regprocedure)
      and (p.prosrc ilike '%assign%' or p.prosrc ilike '%reserv%')),
  'neither completion function names an assignment or a reservation');

-- 15. The public function's return type has no column that could hold a pair or an address.
select ok(
  (select pg_get_function_result(p.oid) !~* '(giver|receiver|email)' from pg_proc p where p.oid = 'public.complete_exchange(uuid)'::regprocedure),
  'complete_exchange returns nothing that names a giver, a receiver or an address');

-- 16. Grants: signed-in only (anon and public cannot execute); the private function is closed to every API role.
select ok(
  has_function_privilege('authenticated', 'public.complete_exchange(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.complete_exchange(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'private.complete_exchange(uuid)', 'execute')
  and not has_function_privilege('anon', 'private.complete_exchange(uuid)', 'execute'),
  'public.complete_exchange is for signed-in people only and the private one for nobody');

-- 17. tick: still completes D7 (boundary gift day + 8 passed), now through the shared function: events, and its unsent email is cancelled.
-- D8 (never drawn, same dates) is skipped. D2 (not yet over) is untouched.
do $fx$ begin
  perform set_config('test.t1', (select format('%s/%s/%s/%s/%s', ran::text, drawn, blocked, reminders, completed) from private.tick()), true);
end $fx$;
select is(current_setting('test.t1'), 'true/0/0/0/1', 'tick completed exactly one exchange (D7) and did nothing else');
select is(
  (select (x.completed_at is not null)::text from public.exchanges x where x.id = current_setting('test.d7')::uuid)
  || '/' || (select (x.completed_at is null)::text from public.exchanges x where x.id = current_setting('test.d8')::uuid)
  || '/' || (select (x.completed_at is null)::text from public.exchanges x where x.id = current_setting('test.d2')::uuid)
  || '/' || pg_temp.ev(current_setting('test.d7')::uuid),
  'true/true/true/Ada|Bola|Chi|Pat', 'tick completed D7 with one event per active member, skipped never-drawn D8 and the not-yet-over D2');
select is(
  (select (o.cancelled_at is not null and o.sent_at is null)::text || ':' || coalesce(o.last_error_code, '-')
     from private.email_outbox o where o.exchange_id = current_setting('test.d7')::uuid and o.template = 'E24'),
  'true:completed', 'the automatic close cancels the exchange''s unsent emails, as the button does');

-- 18. A second tick completes nothing and writes nothing.
select is((select format('%s/%s/%s/%s/%s', ran::text, drawn, blocked, reminders, completed) from private.tick()),
  'true/0/0/0/0', 'a second run completes nothing');

select * from finish();
rollback;
