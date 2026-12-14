-- 520_delete_account — slice 16 (GC-028 Delete account; GC-017 repairs; GCO-013/014; plan docs/tasks/slice-16.md round 2, M4;
-- owner decisions Q1, Q2, Q7, Q8, BC1, D1, D2, requirements OR-1 to OR-8; AC-21 to AC-49).
-- Covers public.delete_my_account(p_handovers jsonb) and public.get_account_deletion_preview():
--   who may call           42501 signed out, and 42501 for an already anonymised caller (a stale token after deletion).
--   validation (nothing changes)   22023 invalid_handovers (not an array, an exchange the caller does not organise, the same exchange twice);
--                          22023 handover_required (an organised live exchange with candidates and no choice); 22023 not_eligible (the target
--                          is not an active taking-part member of that exchange: hand_over_organiser's own rule, CALLED not copied).
--   a person before the draw        leaves every live exchange; pending join requests declined silently (Q8); live lists soft-deleted, items kept;
--                          unsent mail to them cancelled; the profile is anonymised; the login, its settings and its sessions are gone.
--   a giver after the draw          their assignments are superseded (as giver and as receiver), every other pair is untouched, and the organiser
--                          gets ONE E16 naming only the leaver (AC-22, AC-23).
--   an organiser taking part        hands over (the new organiser, E14 flagged organiser_left_unwrap) and then leaves; join requests move with
--                          the exchange. An organiser who only organises: the same, and the invite records stay (D2c).
--   an organiser with nobody else   the exchange is cancelled, nobody is told (no E13), its invite records are deleted (D2b).
--   an organiser of several         one hand-over, one cancel (E13 flagged for the person still active but not taking part), one leave.
--   past the gift day               still hands over (Q7).
--   complete and cancelled          untouched: still there, membership and organiser as they were, the invite records of a complete exchange deleted.
--   address scrub (D1, D2)          no outbox row keeps their address, unsent ones cancelled; E26 is queued with the address and no user; invite
--                          rows with their own address are deleted.
--   preview                 one row per live exchange of the caller, own exchanges only.
-- Self-contained: creates its own users inside the transaction (needs the migrations through slice 16 M4 applied, not seed.sql).
-- Everything rolls back. Names are prefixed "T520".
-- Written BEFORE the delete_account migration: until it is applied neither function exists (red).
-- Pass: "ok 1".."ok N", "1..N", no "not ok".
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(78);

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

-- u(n): 1 Pia, 2 Gus, 3 Hari, 4 Ivy, 5 Omar, 6 Olu, 7 Quin, 8 Rae, 9 Sol, 10 Tia, 11 Uma, 12 Vic, 13 Wes, 14 Xan, 15 Yul, 16 Zed, 17 Ana,
-- 18 Bea, 19 Cal, 20 Dee, 21 Eli.
create function pg_temp.u(n int) returns uuid
language sql immutable as $$
  select ('b0000000-0000-4000-8000-' || lpad('520' || lpad(n::text, 2, '0'), 12, '0'))::uuid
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

create function pg_temp.mem(p_ex uuid, p_n int, p_joined timestamptz, p_taking boolean default true) returns void
language sql as $$
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at) values (p_ex, pg_temp.u(p_n), p_taking, p_joined)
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

create function pg_temp.x(p_key text) returns uuid
language sql stable as $$ select current_setting('test.' || p_key)::uuid $$;

create function pg_temp.del(who int, p_handovers text default '[]') returns text
language sql as $$
  select pg_temp.val_as(pg_temp.u(who), format('select count(*) from (select public.delete_my_account(%L::jsonb)) s', p_handovers))
$$;

create function pg_temp.hand(p_ex uuid, p_member uuid) returns text
language sql as $$
  select jsonb_build_array(jsonb_build_object('exchange', p_ex, 'member', p_member))::text
$$;

