-- 470_cancel — slice 15 (GCO-013 Cancel exchange; GC-029 a member opening a cancelled exchange; GC-002 an invite to a cancelled exchange;
-- plan docs/tasks/slice-15.md round 2, M3; owner decisions Q5, Q7, Q12 and OC-1).
-- Covers:
--   public.cancel_exchange(p_exchange)   42501 signed out; P0002 for a member, an outsider and an unknown id; the row is locked, then the
--                                        cancelled / complete guard (22023, hint cancelled / complete, so a second tap also refuses);
--                                        allowed in every other state, before the draw, after the draw, when nobody else joined, and
--                                        after the gift day with names never drawn (Q13). Sets cancelled_at; cancels every UNSENT email
--                                        of the exchange (E10, E23, E24, E16, E08 ... the organiser's too); settles pending join requests
--                                        as declined, silently (OC-1); queues E13 "Exchange cancelled" to every active member except the
--                                        organiser, from the organiser, always sent, one per person; writes NO Activity event (Q7); leaves
--                                        the draw rows exactly as they were. Returns how many were told (0 when nobody else joined).
--   email E13                            a known template; its row names the exchange and the organiser as sender, nothing else: no
--                                        address, no pair; a claimed E13 carries the organiser's first name as other_name.
--   public.get_cancelled_exchange(p_exchange)   one row (exchange name, the canceller's first name, when) for an ACTIVE member or the
--                                        organiser of a cancelled exchange; no rows for someone who left, an outsider, or a live exchange;
--                                        no id and no address in its shape (Q12, OC-3).
--   public.get_my_cancelled_exchanges()  the same, for every cancelled exchange the caller is in (the Past list's "Cancelled by {name}").
--   public.get_invite_preview            reports a cancelled exchange as cancelled, with the day (GC-002 Joining-Unavailable-cancelled).
-- Self-contained: creates its own users inside the transaction (needs the migrations through slice 15 applied, not seed.sql).
-- Everything rolls back. Names are prefixed "T470".
-- Written BEFORE the cancel_exchange migration: until it is applied the first call to public.cancel_exchange fails (red).
-- Pass: "ok 1".."ok N", "1..N", no "not ok".
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(38);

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

-- claim_json: one run of the sender's claim (as service_role), as a json array, so what a claimed row carries can be read.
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

-- u(n): 1 Ada, 2 Bola, 3 Chi (take part), 4 Dayo (active, not taking part), 5 Eze (left), 6 Pat (organiser, only organising), 7 Fola (outsider,
-- and the pending request).
create function pg_temp.u(n int) returns uuid
language sql immutable as $$
  select ('b0000000-0000-4000-8000-' || lpad('47' || lpad(n::text, 2, '0'), 12, '0'))::uuid
$$;

create function pg_temp.mkx(p_name text, p_org uuid, p_join_by timestamptz, p_gift date, p_tz text default 'Africa/Lagos') returns uuid
language plpgsql as $$
declare
  v uuid;
begin
  insert into public.exchanges (organiser_id, name, budget_min_kobo, budget_max_kobo, join_by_at, draw_mode, gift_day, organiser_tz, tint)
  values (p_org, p_name, 1000000, 2000000, p_join_by, 'organiser_chooses', p_gift, p_tz, 'clay')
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

-- rcpt: who got an E13 for an exchange, by first name.
create function pg_temp.rcpt(p_ex uuid) returns text
language sql as $$
  select coalesce((select string_agg(p.display_name, '|' order by p.display_name)
           from private.email_outbox o join public.profiles p on p.id = o.recipient_user_id
          where o.template = 'E13' and o.exchange_id = p_ex), '')
$$;

do $fx$ begin
  perform pg_temp.mk_user(pg_temp.u(i), 'u470-' || i || '@example.test',
    jsonb_build_object('first_name', (array['Ada', 'Bola', 'Chi', 'Dayo', 'Eze', 'Pat', 'Fola'])[i]))
  from generate_series(1, 7) i;
end $fx$;

-- Fixtures. The organiser of all but C4 is Pat, who only organises.
--   C1 BeforeDraw   open; Ada, Bola take part, Dayo does not, Eze left; Fola has a pending request; unsent E10, E23, E24, E16, E08 and
--                   one sent E19 on it.
--   C2 AfterDraw    drawn as a ring (Ada, Bola, Chi); an unsent E24.
--   C3 Alone        open; only Pat.
--   C4 OrgTaking    open; the organiser is Ada and takes part; Bola, Chi.
--   C5 Complete     drawn, complete.
--   C6 NeverDrawn   the gift day passed three days ago and nobody was ever drawn (Q13); Ada, Bola.
--   C7 Live         open, never cancelled: the control for the reads.
do $fx$ begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('test.c1', pg_temp.mkx('T470 C1 BeforeDraw', pg_temp.u(6), now() + interval '5 days', current_date + 20)::text, true);
  perform set_config('test.c2', pg_temp.mkx('T470 C2 AfterDraw', pg_temp.u(6), now() - interval '5 days', current_date + 20)::text, true);
  perform set_config('test.c3', pg_temp.mkx('T470 C3 Alone', pg_temp.u(6), now() + interval '5 days', current_date + 20)::text, true);
  perform set_config('test.c4', pg_temp.mkx('T470 C4 OrgTaking', pg_temp.u(1), now() + interval '5 days', current_date + 20)::text, true);
  perform set_config('test.c5', pg_temp.mkx('T470 C5 Complete', pg_temp.u(6), now() - interval '40 days', current_date - 20)::text, true);
  perform set_config('test.c6', pg_temp.mkx('T470 C6 NeverDrawn', pg_temp.u(6), now() - interval '30 days', current_date - 3)::text, true);
  perform set_config('test.c7', pg_temp.mkx('T470 C7 Live', pg_temp.u(6), now() + interval '5 days', current_date + 20)::text, true);
  if (select count(*) from public.exchanges where name like 'T470 C%') <> 7 then
    raise exception 'T470 fixture: expected 7 exchanges, found %', (select count(*) from public.exchanges where name like 'T470 C%');
  end if;

  perform pg_temp.mem(current_setting('test.c1')::uuid, 1, now() - interval '3 days');
  perform pg_temp.mem(current_setting('test.c1')::uuid, 2, now() - interval '2 days');
  perform pg_temp.mem(current_setting('test.c1')::uuid, 4, now() - interval '1 day', false);
  perform pg_temp.mem(current_setting('test.c1')::uuid, 5, now() - interval '4 days', true, 'left');
  perform pg_temp.mem(current_setting('test.c2')::uuid, 1, now() - interval '30 days');
  perform pg_temp.mem(current_setting('test.c2')::uuid, 2, now() - interval '29 days');
  perform pg_temp.mem(current_setting('test.c2')::uuid, 3, now() - interval '28 days');
  perform pg_temp.mem(current_setting('test.c4')::uuid, 2, now() - interval '2 days');
  perform pg_temp.mem(current_setting('test.c4')::uuid, 3, now() - interval '1 day');
  perform pg_temp.mem(current_setting('test.c5')::uuid, 1, now() - interval '100 days');
  perform pg_temp.mem(current_setting('test.c5')::uuid, 2, now() - interval '99 days');
  perform pg_temp.mem(current_setting('test.c5')::uuid, 3, now() - interval '98 days');
  perform pg_temp.mem(current_setting('test.c6')::uuid, 1, now() - interval '50 days');
  perform pg_temp.mem(current_setting('test.c6')::uuid, 2, now() - interval '49 days');
  perform pg_temp.mem(current_setting('test.c7')::uuid, 1, now() - interval '3 days');
  perform pg_temp.mem(current_setting('test.c7')::uuid, 2, now() - interval '2 days');
  -- Ada is the organiser of C4 and takes part (her member row is taking part).
  update public.exchange_members set taking_part = true where exchange_id = current_setting('test.c4')::uuid and user_id = pg_temp.u(1);

  perform pg_temp.ring(current_setting('test.c2')::uuid);
  perform pg_temp.ring(current_setting('test.c5')::uuid);
  update public.exchanges set draw_round = 1 where id in (current_setting('test.c2')::uuid, current_setting('test.c5')::uuid);
  update public.exchanges set completed_at = now() - interval '2 days' where id = current_setting('test.c5')::uuid;

  insert into public.join_requests (exchange_id, user_id) values (current_setting('test.c1')::uuid, pg_temp.u(7));
  insert into private.email_outbox (template, recipient_user_id, exchange_id, send_after, dedupe_key) values
    ('E10', pg_temp.u(1), current_setting('test.c1')::uuid, now() + interval '1 hour', 'T470-e10'),
    ('E23', pg_temp.u(2), current_setting('test.c1')::uuid, now() + interval '1 hour', 'T470-e23'),
    ('E24', pg_temp.u(1), current_setting('test.c1')::uuid, now() + interval '1 hour', 'T470-e24'),
    ('E16', pg_temp.u(6), current_setting('test.c1')::uuid, now() + interval '1 hour', 'T470-e16'),
    ('E08', pg_temp.u(6), current_setting('test.c1')::uuid, now() + interval '1 hour', 'T470-e08'),
    ('E24', pg_temp.u(1), current_setting('test.c2')::uuid, now() + interval '1 hour', 'T470-e24-c2');
  insert into private.email_outbox (template, recipient_user_id, exchange_id, send_after, sent_at, dedupe_key)
    values ('E19', pg_temp.u(2), current_setting('test.c1')::uuid, now() - interval '5 days', now() - interval '5 days', 'T470-e19-sent');
  perform set_config('test.tok1', (select invite_token from public.exchanges where id = current_setting('test.c1')::uuid), true);
  perform set_config('test.tok7', (select invite_token from public.exchanges where id = current_setting('test.c7')::uuid), true);
  -- The draw rows of C2 as they are before the cancel (ids, not who gives to whom).
  perform set_config('test.rows2', (select array_agg(id order by id)::text from private.assignments
                                    where exchange_id = current_setting('test.c2')::uuid and superseded_at is null), true);
  -- Park every other exchange so the claim below reads only fixtures (this transaction rolls back).
  update public.exchanges set cancelled_at = now() where cancelled_at is null and name not like 'T470 C%';
  update private.email_outbox set cancelled_at = now()
    where sent_at is null and cancelled_at is null and (exchange_id is null or exchange_id not in (select id from public.exchanges where name like 'T470 C%'));
end $fx$;

-- 1. Signed out: 42501 (anon has no execute). 2. Only the organiser: a member, an outsider and an unknown id get P0002.
select is(pg_temp.val_as(null, format('(select count(*) from public.cancel_exchange(%L))', current_setting('test.c1'))),
  'err:42501:', 'a signed-out caller is refused (42501)');
select is(
  pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.cancel_exchange(%L))', current_setting('test.c1')))
  || '/' || pg_temp.val_as(pg_temp.u(7), format('(select count(*) from public.cancel_exchange(%L))', current_setting('test.c1')))
  || '/' || pg_temp.val_as(pg_temp.u(6), format('(select count(*) from public.cancel_exchange(%L))', gen_random_uuid())),
  'err:P0002:/err:P0002:/err:P0002:', 'a member, an outsider and an unknown id get P0002');
select is((select cancelled_at is null from public.exchanges where id = current_setting('test.c1')::uuid), true,
  'those refusals cancelled nothing');

-- 3. A complete exchange cannot be cancelled (nothing can be cancelled once complete: GCO-015).
select is(pg_temp.val_as(pg_temp.u(6), format('(select count(*) from public.cancel_exchange(%L))', current_setting('test.c5'))),
  'err:22023:complete', 'a complete exchange refuses to be cancelled (22023, complete)');

-- 4. Before the draw: Ada, Bola and Dayo (active, not taking part) are told; not Eze (left) and not Pat (the organiser).
select is(pg_temp.val_as(pg_temp.u(6), format('(select told from public.cancel_exchange(%L))', current_setting('test.c1'))),
  '3', 'cancelling before the draw tells the three other active members');
select is(
  (select (x.cancelled_at = now())::text from public.exchanges x where x.id = current_setting('test.c1')::uuid)
  || '/' || private.exchange_status(current_setting('test.c1')::uuid)::text
  || '/' || pg_temp.val_as(pg_temp.u(1), format('public.exchange_state(%L)', current_setting('test.c1'))),
  'true/cancelled/cancelled', 'cancelled_at is now and the exchange reads cancelled, for a member too');

-- 5. E13: exactly Ada, Bola, Dayo; from the organiser; the row holds the exchange id and nothing else; no address, no pair, always sent.
select is(pg_temp.rcpt(current_setting('test.c1')::uuid), 'Ada|Bola|Dayo', 'E13 went to Ada, Bola and Dayo only: not to Pat (organiser) nor Eze (left)');
select is(
  (select bool_and(o.sender_id = pg_temp.u(6) and o.cancelled_at is null and o.sent_at is null
                   and o.payload = jsonb_build_object('exchange_id', o.exchange_id)
                   and o.recipient_email is null and o.dedupe_key = 'cancel:' || o.exchange_id::text || ':' || o.recipient_user_id::text)::text
     from private.email_outbox o where o.template = 'E13' and o.exchange_id = current_setting('test.c1')::uuid),
  'true', 'each E13 is from the organiser, still to send, carries only the exchange id, no address, and has its one-per-person key');
-- A person who turned every toggle off still gets it (the always-sent line on the Notifications board).
do $fx$ begin
  insert into public.user_settings (user_id, notify_someone_joins, notify_names_drawn, notify_join_by_reminder, notify_event_reminder)
    values (pg_temp.u(2), false, false, false, false)
    on conflict (user_id) do update set notify_someone_joins = false, notify_names_drawn = false,
      notify_join_by_reminder = false, notify_event_reminder = false;
end $fx$;
select is(
  (select count(*)::text from private.email_outbox o where o.template = 'E13' and o.exchange_id = current_setting('test.c1')::uuid and o.recipient_user_id = pg_temp.u(2)),
  '1', 'Bola, who has every email toggle off, was still sent E13 (it cannot be turned off)');

-- 6. Every UNSENT email of the exchange was cancelled (E10, E23, E24, E16, E08, the organiser's too); the sent E19 stays; E13 is not cancelled.
select is(
  (select string_agg(o.template || ':' || (o.cancelled_at is not null)::text || ':' || coalesce(o.last_error_code, '-'), '|' order by o.template)
     from private.email_outbox o where o.exchange_id = current_setting('test.c1')::uuid and o.template in ('E10', 'E23', 'E24', 'E16', 'E08'))
  || '/' || (select (o.cancelled_at is null and o.sent_at is not null)::text from private.email_outbox o where o.dedupe_key = 'T470-e19-sent')
  || '/' || (select count(*)::text from private.email_outbox o where o.exchange_id = current_setting('test.c1')::uuid
               and o.sent_at is null and o.cancelled_at is null and o.template <> 'E13'),
  'E08:true:cancelled|E10:true:cancelled|E16:true:cancelled|E23:true:cancelled|E24:true:cancelled/true/0',
  'every unsent email of the exchange is cancelled, the sent one is untouched, and only E13 is left to send');
select is(
  (select (o.cancelled_at is null)::text from private.email_outbox o where o.dedupe_key = 'T470-e24-c2'),
  'true', 'another exchange''s unsent email is untouched');

-- 7. The pending request is declined silently (OC-1): the status, a decision time, no email about it.
select is(
  (select r.status::text || ':' || (r.decided_at is not null)::text from public.join_requests r where r.exchange_id = current_setting('test.c1')::uuid)
  || '/' || (select count(*)::text from private.email_outbox o where o.exchange_id = current_setting('test.c1')::uuid and o.template in ('E08', 'E09')
               and o.cancelled_at is null),
  'declined:true/0', 'the pending request is declined, and nobody is emailed about it');

-- 8. No Activity event at all (Q7): members get the email, and the exchange is no longer there for them.
select is((select count(*)::text from public.activity_events where exchange_id in (current_setting('test.c1')::uuid)), '0',
  'cancelling wrote no Activity event');

-- 9. A second tap refuses, and writes nothing more: still three E13 rows.
select is(
  pg_temp.val_as(pg_temp.u(6), format('(select count(*) from public.cancel_exchange(%L))', current_setting('test.c1')))
  || '/' || (select count(*)::text from private.email_outbox where template = 'E13' and exchange_id = current_setting('test.c1')::uuid),
  'err:22023:cancelled/3', 'a second cancel refuses (22023, cancelled) and queues nothing more');

-- 10. After the draw: told is 3 (Ada, Bola, Chi; Pat only organises); the draw rows are exactly as they were and still unreadable.
select is(pg_temp.val_as(pg_temp.u(6), format('(select told from public.cancel_exchange(%L))', current_setting('test.c2'))),
  '3', 'cancelling after the draw tells the three people in it');
select is(
  (select array_agg(id order by id)::text from private.assignments where exchange_id = current_setting('test.c2')::uuid and superseded_at is null)
  || '/' || (select count(*)::text from private.assignments where exchange_id = current_setting('test.c2')::uuid),
  current_setting('test.rows2') || '/3', 'the draw rows are untouched by cancelling: the same three, none superseded, none added');
select is(
  pg_temp.val_as(pg_temp.u(6), 'select count(*) from private.assignments')
  || '/' || pg_temp.val_as(pg_temp.u(1), 'select count(*) from private.assignments'),
  'err:42501:/err:42501:', 'the draw table is still refused to the organiser and to a member after cancelling');
select is(
  (select (o.cancelled_at is not null)::text from private.email_outbox o where o.dedupe_key = 'T470-e24-c2'),
  'true', 'the unsent reminder on the drawn exchange was cancelled too');

-- 11. Nobody else joined: nobody to tell; the exchange is cancelled; no email at all.
select is(pg_temp.val_as(pg_temp.u(6), format('(select told from public.cancel_exchange(%L))', current_setting('test.c3'))),
  '0', 'cancelling when nobody else joined tells nobody (told = 0)');
select is(
  (select (x.cancelled_at is not null)::text from public.exchanges x where x.id = current_setting('test.c3')::uuid)
  || '/' || (select count(*)::text from private.email_outbox where exchange_id = current_setting('test.c3')::uuid),
  'true/0', 'and it is cancelled with no email queued');

-- 12. An organiser who takes part: the others are told, not the organiser (she cancelled it herself).
select is(pg_temp.val_as(pg_temp.u(1), format('(select told from public.cancel_exchange(%L))', current_setting('test.c4'))),
  '2', 'an organiser who takes part cancels and tells the two others');
select is(pg_temp.rcpt(current_setting('test.c4')::uuid), 'Bola|Chi', 'E13 went to Bola and Chi, not to the organiser who cancelled');

-- 13. Names never drawn after the gift day (Q13): the organiser can cancel it.
select is(pg_temp.val_as(pg_temp.u(6), format('(select told from public.cancel_exchange(%L))', current_setting('test.c6'))),
  '2', 'an exchange whose gift day passed with names never drawn can be cancelled');

-- 14. Everything that wrote to the exchange now refuses it (the guard of test 450, seen after a real cancel).
select is(
  pg_temp.val_as(pg_temp.u(6), format('public.complete_exchange(%L)', current_setting('test.c6')))
  || '/' || pg_temp.val_as(pg_temp.u(6), format('public.get_exchange_invite_token(%L)', current_setting('test.c1')))
  || '/' || pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.leave_exchange(%L))', current_setting('test.c1'))),
  'err:22023:cancelled/err:22023:cancelled/err:22023:cancelled', 'after a real cancel, completing, the invite link and leaving all refuse');

-- 15. The invite preview of a cancelled exchange: status cancelled, with the day, the name and the organiser's first name (Q12).
select is(
  (select (j ->> 'status') || '/' || (j ->> 'exchange_name') || '/' || (j ->> 'inviter_name') || '/' || ((j ->> 'cancelled_at') is not null)::text
     from (select public.get_invite_preview(current_setting('test.tok1')) j) s),
  'cancelled/T470 C1 BeforeDraw/Pat/true', 'the invite preview reports cancelled, naming the exchange and the organiser, with a day');
select is(
  (select (j ->> 'status') from (select public.get_invite_preview(current_setting('test.tok7')) j) s),
  'open', 'a live exchange''s preview is still open');

-- 16. get_cancelled_exchange: an active member and the organiser get one row; someone who left, an outsider and a live exchange get none.
select is(
  pg_temp.val_as(pg_temp.u(1), format('(select exchange_name || ''/'' || cancelled_by_first || ''/'' || (cancelled_at is not null)::text from public.get_cancelled_exchange(%L))', current_setting('test.c1')))
  || '|' || pg_temp.val_as(pg_temp.u(4), format('(select exchange_name || ''/'' || cancelled_by_first from public.get_cancelled_exchange(%L))', current_setting('test.c1')))
  || '|' || pg_temp.val_as(pg_temp.u(6), format('(select exchange_name || ''/'' || cancelled_by_first from public.get_cancelled_exchange(%L))', current_setting('test.c1'))),
  'T470 C1 BeforeDraw/Pat/true|T470 C1 BeforeDraw/Pat|T470 C1 BeforeDraw/Pat',
  'a member, a member who takes no part and the organiser each read the name and who cancelled it');
select is(
  pg_temp.val_as(pg_temp.u(5), format('(select count(*) from public.get_cancelled_exchange(%L))', current_setting('test.c1')))
  || '/' || pg_temp.val_as(pg_temp.u(7), format('(select count(*) from public.get_cancelled_exchange(%L))', current_setting('test.c1')))
  || '/' || pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.get_cancelled_exchange(%L))', current_setting('test.c7')))
  || '/' || pg_temp.val_as(pg_temp.u(6), format('(select count(*) from public.get_cancelled_exchange(%L))', gen_random_uuid())),
  '0/0/0/0', 'someone who left, an outsider, a live exchange and an unknown id all get no rows');
select is(pg_temp.val_as(null, format('(select count(*) from public.get_cancelled_exchange(%L))', current_setting('test.c1'))),
  'err:42501:', 'a signed-out caller is refused (42501)');
select is(
  pg_temp.val_as(pg_temp.u(1), format('(select cancelled_by_first from public.get_cancelled_exchange(%L))', current_setting('test.c4'))),
  'Ada', 'the canceller''s first name is the organiser at cancel time (here Ada, the organiser of C4)');

-- 17. get_my_cancelled_exchanges: every cancelled exchange the caller is in. Ada: C1, C2, C4, C6 (all four, not live C7, not complete C5).
select is(
  pg_temp.val_as(pg_temp.u(1), $$(select string_agg(x.name || ':' || m.cancelled_by_first, '|' order by x.name)
       from public.get_my_cancelled_exchanges() m join public.exchanges x on x.id = m.exchange_id)$$),
  'T470 C1 BeforeDraw:Pat|T470 C2 AfterDraw:Pat|T470 C4 OrgTaking:Ada|T470 C6 NeverDrawn:Pat',
  'a member reads each cancelled exchange she is in with who cancelled it, and not a live or a complete one');
select is(
  pg_temp.val_as(pg_temp.u(5), '(select count(*) from public.get_my_cancelled_exchanges())')
  || '/' || pg_temp.val_as(pg_temp.u(7), '(select count(*) from public.get_my_cancelled_exchanges())')
  || '/' || pg_temp.val_as(null, '(select count(*) from public.get_my_cancelled_exchanges())'),
  '0/0/err:42501:', 'someone who left and an outsider read none; a signed-out caller is refused');

-- 18. Return shapes: no id of a person, no address, no draw column.
select ok(
  (select pg_get_function_result('public.cancel_exchange(uuid)'::regprocedure) = 'TABLE(told integer)'
      and pg_get_function_result('public.get_cancelled_exchange(uuid)'::regprocedure) = 'TABLE(exchange_name text, cancelled_by_first text, cancelled_at timestamp with time zone)'
      and pg_get_function_result('public.get_my_cancelled_exchanges()'::regprocedure) = 'TABLE(exchange_id uuid, cancelled_by_first text)'),
  'the three new functions return exactly: a count; a name, a first name and a time; an exchange id and a first name');
select ok(
  not exists (
    select 1 from pg_proc p
    where p.oid in ('public.cancel_exchange(uuid)'::regprocedure, 'public.get_cancelled_exchange(uuid)'::regprocedure,
                    'public.get_my_cancelled_exchanges()'::regprocedure)
      and (p.prosrc ilike '%assign%' or p.prosrc ilike '%reserv%'))
  and not exists (
    select 1 from pg_proc p
    where p.oid in ('public.get_cancelled_exchange(uuid)'::regprocedure, 'public.get_my_cancelled_exchanges()'::regprocedure)
      and p.prosrc ilike '%email%'),
  'none of the three reads the draw or a reservation, and the two reads touch no address');
select ok(
  has_function_privilege('authenticated', 'public.cancel_exchange(uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.get_cancelled_exchange(uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.get_my_cancelled_exchanges()', 'execute')
  and not has_function_privilege('anon', 'public.cancel_exchange(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.get_cancelled_exchange(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.get_my_cancelled_exchanges()', 'execute'),
  'the three new functions are for signed-in people only');

-- 19. The claim: a claimed E13 names the exchange and the organiser's first name, carries only its own recipient's address, and the claim
-- has no new column (test 370 pins the exact list).
do $fx$ begin
  perform set_config('test.claim', pg_temp.claim_json()::text, true);
end $fx$;
select is(
  (select string_agg(c ->> 'to_name' || ':' || (c ->> 'other_name') || ':' || (c ->> 'exchange_name'), '|' order by c ->> 'to_name')
     from jsonb_array_elements(current_setting('test.claim')::jsonb) c
    where c ->> 'template' = 'E13' and c ->> 'exchange_name' = 'T470 C1 BeforeDraw'),
  'Ada:Pat:T470 C1 BeforeDraw|Bola:Pat:T470 C1 BeforeDraw|Dayo:Pat:T470 C1 BeforeDraw',
  'a claimed E13 carries the recipient''s name, the organiser''s first name and the exchange name');
select ok(
  (select bool_and((c ->> 'to_email') = (select u.email::text from auth.users u where u.id = o.recipient_user_id))
     from jsonb_array_elements(current_setting('test.claim')::jsonb) c join private.email_outbox o on o.id = (c ->> 'id')::uuid
    where c ->> 'template' = 'E13')
  and not exists (select 1 from jsonb_array_elements(current_setting('test.claim')::jsonb) c, jsonb_each_text(c) kv
                  where c ->> 'template' = 'E13' and kv.key <> 'to_email' and kv.value like '%@%'),
  'each claimed E13 carries its own recipient''s address and no other value holds an address');
select is(
  (select count(*)::text from jsonb_array_elements(current_setting('test.claim')::jsonb) c where c ->> 'template' <> 'E13'),
  '0', 'the cancelled unsent emails were not claimed: only E13 went out');

select * from finish();
rollback;
