-- 450_writable_guard — slice 15 (GCO-013 cancel, GCO-015 complete: "nothing can be edited, cancelled, left or fixed" once an
-- exchange is cancelled or complete; plan in docs/tasks/slice-15.md round 2, findings F1-F4, the writable-guard audit table).
-- Covers: every RPC that writes to, or hands out a secret of, an exchange refuses a CANCELLED and a COMPLETE exchange.
--   NEW refusals this slice adds (they had no cancelled/complete check at all):
--     fix_pairs, redraw_names, give_them_someone, reopen_joining   22023, hint cancelled / complete (F1)
--     get_repair_status                                            zero rows (F1; a read, nothing to repair)
--     mark_assignment_revealed                                     22023, hint cancelled / complete (F2); an outsider still
--                                                                  gets P0002, never learning the exchange exists
--     get_exchange_invite_token                                    22023, hint cancelled / complete (F3, open item 57); a
--                                                                  non-organiser still gets P0002
--   REFUSALS THAT ALREADY EXISTED (F4): pinned here so a later change cannot loosen them, not re-implemented. Each is checked
--   for the code it really returns (the codes differ by function and were read off the first run, not guessed).
--   EXEMPT, by design: undo_nudge, dismiss_join_request, mark_all_activity_read, the wishlist RPCs (they are not exchange writes
--   or only cancel something); decline_join_request (harmless: cancel settles every pending request first, tested in 470).
-- Self-contained: creates its own users inside the transaction (needs the migrations through slice 15 applied, not seed.sql).
-- Everything rolls back. Names are prefixed "T450".
-- Written BEFORE the exchange_writable_guard migration: until it is applied the F1-F3 rows fail (red) and the rest pass.
-- Pass: "ok 1".."ok N", "1..N", no "not ok".
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(55);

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

-- u(n): 1 Ada, 2 Bola, 3 Chi (take part), 5 Eze (outsider), 6 Pat (organiser, only organising), 7 Fola (a pending request).
create function pg_temp.u(n int) returns uuid
language sql immutable as $$
  select ('b0000000-0000-4000-8000-' || lpad('45' || lpad(n::text, 2, '0'), 12, '0'))::uuid
$$;

create function pg_temp.mkx(p_name text, p_org uuid) returns uuid
language plpgsql as $$
declare
  v uuid;
begin
  insert into public.exchanges (organiser_id, name, budget_min_kobo, budget_max_kobo, join_by_at, draw_mode, gift_day, organiser_tz, tint)
  values (p_org, p_name, 1000000, 2000000, now() - interval '20 days', 'organiser_chooses', current_date + 30, 'Africa/Lagos', 'clay')
  returning id into v;
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at)
  values (v, p_org, false, now() - interval '300 days');
  return v;
end $$;

create function pg_temp.mid(ex uuid, n int) returns uuid
language sql as $$
  select m.id from public.exchange_members m where m.exchange_id = ex and m.user_id = pg_temp.u(n) and m.state = 'active'
$$;

do $fx$ begin
  perform pg_temp.mk_user(pg_temp.u(i), 'u450-' || i || '@example.test',
    jsonb_build_object('first_name', (array['Ada', 'Bola', 'Chi', 'Dayo', 'Eze', 'Pat', 'Fola'])[i]))
  from generate_series(1, 7) i;
end $fx$;

-- Two exchanges, each drawn as a ring (Ada -> Bola -> Chi -> Ada, so every giver has a current row), each with a pending request from
-- Fola. K1 is then cancelled, K2 completed, by direct writes (the migration under test is not what makes them so).
do $fx$
declare
  k uuid;