-- Everything a refused call must leave alone, as one hash.
create function pg_temp.snap() returns text
language sql as $$
  select md5(
    coalesce((select string_agg(to_jsonb(t)::text, '|' order by t.id) from public.exchanges t where t.name like 'T520%'), '') ||
    coalesce((select string_agg(to_jsonb(t)::text, '|' order by t.id) from public.exchange_members t), '') ||
    coalesce((select string_agg(to_jsonb(t)::text, '|' order by t.id) from public.wishlists t where t.name like 'T520%'), '') ||
    coalesce((select string_agg(to_jsonb(t)::text, '|' order by t.id) from public.profiles t where t.id::text like 'b0000000-0000-4000-8000-0000000520%'), '') ||
    coalesce((select string_agg(to_jsonb(t)::text, '|' order by t.id) from public.join_requests t), '') ||
    coalesce((select string_agg(to_jsonb(t)::text, '|' order by t.id) from private.email_outbox t), '') ||
    coalesce((select string_agg(to_jsonb(t)::text, '|' order by t.id) from public.email_invites t), '') ||
    coalesce((select string_agg(to_jsonb(t)::text, '|' order by t.id) from private.assignments t), '') ||
    (select count(*)::text from auth.users where id::text like 'b0000000-0000-4000-8000-0000000520%') ||
    (select count(*)::text from public.activity_events))
$$;

do $fx$ begin
  perform pg_temp.mk_user(pg_temp.u(i), 'u520-' || i || '@example.test',
    jsonb_build_object('first_name', (array['Pia', 'Gus', 'Hari', 'Ivy', 'Omar', 'Olu', 'Quin', 'Rae', 'Sol', 'Tia', 'Uma', 'Vic', 'Wes', 'Xan', 'Yul', 'Zed', 'Ana', 'Bea', 'Cal', 'Dee', 'Eli'])[i]))
  from generate_series(1, 21) i;
end $fx$;

-- Fixtures (see the file header for who is deleted and what each exchange is for).
do $fx$
declare
  v_open timestamptz := now() + interval '5 days';
  v_gift date := current_date + 20;
  v_list uuid;
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('test.x1', pg_temp.mkx('T520 X1 Open', pg_temp.u(18), v_open, v_gift)::text, true);
  perform set_config('test.x2', pg_temp.mkx('T520 X2 Request', pg_temp.u(18), v_open, v_gift)::text, true);
  perform set_config('test.x3', pg_temp.mkx('T520 X3 Drawn', pg_temp.u(5), now() - interval '5 days', v_gift)::text, true);
  perform set_config('test.x5', pg_temp.mkx('T520 X5 Taking', pg_temp.u(6), v_open, v_gift, true)::text, true);
  perform set_config('test.x6', pg_temp.mkx('T520 X6 Only', pg_temp.u(9), v_open, v_gift)::text, true);
  perform set_config('test.x7', pg_temp.mkx('T520 X7 Alone', pg_temp.u(11), v_open, v_gift)::text, true);
  perform set_config('test.x8', pg_temp.mkx('T520 X8 Several A', pg_temp.u(12), v_open, v_gift)::text, true);
  perform set_config('test.x9', pg_temp.mkx('T520 X9 Several B', pg_temp.u(12), v_open, v_gift)::text, true);
  perform set_config('test.x10', pg_temp.mkx('T520 X10 Member', pg_temp.u(18), v_open, v_gift)::text, true);
  perform set_config('test.x11', pg_temp.mkx('T520 X11 Passed', pg_temp.u(15), now() - interval '30 days', current_date - 3)::text, true);
  perform set_config('test.x12', pg_temp.mkx('T520 X12 Complete', pg_temp.u(17), now() - interval '40 days', current_date - 20)::text, true);
  perform set_config('test.x13', pg_temp.mkx('T520 X13 Cancelled', pg_temp.u(18), v_open, v_gift)::text, true);
  perform set_config('test.x14', pg_temp.mkx('T520 X14 Dee', pg_temp.u(20), v_open, v_gift)::text, true);

  perform pg_temp.mem(pg_temp.x('x1'), 1, now() - interval '30 days');
  perform pg_temp.mem(pg_temp.x('x1'), 3, now() - interval '29 days');
  perform pg_temp.mem(pg_temp.x('x3'), 2, now() - interval '30 days');
  perform pg_temp.mem(pg_temp.x('x3'), 3, now() - interval '29 days');
  perform pg_temp.mem(pg_temp.x('x3'), 4, now() - interval '28 days');
  perform pg_temp.mem(pg_temp.x('x3'), 19, now() - interval '27 days');
  perform pg_temp.mem(pg_temp.x('x5'), 7, now() - interval '30 days');
  perform pg_temp.mem(pg_temp.x('x5'), 8, now() - interval '29 days');
  perform pg_temp.mem(pg_temp.x('x6'), 10, now() - interval '30 days');
  perform pg_temp.mem(pg_temp.x('x8'), 13, now() - interval '30 days');
  perform pg_temp.mem(pg_temp.x('x9'), 14, now() - interval '30 days', false);
  perform pg_temp.mem(pg_temp.x('x10'), 12, now() - interval '30 days');
  perform pg_temp.mem(pg_temp.x('x11'), 16, now() - interval '50 days');
  perform pg_temp.mem(pg_temp.x('x12'), 3, now() - interval '100 days');
  perform pg_temp.mem(pg_temp.x('x13'), 17, now() - interval '3 days');
  perform pg_temp.mem(pg_temp.x('x14'), 21, now() - interval '3 days');

  perform pg_temp.ring(pg_temp.x('x3'));
  update public.exchanges set draw_round = 1 where id = pg_temp.x('x3');
  -- Rae joins X3 after the draw (as a repair-then-join would leave her): taking part, but no live assignment row of her own.
  perform pg_temp.mem(pg_temp.x('x3'), 8, now() - interval '1 day');
  update public.exchanges set completed_at = now() - interval '2 days' where id = pg_temp.x('x12');
  update public.exchanges set cancelled_at = now() where id = pg_temp.x('x13');

  -- Pia: a pending request, a live list with an item attached to X1, an empty list, a session.
  insert into public.join_requests (exchange_id, user_id) values (pg_temp.x('x2'), pg_temp.u(1));
  insert into public.join_requests (exchange_id, user_id) values (pg_temp.x('x5'), pg_temp.u(19));
  insert into public.wishlists (owner_id, name) values (pg_temp.u(1), 'T520 Pia list') returning id into v_list;
  insert into public.wishlist_items (wishlist_id, name, priority) values (v_list, 'T520 Pia item', 'most_wanted');
  update public.exchange_members set attached_wishlist_id = v_list where exchange_id = pg_temp.x('x1') and user_id = pg_temp.u(1);
  insert into public.wishlists (owner_id, name) values (pg_temp.u(1), 'T520 Pia empty');
  insert into auth.sessions (id, user_id) values (gen_random_uuid(), pg_temp.u(1));

  -- Mail: Pia's address (an invite sent before she had an account: sent and unsent), mail to her as a user, and invite records.
  insert into private.email_outbox (template, recipient_email, exchange_id, sender_id, dedupe_key, sent_at)
    values ('E06', 'u520-1@example.test', pg_temp.x('x1'), pg_temp.u(18), 'T520-pia-e06-sent', now() - interval '3 days');
  insert into private.email_outbox (template, recipient_email, exchange_id, sender_id, dedupe_key, send_after)
    values ('E06', 'U520-1@Example.Test', pg_temp.x('x1'), pg_temp.u(18), 'T520-pia-e06-unsent', now() + interval '1 hour');
  insert into private.email_outbox (template, recipient_user_id, exchange_id, dedupe_key, send_after)
    values ('E24', pg_temp.u(1), pg_temp.x('x1'), 'T520-pia-e24', now() + interval '1 hour');
  insert into public.email_invites (exchange_id, invited_address, sent_by) values
    (pg_temp.x('x1'), 'u520-1@example.test', pg_temp.u(18)),
    (pg_temp.x('x1'), 'friend-of-bea-520@example.test', pg_temp.u(18)),
    (pg_temp.x('x6'), 'friend-520@example.test', pg_temp.u(9)),
    (pg_temp.x('x7'), 'alone-520@example.test', pg_temp.u(11)),
    (pg_temp.x('x12'), 'done-520@example.test', pg_temp.u(17));
  create temp table t520_ids on commit drop as select id from private.email_outbox;
end $fx$;

-- 1-2. Signed out cannot call either function.
select is(pg_temp.val_as(null, 'select count(*) from (select public.delete_my_account(''[]''::jsonb)) s'), 'err:42501:', 'anon cannot delete an account');
select is(pg_temp.val_as(null, 'select count(*) from public.get_account_deletion_preview()'), 'err:42501:', 'anon cannot read the deletion preview');