begin
  perform set_config('request.jwt.claims', '', true);
  foreach k in array array[pg_temp.mkx('T450 K1 Cancelled', pg_temp.u(6)), pg_temp.mkx('T450 K2 Complete', pg_temp.u(6))] loop
    insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at)
      select k, pg_temp.u(n), true, now() - (n || ' days')::interval from generate_series(1, 3) n;
    insert into private.assignments (exchange_id, giver_member_id, receiver_member_id, draw_round, kind) values
      (k, pg_temp.mid(k, 1), pg_temp.mid(k, 2), 1, 'full'),
      (k, pg_temp.mid(k, 2), pg_temp.mid(k, 3), 1, 'full'),
      (k, pg_temp.mid(k, 3), pg_temp.mid(k, 1), 1, 'full');
    update public.exchanges set draw_round = 1 where id = k;
    insert into public.join_requests (exchange_id, user_id) values (k, pg_temp.u(7));
  end loop;
  perform set_config('test.k1', (select id::text from public.exchanges where name = 'T450 K1 Cancelled'), true);
  perform set_config('test.k2', (select id::text from public.exchanges where name = 'T450 K2 Complete'), true);
  update public.exchanges set cancelled_at = now() where id = current_setting('test.k1')::uuid;
  update public.exchanges set completed_at = now() where id = current_setting('test.k2')::uuid;
  perform set_config('test.tok1', (select invite_token from public.exchanges where id = current_setting('test.k1')::uuid), true);
  perform set_config('test.tok2', (select invite_token from public.exchanges where id = current_setting('test.k2')::uuid), true);
  perform set_config('test.req1', (select id::text from public.join_requests where exchange_id = current_setting('test.k1')::uuid), true);
  perform set_config('test.req2', (select id::text from public.join_requests where exchange_id = current_setting('test.k2')::uuid), true);
  -- Ada owns a list she could try to attach, and Bola's item ref, so set_gift_mark has a real target to refuse.
  insert into public.wishlists (owner_id, name) values (pg_temp.u(1), 'T450 Ada list'), (pg_temp.u(2), 'T450 Bola list'), (pg_temp.u(3), 'T450 Chi list');
  insert into public.wishlist_items (wishlist_id, name, priority)
    values ((select id from public.wishlists where name = 'T450 Chi list'), 'T450 Item', 'most_wanted');
  perform set_config('test.wl', (select id::text from public.wishlists where name = 'T450 Ada list'), true);
  -- Bola has a list attached (so detach_wishlist WOULD work on a live exchange) and gives to Chi, whose list has one item (so
  -- set_gift_mark has a real item to mark and WOULD work on a live exchange).
  update public.exchange_members set attached_wishlist_id = (select id from public.wishlists where name = 'T450 Bola list')
    where user_id = pg_temp.u(2) and exchange_id in (current_setting('test.k1')::uuid, current_setting('test.k2')::uuid);
  update public.exchange_members set attached_wishlist_id = (select id from public.wishlists where name = 'T450 Chi list')
    where user_id = pg_temp.u(3) and exchange_id in (current_setting('test.k1')::uuid, current_setting('test.k2')::uuid);
end $fx$;

-- K3 (cancelled) and K4 (complete): a 4-person ring Ada -> Bola -> Chi -> Dayo -> Ada in which Bola has left and her two rows are
-- superseded, so Ada has no person and Chi has no giver. On a LIVE exchange that is a repair a blind re-match can fix; the guard must
-- make these exchanges answer "nothing to repair" and refuse fix_pairs instead.
do $fx$
declare
  k uuid;
begin
  perform set_config('request.jwt.claims', '', true);
  foreach k in array array[pg_temp.mkx('T450 K3 CancelledRepair', pg_temp.u(6)), pg_temp.mkx('T450 K4 CompleteRepair', pg_temp.u(6))] loop
    insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at)
      select k, pg_temp.u(n), true, now() - (n || ' days')::interval from generate_series(1, 4) n;
    insert into private.assignments (exchange_id, giver_member_id, receiver_member_id, draw_round, kind) values
      (k, pg_temp.mid(k, 1), pg_temp.mid(k, 2), 1, 'full'),
      (k, pg_temp.mid(k, 2), pg_temp.mid(k, 3), 1, 'full'),
      (k, pg_temp.mid(k, 3), pg_temp.mid(k, 4), 1, 'full'),
      (k, pg_temp.mid(k, 4), pg_temp.mid(k, 1), 1, 'full');
    update public.exchanges set draw_round = 1 where id = k;
    update private.assignments set superseded_at = now()
      where exchange_id = k and (giver_member_id = pg_temp.mid(k, 2) or receiver_member_id = pg_temp.mid(k, 2));
    update public.exchange_members set state = 'left', left_at = now() where id = pg_temp.mid(k, 2);
  end loop;
  perform set_config('test.k3', (select id::text from public.exchanges where name = 'T450 K3 CancelledRepair'), true);
  perform set_config('test.k4', (select id::text from public.exchanges where name = 'T450 K4 CompleteRepair'), true);
  -- Sanity: on a live exchange the same shape IS a re-match (the migration under test is what changes the answer).
  update public.exchanges set cancelled_at = now() where id = current_setting('test.k3')::uuid;
  update public.exchanges set completed_at = now() where id = current_setting('test.k4')::uuid;