-- 3-5. The preview: one row per live exchange of the caller, theirs only, with the facts the sheet needs and nothing else.
select is(pg_temp.val_as(pg_temp.u(12), 'select string_agg(exchange_name || '':'' || you_organise::text || '':'' || has_candidates::text, ''|'' order by exchange_name) from public.get_account_deletion_preview()'),
  'T520 X10 Member:false:false|T520 X8 Several A:true:true|T520 X9 Several B:true:false', 'Vic sees the three live exchanges, which are his, and whether each has someone to take over');
select is(pg_temp.val_as(pg_temp.u(2), 'select string_agg(exchange_name || '':'' || drawn::text || '':'' || organiser_name, ''|'') from public.get_account_deletion_preview()'),
  'T520 X3 Drawn:true:Omar', 'a drawn exchange reads "drawn" for a person taking part, with the organiser''s name');
-- R1-1: "drawn" means the caller has a live assignment of their own, not that the exchange has some.
select is(pg_temp.val_as(pg_temp.u(8), 'select drawn from public.get_account_deletion_preview() where exchange_name = ''T520 X3 Drawn'''), 'false',
  'a member of a drawn exchange with no live assignment of their own reads drawn = false');
select is(pg_temp.val_as(pg_temp.u(3), 'select drawn from public.get_account_deletion_preview() where exchange_name = ''T520 X3 Drawn'''), 'true',
  'a member who does have a live assignment still reads drawn = true');
select is(pg_temp.val_as(pg_temp.u(17), 'select count(*) from public.get_account_deletion_preview()'), '0',
  'cancelled and complete exchanges are not in the preview');

-- 6-10. Validation: each refusal leaves everything exactly as it was.
select set_config('test.snap0', pg_temp.snap(), true);
select is(pg_temp.del(20), 'err:22023:handover_required', 'an organiser with someone who could take over must choose');
select is(pg_temp.del(20, '{"exchange":"x"}'), 'err:22023:invalid_handovers', 'the choices must be an array');
select is(pg_temp.del(20, pg_temp.hand(pg_temp.x('x3'), pg_temp.mid(pg_temp.x('x3'), 3))), 'err:22023:invalid_handovers', 'a choice for an exchange the caller does not organise is invalid');
select is(pg_temp.del(20, jsonb_build_array(jsonb_build_object('exchange', pg_temp.x('x14'), 'member', pg_temp.mid(pg_temp.x('x14'), 21)),
  jsonb_build_object('exchange', pg_temp.x('x14'), 'member', pg_temp.mid(pg_temp.x('x14'), 21)))::text), 'err:22023:invalid_handovers', 'the same exchange twice is invalid');
select is(pg_temp.del(20, pg_temp.hand(pg_temp.x('x14'), pg_temp.mid(pg_temp.x('x3'), 3))), 'err:22023:not_eligible', 'a target who is not in that exchange is refused by hand_over_organiser');
select is(pg_temp.snap(), current_setting('test.snap0'), 'the refused calls changed nothing');

-- 12. Pia: before the draw, a pending request, lists, mail, a session.
select is(pg_temp.del(1), '1', 'Pia deletes her account');
select is((select count(*) from auth.users where id = pg_temp.u(1))::text || '/' || (select count(*) from public.user_settings where user_id = pg_temp.u(1))::text
  || '/' || (select count(*) from auth.sessions where user_id = pg_temp.u(1))::text, '0/0/0', 'her login, settings and sessions are gone');
select is((select display_name || '/' || (avatar_path is null)::text || '/' || (anonymised_at is not null)::text from public.profiles where id = pg_temp.u(1)),
  'Former member/true/true', 'her profile is anonymised and stays (OR-7)');
select is((select string_agg(state::text, ',') from public.exchange_members where user_id = pg_temp.u(1)), 'left', 'she left the live exchange');
select is((select status::text from public.join_requests where user_id = pg_temp.u(1)), 'declined', 'her pending request is declined (Q8)');
select is((select count(*) from public.wishlists where owner_id = pg_temp.u(1) and deleted_at is null)::text || '/'
  || (select count(*) from public.wishlist_items where name = 'T520 Pia item')::text, '0/1', 'her lists are soft-deleted and the items are kept');
select is((select count(*) from private.email_outbox where recipient_user_id = pg_temp.u(1) and template = 'E24' and cancelled_at is not null)::text, '1',
  'unsent mail to her is cancelled');
select is((select string_agg(o.template, ',' order by o.template) from private.email_outbox o where o.id not in (select id from t520_ids)), 'E26',
  'the only new mail is her E26: no decline mail, no leave mail');

-- 20-23. D1: no outbox row holds her address; E26 holds it only until it sends.
select is((select count(*) from private.email_outbox where lower(recipient_email) = 'u520-1@example.test' and template <> 'E26'), 0::bigint,
  'no outbox row for any other template keeps her address (D1)');
select is((select count(*) from private.email_outbox where payload::text ilike '%u520-1@%'), 0::bigint, 'no payload holds her address');
select is((select (recipient_email = 'u520-1@example.test')::text || '/' || (recipient_user_id is null)::text || '/' || (sender_id = pg_temp.u(1))::text || '/' || payload::text
  from private.email_outbox where template = 'E26' and sender_id = pg_temp.u(1)), 'true/true/true/{}', 'her E26 holds the address until it sends, and carries nothing else');
select is((select count(*) from private.email_outbox where dedupe_key = 'T520-pia-e06-unsent' and cancelled_at is not null and recipient_user_id = pg_temp.u(1))::text || '/'
  || (select count(*) from private.email_outbox where dedupe_key = 'T520-pia-e06-sent' and sent_at is not null and recipient_user_id = pg_temp.u(1))::text, '1/1',
  'her sent and unsent invite mail are re-keyed to her, unsent cancelled');

-- 24-25. D2: her own address is deleted from invite records, other people''s stay.
select is((select count(*) from public.email_invites where lower(invited_address) = 'u520-1@example.test'), 0::bigint, 'invite records with her address are deleted (D2a)');
select is((select count(*) from public.email_invites where invited_address = 'friend-of-bea-520@example.test'), 1::bigint, 'another organiser''s records stay');

-- 26. A stale token after deletion is refused.
select is(pg_temp.del(1), 'err:42501:', 'an anonymised caller is refused');

-- 27-32. Gus: a giver after the draw.
select is(pg_temp.del(2), '1', 'Gus deletes his account');
select is((select count(*) from private.assignments a where a.exchange_id = pg_temp.x('x3') and a.superseded_at is not null)::text || '/'
  || (select count(*) from private.assignments a where a.exchange_id = pg_temp.x('x3') and a.superseded_at is null)::text, '2/2',
  'only the two draw rows involving Gus are superseded; the other two pairs stand');
select is((select count(*) from private.assignments a
             join public.exchange_members g on g.id = a.giver_member_id join public.exchange_members r on r.id = a.receiver_member_id
            where a.exchange_id = pg_temp.x('x3') and a.superseded_at is null
              and ((g.user_id = pg_temp.u(3) and r.user_id = pg_temp.u(4)) or (g.user_id = pg_temp.u(4) and r.user_id = pg_temp.u(19)))), 2::bigint,
  'Hari still gives to Ivy and Ivy to Cal (AC-23)');
select is((select count(*) from private.email_outbox where template = 'E16' and exchange_id = pg_temp.x('x3') and recipient_user_id = pg_temp.u(5)
             and (payload ->> 'subject_user_id')::uuid = pg_temp.u(2))::text, '1', 'Omar gets one repair mail naming only the leaver (AC-22)');
select is((select string_agg(k, ',' order by k) from private.email_outbox o, jsonb_object_keys(o.payload) k where o.template = 'E16' and o.exchange_id = pg_temp.x('x3')),
  'exchange_id,subject_user_id', 'the repair mail carries no pair');
select is((select state::text from public.exchange_members where exchange_id = pg_temp.x('x3') and user_id = pg_temp.u(2)), 'left', 'Gus left the drawn exchange');

-- 33-41. Olu: organises and takes part; Cal''s pending request moves with the exchange.
select is(pg_temp.del(6), 'err:22023:handover_required', 'Olu must choose before anything happens');
select is(pg_temp.del(6, pg_temp.hand(pg_temp.x('x5'), pg_temp.mid(pg_temp.x('x5'), 7))), '1', 'Olu deletes his account, choosing Quin');
select is((select organiser_id = pg_temp.u(7) and cancelled_at is null from public.exchanges where id = pg_temp.x('x5')), true, 'Quin organises X5 and it is not cancelled');
select is((select state::text from public.exchange_members where exchange_id = pg_temp.x('x5') and user_id = pg_temp.u(6)), 'left', 'Olu left X5 after handing over');
select is((select count(*) from private.email_outbox where template = 'E14' and recipient_user_id = pg_temp.u(7) and sender_id = pg_temp.u(6)
             and payload @> '{"organiser_left_unwrap": true}')::text, '1', 'Quin''s E14 is marked as an account-deletion hand-over');