end $fx$;

-- Each case: label, who, a statement template (%1$s is the exchange, %2$s its invite token, %3$s its pending request) and the
-- answer wanted for the cancelled one and for the complete one. 'c'/'k' stand for hint cancelled / complete where the code is
-- 22023; anything else is the literal answer.
create function pg_temp.case_sql(p_tpl text, k text, tok text, req text) returns text
language sql as $$
  select format(p_tpl, k, tok, req, current_setting('test.wl'), pg_temp.mid(k::uuid, 2), (
    select md5(a.ref_salt || i.id::text)
      from private.assignments a
      join public.exchange_members g on g.id = a.giver_member_id and g.user_id = pg_temp.u(2)
      cross join public.wishlist_items i
     where a.exchange_id = k::uuid and a.superseded_at is null and i.name = 'T450 Item'))
$$;

-- ===== NEW refusals (rows 1-14): the migration under test adds these =====
-- 1-2. fix_pairs, 3-4. redraw_names, 5-6. give_them_someone, 7-8. reopen_joining: by the organiser, 22023 + hint.
select is(pg_temp.val_as(pg_temp.u(6), format('(select count(*) from public.fix_pairs(%L))', current_setting('test.k1'))),
  'err:22023:cancelled', 'fix_pairs refuses a cancelled exchange (22023, cancelled)');
select is(pg_temp.val_as(pg_temp.u(6), format('(select count(*) from public.fix_pairs(%L))', current_setting('test.k2'))),
  'err:22023:complete', 'fix_pairs refuses a complete exchange (22023, complete)');
select is(pg_temp.val_as(pg_temp.u(6), format('(select count(*) from public.redraw_names(%L))', current_setting('test.k1'))),
  'err:22023:cancelled', 'redraw_names refuses a cancelled exchange (22023, cancelled)');
select is(pg_temp.val_as(pg_temp.u(6), format('(select count(*) from public.redraw_names(%L))', current_setting('test.k2'))),
  'err:22023:complete', 'redraw_names refuses a complete exchange (22023, complete)');
select is(pg_temp.val_as(pg_temp.u(6), format('(select count(*) from public.give_them_someone(%L, false))', current_setting('test.k1'))),
  'err:22023:cancelled', 'give_them_someone refuses a cancelled exchange (22023, cancelled)');
select is(pg_temp.val_as(pg_temp.u(6), format('(select count(*) from public.give_them_someone(%L, false))', current_setting('test.k2'))),
  'err:22023:complete', 'give_them_someone refuses a complete exchange (22023, complete)');
select is(pg_temp.val_as(pg_temp.u(6), format('(select count(*) from public.reopen_joining(%L, now() + interval ''1 day''))', current_setting('test.k1'))),
  'err:22023:cancelled', 'reopen_joining refuses a cancelled exchange (22023, cancelled)');
select is(pg_temp.val_as(pg_temp.u(6), format('(select count(*) from public.reopen_joining(%L, now() + interval ''1 day''))', current_setting('test.k2'))),
  'err:22023:complete', 'reopen_joining refuses a complete exchange (22023, complete)');

-- 9-10. A non-organiser still gets P0002 from those four, so the guard never tells a member or an outsider that the exchange exists
-- in a state they should not know (the organiser check comes first).
select is(
  pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.fix_pairs(%L))', current_setting('test.k1')))
  || '/' || pg_temp.val_as(pg_temp.u(5), format('(select count(*) from public.redraw_names(%L))', current_setting('test.k2')))
  || '/' || pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.give_them_someone(%L, false))', current_setting('test.k1')))
  || '/' || pg_temp.val_as(pg_temp.u(5), format('(select count(*) from public.reopen_joining(%L, now() + interval ''1 day''))', current_setting('test.k2'))),
  'err:P0002:/err:P0002:/err:P0002:/err:P0002:',
  'a member or an outsider gets P0002 (not the guard) from fix_pairs, redraw_names, give_them_someone and reopen_joining');