select is((select (payload ? 'next_step')::text from private.email_outbox where template = 'E14' and recipient_user_id = pg_temp.u(7)), 'true', 'and keeps its next_step facts');
select is((select status::text from public.join_requests where exchange_id = pg_temp.x('x5') and user_id = pg_temp.u(19)), 'pending', 'a pending request to X5 moves with the exchange, still pending');
select is((select count(*) from public.activity_events where exchange_id = pg_temp.x('x5') and kind = 'became_organiser' and user_id = pg_temp.u(7))::text, '1', 'Quin sees that he became the organiser');
select is((select state::text from public.exchange_members where exchange_id = pg_temp.x('x5') and user_id = pg_temp.u(8)), 'active', 'Rae is untouched');

-- 42-45. Sol: only organises; the invite records stay with the handed-over exchange (D2c).
select is(pg_temp.del(9, pg_temp.hand(pg_temp.x('x6'), pg_temp.mid(pg_temp.x('x6'), 10))), '1', 'Sol deletes his account, choosing Tia');
select is((select organiser_id = pg_temp.u(10) from public.exchanges where id = pg_temp.x('x6')), true, 'Tia organises X6');
select is((select count(*) from public.email_invites where exchange_id = pg_temp.x('x6') and invited_address = 'friend-520@example.test')::text, '1',
  'the invite records in a handed-over exchange are kept (D2c)');
select is((select count(*) from private.email_outbox where template = 'E14' and recipient_user_id = pg_temp.u(10) and payload @> '{"organiser_left_unwrap": true}')::text, '1',
  'Tia''s E14 is marked too');

-- 46-49. Uma: nobody else, so the exchange is cancelled; nobody is told.
select is(pg_temp.del(11), '1', 'Uma deletes her account with nobody to take over');
select is((select (cancelled_at is not null)::text from public.exchanges where id = pg_temp.x('x7')), 'true', 'X7 is cancelled');
select is((select count(*) from private.email_outbox where template = 'E13' and exchange_id = pg_temp.x('x7')), 0::bigint, 'nobody is told, because nobody else is in it');
select is((select count(*) from public.email_invites where exchange_id = pg_temp.x('x7')), 0::bigint, 'its invite records are deleted (D2b)');

-- 50-55. Vic: two organised exchanges and one membership.
select is(pg_temp.del(12, pg_temp.hand(pg_temp.x('x8'), pg_temp.mid(pg_temp.x('x8'), 13))), '1', 'Vic deletes his account, choosing Wes for X8 and cancelling X9');
select is((select organiser_id = pg_temp.u(13) from public.exchanges where id = pg_temp.x('x8')), true, 'Wes organises X8');
select is((select (cancelled_at is not null)::text from public.exchanges where id = pg_temp.x('x9')), 'true', 'X9 is cancelled');
select is((select count(*) from private.email_outbox where template = 'E13' and exchange_id = pg_temp.x('x9') and recipient_user_id = pg_temp.u(14)
             and sender_id = pg_temp.u(12) and payload @> '{"organiser_left_unwrap": true}')::text, '1', 'Xan, still in X9, gets the cancel mail marked as an account-deletion one');
select is((select state::text from public.exchange_members where exchange_id = pg_temp.x('x10') and user_id = pg_temp.u(12)), 'left', 'Vic left X10');
select is((select count(*) from private.email_outbox where template in ('E13', 'E14') and sender_id = pg_temp.u(12) and not (payload @> '{"organiser_left_unwrap": true}')), 0::bigint,
  'every E13 and E14 from this deletion is marked');

-- 56-57. Yul: the gift day has passed and names were never drawn; the hand-over still works (Q7).
select is(pg_temp.del(15, pg_temp.hand(pg_temp.x('x11'), pg_temp.mid(pg_temp.x('x11'), 16))), '1', 'Yul deletes his account after the gift day, choosing Zed');
select is((select organiser_id = pg_temp.u(16) and cancelled_at is null from public.exchanges where id = pg_temp.x('x11')), true, 'Zed organises X11');