-- 11-12. get_repair_status: zero rows for a cancelled and a complete exchange, even though assignments exist and the organiser asks.
select is(pg_temp.val_as(pg_temp.u(6), format('(select count(*) from public.get_repair_status(%L))', current_setting('test.k1'))),
  '0', 'get_repair_status returns no rows for a cancelled exchange');
select is(pg_temp.val_as(pg_temp.u(6), format('(select count(*) from public.get_repair_status(%L))', current_setting('test.k2'))),
  '0', 'get_repair_status returns no rows for a complete exchange');

-- mark_assignment_revealed: a giver with a current row gets the guard; an outsider still gets P0002.
select is(pg_temp.val_as(pg_temp.u(2), format('public.mark_assignment_revealed(%L)', current_setting('test.k1'))),
  'err:22023:cancelled', 'mark_assignment_revealed refuses a cancelled exchange for a giver (22023, cancelled)');
select is(pg_temp.val_as(pg_temp.u(2), format('public.mark_assignment_revealed(%L)', current_setting('test.k2'))),
  'err:22023:complete', 'mark_assignment_revealed refuses a complete exchange for a giver (22023, complete)');
select is(pg_temp.val_as(pg_temp.u(5), format('public.mark_assignment_revealed(%L)', current_setting('test.k1'))),
  'err:P0002:', 'an outsider still gets P0002 from mark_assignment_revealed on a cancelled exchange');
select is((select revealed_at is null from private.assignments a join public.exchange_members g on g.id = a.giver_member_id
            where a.exchange_id = current_setting('test.k1')::uuid and g.user_id = pg_temp.u(2) and a.superseded_at is null),
  true, 'the refused reveal wrote nothing');

-- get_exchange_invite_token: the organiser is refused (the link of a cancelled or complete exchange is not handed out);
-- a member who is not the organiser and an outsider still get P0002.
select is(pg_temp.val_as(pg_temp.u(6), format('public.get_exchange_invite_token(%L)', current_setting('test.k1'))),
  'err:22023:cancelled', 'get_exchange_invite_token refuses a cancelled exchange (22023, cancelled)');
select is(pg_temp.val_as(pg_temp.u(6), format('public.get_exchange_invite_token(%L)', current_setting('test.k2'))),
  'err:22023:complete', 'get_exchange_invite_token refuses a complete exchange (22023, complete)');
select is(pg_temp.val_as(pg_temp.u(1), format('public.get_exchange_invite_token(%L)', current_setting('test.k1'))),
  'err:P0002:', 'a member who is not the organiser gets P0002 from get_exchange_invite_token');
select is(pg_temp.val_as(pg_temp.u(5), format('public.get_exchange_invite_token(%L)', current_setting('test.k2'))),
  'err:P0002:', 'an outsider gets P0002 from get_exchange_invite_token');

-- ===== REFUSALS THAT ALREADY EXISTED (F4): pinned, with the code each really returns =====
-- Organiser calls. Template args: %1 exchange, %2 token, %3 pending request, %4 Ada's list, %5 Bola's member id, %6 the gift-mark ref of Chi's item (as Bola, who gives to Chi, would know it).
create temp table t450_cases (n serial, label text, who int, tpl text, want_k1 text, want_k2 text) on commit drop;
grant all on t450_cases to public;
grant all on sequence t450_cases_n_seq to public;
insert into t450_cases (label, who, tpl, want_k1, want_k2) values
  ('update_exchange', 6, $t$public.update_exchange(%1$L, 'T450 K', null, 1000000, 2000000, current_date + 1, 'organiser_chooses', null, current_date + 40, 'Africa/Lagos', false)$t$, 'err:22023:closed', 'err:22023:closed'),
  ('save_exclusions', 6, $t$public.save_exclusions(%1$L, '{}'::uuid[], '{}'::uuid[])$t$, 'err:22023:cancelled', 'err:22023:closed'),
  ('draw_names', 6, $t$(select count(*) from public.draw_names(%1$L))$t$, 'err:22023:cancelled', 'err:22023:closed'),
  -- WHY 42501: Invite by email is switched off (20261117213330, owner decision 2026-11-17); execute is revoked from signed-in
  -- callers, so the function cannot be reached at all. Pinned so a re-enable must add its own cancelled/complete check.
  ('send_email_invite', 6, $t$public.send_email_invite(%1$L, 'someone@example.test')$t$, 'err:42501:', 'err:42501:'),
  ('send_nudge', 6, $t$(select count(*) from public.send_nudge(%1$L, array[%5$L]::uuid[]))$t$, 'err:22023:cancelled', 'err:22023:closed'),
  ('reset_invite_token', 6, $t$public.reset_invite_token(%1$L)$t$, 'err:22023:cancelled', 'err:22023:complete'),
  ('remove_member', 6, $t$public.remove_member(%5$L)$t$, 'err:22023:cancelled', 'err:22023:closed'),
  ('approve_join_request', 6, $t$public.approve_join_request(%3$L)$t$, 'err:22023:cancelled', 'err:22023:closed'),
  ('leave_exchange', 1, $t$(select count(*) from public.leave_exchange(%1$L))$t$, 'err:22023:cancelled', 'err:22023:complete'),
  ('set_gift_mark', 2, $t$public.set_gift_mark(%1$L, %6$L, true)$t$, 'err:P0002:', 'err:P0002:'),
  ('open_recipient_list', 2, $t$(select count(*) from public.open_recipient_list(%1$L))$t$, '0', '0'),
  ('attach_wishlist', 1, $t$public.attach_wishlist(%1$L, %4$L)$t$, 'err:P0002:', 'err:P0002:'),
  ('use_exchange_ideas', 1, $t$public.use_exchange_ideas(%1$L)$t$, 'err:P0002:', 'err:P0002:'),
  ('detach_wishlist', 2, $t$public.detach_wishlist(%1$L)$t$, 'err:P0002:', 'err:P0002:'),
  ('request_to_join', 5, $t$public.request_to_join(%2$L)$t$, 'err:22023:cancelled', 'err:22023:closed'),
  ('join_exchange', 5, $t$public.join_exchange(%2$L)$t$, 'err:22023:cancelled', 'err:22023:closed');

-- One assertion per row and state (32). A row that returns "ok" (the call went through) fails against its wanted refusal.
select is(pg_temp.val_as(pg_temp.u(c.who), pg_temp.case_sql(c.tpl, current_setting('test.k1'), current_setting('test.tok1'), current_setting('test.req1'))),
  c.want_k1, c.label || ' refuses a cancelled exchange')
  from t450_cases c order by c.n;
select is(pg_temp.val_as(pg_temp.u(c.who), pg_temp.case_sql(c.tpl, current_setting('test.k2'), current_setting('test.tok2'), current_setting('test.req2'))),
  c.want_k2, c.label || ' refuses a complete exchange')
  from t450_cases c order by c.n;

-- ===== The orphaned-giver exchanges (K3 cancelled, K4 complete) =====
-- repair_kind is what the join gate and the repair block read; get_repair_status is what the organiser's page reads.
select is(private.repair_kind(current_setting('test.k3')::uuid) || '/'
  || pg_temp.val_as(pg_temp.u(6), format('(select count(*) from public.get_repair_status(%L))', current_setting('test.k3'))),
  'none/0', 'a cancelled exchange with an orphaned giver needs no repair (repair_kind none, no repair status)');
select is(private.repair_kind(current_setting('test.k4')::uuid) || '/'
  || pg_temp.val_as(pg_temp.u(6), format('(select count(*) from public.get_repair_status(%L))', current_setting('test.k4'))),
  'none/0', 'a complete exchange with an orphaned giver needs no repair (repair_kind none, no repair status)');
-- fix_pairs would write a rematch row and queue E22 on a live exchange of this shape; here it must refuse and write nothing.
select is(pg_temp.val_as(pg_temp.u(6), format('(select count(*) from public.fix_pairs(%L))', current_setting('test.k3')))
  || '/' || pg_temp.val_as(pg_temp.u(6), format('(select count(*) from public.fix_pairs(%L))', current_setting('test.k4'))),
  'err:22023:cancelled/err:22023:complete', 'fix_pairs refuses the cancelled and the complete exchange that have an orphaned giver');
select is((select count(*) from private.assignments where exchange_id in (current_setting('test.k3')::uuid, current_setting('test.k4')::uuid) and kind = 'rematch')
  + (select count(*) from private.email_outbox where exchange_id in (current_setting('test.k3')::uuid, current_setting('test.k4')::uuid))
  + (select count(*) from public.activity_events where exchange_id in (current_setting('test.k3')::uuid, current_setting('test.k4')::uuid)),
  0::bigint, 'the refused repairs wrote no rematch row, no email and no Activity event');

select * from finish();
rollback;