-- 58-63. Ana: only a complete exchange she organised and a cancelled one she was in.
select is(pg_temp.del(17), '1', 'Ana deletes her account');
select is((select (organiser_id = pg_temp.u(17) and completed_at is not null)::text from public.exchanges where id = pg_temp.x('x12')), 'true', 'the complete exchange is untouched');
select is((select state::text from public.exchange_members where exchange_id = pg_temp.x('x13') and user_id = pg_temp.u(17)), 'active', 'her membership in the cancelled exchange is untouched');
select is((select count(*) from public.email_invites where exchange_id = pg_temp.x('x12')), 0::bigint, 'invite records of a complete exchange are deleted (D2b)');
select is((select count(*) from public.profiles where id = pg_temp.u(17) and anonymised_at is not null), 1::bigint, 'her profile is still there');
select is((select count(*) from auth.users where id = pg_temp.u(17)), 0::bigint, 'her login is gone');

-- 64-66. Dee: now a valid choice works after the refusals.
select is(pg_temp.del(20, pg_temp.hand(pg_temp.x('x14'), pg_temp.mid(pg_temp.x('x14'), 21))), '1', 'Dee deletes her account once the choice is valid');
select is((select organiser_id = pg_temp.u(21) from public.exchanges where id = pg_temp.x('x14')), true, 'Eli organises X14');
-- WHY scoped to this file's own users (main session, 2026-12-06): an unscoped count asserts "there are exactly nine E26 rows
-- in the whole database", which is not what the description claims and is true only on a pristine one. It read 27 on a local
-- stack where the signed-in e2e had already deleted accounts of its own (18 committed rows plus this file's 9). Every user
-- here comes from pg_temp.u(n), so the id prefix pins the scope and the assertion now tests what it says.
select is(
  (select count(*) from private.email_outbox o
    where o.template = 'E26' and o.sender_id::text like 'b0000000-0000-4000-8000-0000000520%'),
  9::bigint, 'one E26 for each of the nine people deleted');

-- 67-68. Referential integrity (OR-1, OR-7): nothing that referenced a deleted person was removed or orphaned.
select is((select count(*) from public.profiles where anonymised_at is not null and id::text like 'b0000000-0000-4000-8000-0000000520%'), 9::bigint, 'all nine profile rows remain');
select is((select count(*) from public.exchange_members m left join public.profiles p on p.id = m.user_id where p.id is null), 0::bigint, 'no membership points at a missing profile');

-- 69-70. Nobody else was affected.
select is((select count(*) from auth.users where id::text like 'b0000000-0000-4000-8000-0000000520%'), 12::bigint, 'the other twelve logins remain');
select is((select count(*) from public.profiles where anonymised_at is null and display_name = 'Former member'), 0::bigint, 'no one else was renamed');

-- 71-72. Privileges.
select ok(has_function_privilege('authenticated', to_regprocedure('public.delete_my_account(jsonb)'), 'execute')
  and not has_function_privilege('anon', to_regprocedure('public.delete_my_account(jsonb)'), 'execute')
  and not has_function_privilege('service_role', to_regprocedure('public.delete_my_account(jsonb)'), 'execute'), 'delete_my_account: authenticated only');
select ok(has_function_privilege('authenticated', to_regprocedure('public.get_account_deletion_preview()'), 'execute')
  and not has_function_privilege('anon', to_regprocedure('public.get_account_deletion_preview()'), 'execute'), 'get_account_deletion_preview: authenticated only');

-- 73-74. The draw is still closed: not even the organiser of the exchange reads assignment rows.
select is(pg_temp.val_as(pg_temp.u(5), 'select count(*) from private.assignments'), 'err:42501:', 'the organiser still cannot read assignment rows');
select is(pg_temp.val_as(pg_temp.u(3), 'select count(*) from private.assignments'), 'err:42501:', 'a member still cannot read assignment rows');

-- 75-76. A half-scrubbed account (Ivy is still active in a live exchange) cannot lose her login by any other route: the guard holds.
select throws_ok(format('delete from auth.users where id = %L', pg_temp.u(4)), '23503', null, 'Ivy''s login cannot be deleted while she is active in a live exchange');
select is((select count(*) from auth.users where id = pg_temp.u(4)), 1::bigint, 'Ivy''s login is still there');

select * from finish();
rollback;
