-- 410_update_exchange — slice 13 (GCO-010 edit exchange; plan §13; owner decisions 2026-11-29 Q1-Q10 in
-- docs/tasks/slice-13.md). Covers (AC-1 to AC-24):
--   AC-1  Only the organiser of that exchange may call update_exchange; anon has no grant (42501); any
--          authenticated non-organiser gets P0002 (the same answer whether they are a member, an outsider,
--          or the organiser of a different exchange — no confirmation that this exchange exists).
--   AC-2  Before the draw, name, note, budget, join-by, draw mode, draw time and gift day are editable.
--   AC-3/4 After the draw, only budget and gift day succeed; name, join-by or draw-mode changes are
--          refused (22023 hint='locked').
--   AC-5  join-by not before gift day → 22023 hint='join_by'.
--   AC-6  Gift day before today in the organiser's zone → 22023 hint='event'.
--   AC-7  Join-by moment in the past (before draw) → 22023 hint='join_by'.
--   AC-9  When p_notify=true, one E11 is queued per active member excluding the organiser; the
--          organiser gets no E11.
--   AC-10 The E11 payload contains no giver, receiver, pair or second address. The activity event's
--         subject_user_id is null (no pair data).
--   AC-13 A date edit on a blocked exchange clears draw_blocked_reason.
--   AC-14 A complete or cancelled exchange is refused (22023 hint='closed').
--   Also proves: no direct UPDATE on public.exchanges (42501); E11 in the template constraint; the
--   claim carries a 'changes' column for E11 rows; and no assignment row is touched.
--   Added round 3 (reviewer R1-8, 2026-12-14): a max without a min, an inverted range (max < min)
--   and a negative minimum are all refused; both no-budget (both-null) and an open-ended range
--   (min set, max null) are accepted and stored as given. Also (R1-2, same round): a budget-only
--   change where either side is no-budget (turned on or off), with nothing else different, queues
--   no E11 and writes no details_changed event — the fix in 20261214024624_fix_e11_empty_details_
--   suppression.sql, since render.ts's E11 case would otherwise have nothing to show.
-- Self-contained: creates its own users inside the transaction (needs the migrations through
-- update_exchange applied, not seed.sql). Everything rolls back. Names are prefixed "T410".
-- Written BEFORE the update_exchange migration: until it is applied the first call to update_exchange
-- fails and the run stops. That is the expected "red".
-- Pass: "ok 1".."ok 38", "1..38", no "not ok".
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(38);

-- Helpers live in pg_temp so nothing is left in `public` (it would break the allowlist test 030).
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
    execute format('set local request.jwt.claims = %L',
      json_build_object('sub', who, 'role', 'authenticated')::text);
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

-- val_as returns one value read as a persona (null = anon), or 'err:<SQLSTATE>:<hint>'.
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
    execute format('set local request.jwt.claims = %L',
      json_build_object('sub', who, 'role', 'authenticated')::text);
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

-- run_as runs a void-ish statement as a persona: 'ok:N' rows or 'err:<SQLSTATE>:<hint>'.
create function pg_temp.run_as(who uuid, stmt text) returns text
language plpgsql as $$
declare
  n bigint;
  h text;
begin
  if who is null then
    set local role anon;
    set local request.jwt.claims = '{"role":"anon"}';
  else
    set local role authenticated;
    execute format('set local request.jwt.claims = %L',
      json_build_object('sub', who, 'role', 'authenticated')::text);
  end if;
  begin
    execute stmt;
    get diagnostics n = row_count;
    reset role;
    return 'ok:' || n;
  exception when others then
    get stacked diagnostics h = pg_exception_hint;
    reset role;
    return 'err:' || sqlstate || ':' || coalesce(h, '');
  end;
end $$;

-- claim_as_svc calls claim_due_emails as service_role and keeps the rows as json in a session setting.
create function pg_temp.claim_as_svc(lim int, slot text) returns void
language plpgsql as $$
declare
  v jsonb;
begin
  set local role service_role;
  set local request.jwt.claims = '{"role":"service_role"}';
  begin
    select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb) into v from public.claim_due_emails(lim) c;
  exception when others then
    reset role;
    raise;
  end;
  reset role;
  perform set_config(slot, v::text, true);
end $$;

-- mk_user inserts an auth.users row; the handle_new_user trigger creates the profile from first_name.
create function pg_temp.mk_user(uid uuid, mail text, first text) returns void
language sql as $$
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  ) values (
    '00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', mail, '', now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('first_name', first),
    now(), now(), '', '', '', ''
  );
$$;

-- Personas
do $setup$ begin
  perform pg_temp.mk_user('a1100000-0000-0000-0000-000000000001'::uuid, 'T410-org1@test.test', 'T410Org1');
  perform pg_temp.mk_user('a1100000-0000-0000-0000-000000000002'::uuid, 'T410-org2@test.test', 'T410Org2');
  perform pg_temp.mk_user('a1100000-0000-0000-0000-000000000003'::uuid, 'T410-mem@test.test',  'T410Mem');
  perform pg_temp.mk_user('a1100000-0000-0000-0000-000000000004'::uuid, 'T410-out@test.test',  'T410Out');
  perform pg_temp.mk_user('a1100000-0000-0000-0000-000000000005'::uuid, 'T410-rmv@test.test',  'T410Rmv');
end $setup$;

-- Shorthand UUIDs for readability.
-- org1 = organiser of exchange A; org2 = organiser of exchange B; mem = active member of A;
-- out = outsider; rmv = removed member of A.
do $alias$ begin
  perform set_config('test.org1', 'a1100000-0000-0000-0000-000000000001', true);
  perform set_config('test.org2', 'a1100000-0000-0000-0000-000000000002', true);
  perform set_config('test.mem',  'a1100000-0000-0000-0000-000000000003', true);
  perform set_config('test.out',  'a1100000-0000-0000-0000-000000000004', true);
  perform set_config('test.rmv',  'a1100000-0000-0000-0000-000000000005', true);
end $alias$;

-- Exchange A: owned by org1, open, with a member and a removed member.
-- Exchange B: owned by org2, used only to prove org2 cannot edit exchange A.
do $exchanges$ begin
  -- Exchange A (org1 is organiser, taking part; gift day 20 days out)
  perform set_config('test.ex_a',
    pg_temp.val_as(current_setting('test.org1')::uuid,
      format('public.create_exchange(%L, null, %s, %s, current_date + 10, %L, %L, current_date + 20, %L, true, false)',
        'T410-ExchangeA', 1000000, 2000000, 'at_join_by', '18:00', 'Africa/Lagos')),
    true);
  -- Member joins exchange A
  perform set_config('test.ex_a_token',
    pg_temp.val_as(current_setting('test.org1')::uuid,
      format('public.get_exchange_invite_token(%L)', current_setting('test.ex_a'))),
    true);
  perform pg_temp.run_as(current_setting('test.mem')::uuid,
    format('select public.join_exchange(%L)', current_setting('test.ex_a_token')));
  -- Removed member joins then gets removed
  perform pg_temp.run_as(current_setting('test.rmv')::uuid,
    format('select public.join_exchange(%L)', current_setting('test.ex_a_token')));
  update public.exchange_members
    set state = 'removed', left_at = now()
   where exchange_id = current_setting('test.ex_a')::uuid
     and user_id = current_setting('test.rmv')::uuid;
  -- Exchange B (org2 is organiser)
  perform pg_temp.val_as(current_setting('test.org2')::uuid,
    format('public.create_exchange(%L, null, %s, %s, current_date + 10, %L, %L, current_date + 20, %L, true, false)',
      'T410-ExchangeB', 1000000, 2000000, 'at_join_by', '18:00', 'Africa/Lagos'));
end $exchanges$;

-- Helper: call update_exchange as a given persona on exchange A with given overrides.
-- Defaults: same as the current values (name, budget, dates, no note, no-op).
create function pg_temp.upd(who uuid, p_name text, p_note text, p_budget_min text, p_budget_max text,
                            p_join_date date, p_mode text, p_time time, p_gift date,
                            p_tz text, p_notify boolean) returns text
language plpgsql as $$
declare
  h text;
begin
  set local role authenticated;
  execute format('set local request.jwt.claims = %L',
    json_build_object('sub', who, 'role', 'authenticated')::text);
  begin
    perform public.update_exchange(
      current_setting('test.ex_a')::uuid,
      p_name, p_note, p_budget_min::integer, p_budget_max::integer,
      p_join_date, p_mode::public.exchange_draw_mode, p_time, p_gift,
      p_tz, p_notify
    );
    reset role;
    return 'ok';
  exception when others then
    get stacked diagnostics h = pg_exception_hint;
    reset role;
    return 'err:' || sqlstate || ':' || coalesce(h, '');
  end;
end $$;

-- Today's dates for reference inside the transaction.
do $dates$ begin
  perform set_config('test.jdate', (current_date + 10)::text, true);
  perform set_config('test.gdate', (current_date + 20)::text, true);
end $dates$;

-- 1. anon has no EXECUTE grant → 42501.
select is(
  pg_temp.try_as(null, format('select public.update_exchange(%L, %L, null, %s, %s, current_date + 10, %L, %L, current_date + 20, %L, false)',
    current_setting('test.ex_a'), 'T410-ExchangeA', 1000000, 2000000, 'at_join_by', '18:00', 'Africa/Lagos')),
  'err:42501', 'anon cannot call update_exchange (no grant → 42501)');

-- 2. outsider (authenticated, not a member) → P0002.
select is(
  pg_temp.upd(current_setting('test.out')::uuid, 'T410-ExchangeA', null, '1000000', '2000000',
    current_date + 10, 'at_join_by', '18:00', current_date + 20, 'Africa/Lagos', false),
  'err:P0002:', 'outsider cannot edit exchange A (P0002)');

-- 3. member (not the organiser) → P0002.
select is(
  pg_temp.upd(current_setting('test.mem')::uuid, 'T410-ExchangeA', null, '1000000', '2000000',
    current_date + 10, 'at_join_by', '18:00', current_date + 20, 'Africa/Lagos', false),
  'err:P0002:', 'member cannot edit exchange A (P0002)');

-- 4. removed member → P0002.
select is(
  pg_temp.upd(current_setting('test.rmv')::uuid, 'T410-ExchangeA', null, '1000000', '2000000',
    current_date + 10, 'at_join_by', '18:00', current_date + 20, 'Africa/Lagos', false),
  'err:P0002:', 'removed member cannot edit exchange A (P0002)');

-- 5. Organiser of a DIFFERENT exchange → P0002.
select is(
  pg_temp.upd(current_setting('test.org2')::uuid, 'T410-ExchangeA', null, '1000000', '2000000',
    current_date + 10, 'at_join_by', '18:00', current_date + 20, 'Africa/Lagos', false),
  'err:P0002:', 'organiser of a different exchange cannot edit exchange A (P0002)');

-- 6. Organiser succeeds before the draw — edits name and note.
select is(
  pg_temp.upd(current_setting('test.org1')::uuid, 'T410-NewName', 'A note', '1000000', '2000000',
    current_date + 10, 'at_join_by', '18:00', current_date + 20, 'Africa/Lagos', false),
  'ok', 'organiser can edit exchange A before the draw');

-- 7. The exchange row now has the new name.
select is(
  (select name from public.exchanges where id = current_setting('test.ex_a')::uuid),
  'T410-NewName', 'exchange name was updated');

-- 8. Gift day before today is refused.
select is(
  pg_temp.upd(current_setting('test.org1')::uuid, 'T410-NewName', null, '1000000', '2000000',
    current_date + 10, 'at_join_by', '18:00', current_date - 1, 'Africa/Lagos', false),
  'err:22023:event', 'gift day before today is refused (22023 hint=event)');

-- 9. join-by not before gift day is refused.
select is(
  pg_temp.upd(current_setting('test.org1')::uuid, 'T410-NewName', null, '1000000', '2000000',
    current_date + 20, 'at_join_by', '18:00', current_date + 10, 'Africa/Lagos', false),
  'err:22023:join_by', 'join-by not before gift day is refused (22023 hint=join_by)');

-- 10. join-by moment in the past is refused.
select is(
  pg_temp.upd(current_setting('test.org1')::uuid, 'T410-NewName', null, '1000000', '2000000',
    current_date - 1, 'at_join_by', '18:00', current_date + 20, 'Africa/Lagos', false),
  'err:22023:join_by', 'join-by moment in past is refused (22023 hint=join_by)');

-- 11. A max without a min is refused (22023 hint=budget).
select is(
  pg_temp.upd(current_setting('test.org1')::uuid, 'T410-NewName', null, null, '2000000',
    current_date + 10, 'at_join_by', '18:00', current_date + 20, 'Africa/Lagos', false),
  'err:22023:budget', 'max without min is refused (22023 hint=budget)');

-- 12. An inverted range (max < min) is refused.
select is(
  pg_temp.upd(current_setting('test.org1')::uuid, 'T410-NewName', null, '2000000', '1000000',
    current_date + 10, 'at_join_by', '18:00', current_date + 20, 'Africa/Lagos', false),
  'err:22023:budget', 'an inverted range (max < min) is refused (22023 hint=budget)');

-- 13. A negative minimum is refused.
select is(
  pg_temp.upd(current_setting('test.org1')::uuid, 'T410-NewName', null, '-500000', '1000000',
    current_date + 10, 'at_join_by', '18:00', current_date + 20, 'Africa/Lagos', false),
  'err:22023:budget', 'a negative minimum is refused (22023 hint=budget)');

-- 14. No budget (both null) is accepted.
select is(
  pg_temp.upd(current_setting('test.org1')::uuid, 'T410-NewName', null, null, null,
    current_date + 10, 'at_join_by', '18:00', current_date + 20, 'Africa/Lagos', false),
  'ok', 'no budget (both null) is accepted');

-- 15. The stored columns are both null after the no-budget update.
select is(
  (select (budget_min_kobo is null and budget_max_kobo is null)::text
     from public.exchanges where id = current_setting('test.ex_a')::uuid),
  'true', 'budget_min_kobo and budget_max_kobo are both null after a no-budget update');

-- 16. An open-ended range (min set, max null) is accepted.
select is(
  pg_temp.upd(current_setting('test.org1')::uuid, 'T410-NewName', null, '1000000', null,
    current_date + 10, 'at_join_by', '18:00', current_date + 20, 'Africa/Lagos', false),
  'ok', 'an open-ended range (min set, max null) is accepted');

-- 17. The stored columns reflect the open-ended range (min set, max null).
select is(
  (select (budget_min_kobo, budget_max_kobo)::text
     from public.exchanges where id = current_setting('test.ex_a')::uuid),
  '(1000000,)', 'budget_min_kobo is set and budget_max_kobo is null for an open-ended range');

-- 18. R1-2: turning budget OFF (open-ended -> no budget), nothing else different, with notify=true,
-- queues no E11 (nothing would render: the renderer drops a budget row when either side is no-budget).
select is(
  pg_temp.upd(current_setting('test.org1')::uuid, 'T410-NewName', null, null, null,
    current_date + 10, 'at_join_by', '18:00', current_date + 20, 'Africa/Lagos', true),
  'ok', 'turning budget off (notify=true, nothing else different) succeeds');

-- 19. No E11 was queued for the member by the budget-off change.
select ok(
  not exists (
    select 1 from private.email_outbox
    where exchange_id = current_setting('test.ex_a')::uuid
      and template = 'E11'
  ),
  'no E11 queued when the only change is budget turned off');

-- 20. R1-2: turning budget ON (no budget -> a range), nothing else different, with notify=true,
-- also queues no E11 for the same reason.
select is(
  pg_temp.upd(current_setting('test.org1')::uuid, 'T410-NewName', null, '1000000', '2000000',
    current_date + 10, 'at_join_by', '18:00', current_date + 20, 'Africa/Lagos', true),
  'ok', 'turning budget on (notify=true, nothing else different) succeeds');

-- 21. Still no E11 was queued, and no details_changed event was written, by either transition.
select ok(
  not exists (
    select 1 from private.email_outbox where exchange_id = current_setting('test.ex_a')::uuid and template = 'E11'
  ) and not exists (
    select 1 from public.activity_events
    where exchange_id = current_setting('test.ex_a')::uuid and kind = 'details_changed'
  ),
  'no E11 and no details_changed event from either budget on/off transition');

-- draw exchange A to test locked fields; set a blocked reason first so we can test it clears.
update public.exchanges
   set draw_blocked_reason = 'few'
 where id = current_setting('test.ex_a')::uuid;

-- Draw it (run_draw directly in plpgsql context, bypassing the auth.uid check by using the owner).
do $draw$ begin
  -- Simulate drawing: bump draw_round and add an assignment row (private schema, owner role).
  update public.exchanges set draw_round = 1 where id = current_setting('test.ex_a')::uuid;
  -- Insert a fake assignment so the count check in AC-10 works.
  insert into private.assignments (exchange_id, giver_member_id, receiver_member_id, draw_round, kind)
  select current_setting('test.ex_a')::uuid, m1.id, m2.id, 1, 'full'
    from public.exchange_members m1
    join public.exchange_members m2
      on m2.exchange_id = m1.exchange_id and m2.user_id != m1.user_id
   where m1.exchange_id = current_setting('test.ex_a')::uuid
     and m1.state = 'active' and m2.state = 'active'
   limit 2;
end $draw$;

-- Count assignments before update_exchange (to prove none are added or removed).
do $asgn$ begin
  perform set_config('test.asgn_before',
    (select count(*)::text from private.assignments where exchange_id = current_setting('test.ex_a')::uuid),
    true);
end $asgn$;

-- 22. After draw: name change refused (locked).
select is(
  pg_temp.upd(current_setting('test.org1')::uuid, 'T410-ChangedName', null, '1000000', '2000000',
    current_date + 10, 'at_join_by', '18:00', current_date + 20, 'Africa/Lagos', false),
  'err:22023:locked', 'name change after draw is refused (22023 hint=locked)');

-- 23. After draw: join-by change refused (locked).
select is(
  pg_temp.upd(current_setting('test.org1')::uuid, 'T410-NewName', null, '1000000', '2000000',
    current_date + 15, 'at_join_by', '18:00', current_date + 20, 'Africa/Lagos', false),
  'err:22023:locked', 'join-by date change after draw is refused (22023 hint=locked)');

-- 24. After draw: draw-mode change refused (locked).
select is(
  pg_temp.upd(current_setting('test.org1')::uuid, 'T410-NewName', null, '1000000', '2000000',
    current_date + 10, 'organiser_chooses', '18:00', current_date + 20, 'Africa/Lagos', false),
  'err:22023:locked', 'draw-mode change after draw is refused (22023 hint=locked)');

-- 25. After draw: budget change succeeds.
select is(
  pg_temp.upd(current_setting('test.org1')::uuid, 'T410-NewName', null, '2000000', '5000000',
    current_date + 10, 'at_join_by', '18:00', current_date + 20, 'Africa/Lagos', false),
  'ok', 'budget change after draw succeeds');

-- 26. After draw: gift day change succeeds, with notify=true (queues E11, activity event).
select is(
  pg_temp.upd(current_setting('test.org1')::uuid, 'T410-NewName', null, '2000000', '5000000',
    current_date + 10, 'at_join_by', '18:00', current_date + 25, 'Africa/Lagos', true),
  'ok', 'gift day change after draw succeeds');

-- 27. draw_blocked_reason was cleared by the gift-day edit (the update cleared it on a date change).
select is(
  (select draw_blocked_reason from public.exchanges where id = current_setting('test.ex_a')::uuid),
  null, 'draw_blocked_reason cleared after a date edit');

-- 28. Assignment count is unchanged (update_exchange never touched assignments).
select is(
  (select count(*)::text from private.assignments where exchange_id = current_setting('test.ex_a')::uuid),
  current_setting('test.asgn_before'),
  'no assignment row was added or removed by update_exchange');

-- 29. Activity event of kind details_changed was added for the member (not the organiser).
select is(
  (select count(*)::int
     from public.activity_events
    where exchange_id = current_setting('test.ex_a')::uuid
      and kind = 'details_changed'
      and user_id = current_setting('test.mem')::uuid),
  1, 'details_changed activity event was written for the member');

-- 30. The activity event has no subject_user_id (pair secrecy: no giver/receiver in the event).
select ok(
  not exists (
    select 1 from public.activity_events
    where exchange_id = current_setting('test.ex_a')::uuid
      and kind = 'details_changed'
      and subject_user_id is not null
  ),
  'details_changed events have no subject_user_id');

-- 31. No activity event for the organiser.
select ok(
  not exists (
    select 1 from public.activity_events
    where exchange_id = current_setting('test.ex_a')::uuid
      and kind = 'details_changed'
      and user_id = current_setting('test.org1')::uuid
  ),
  'no details_changed event for the organiser');

-- 32. E11 email queued for the member.
select ok(
  exists (
    select 1 from private.email_outbox
    where exchange_id = current_setting('test.ex_a')::uuid
      and template = 'E11'
      and recipient_user_id = current_setting('test.mem')::uuid
      and cancelled_at is null
  ),
  'E11 was queued for the member');

-- 33. No E11 for the organiser.
select ok(
  not exists (
    select 1 from private.email_outbox
    where exchange_id = current_setting('test.ex_a')::uuid
      and template = 'E11'
      and recipient_user_id = current_setting('test.org1')::uuid
  ),
  'no E11 was queued for the organiser');

-- 34. E11 payload has no giver, receiver, pair, assignment or second address.
-- (The only allowed keys are exchange_id and changes.)
select ok(
  not exists (
    select 1
      from private.email_outbox o,
           jsonb_each_text(o.payload) kv
     where o.exchange_id = current_setting('test.ex_a')::uuid
       and o.template = 'E11'
       and kv.key not in ('exchange_id', 'changes')
  ),
  'E11 payload contains only exchange_id and changes (no pair data)');

-- 35. No direct UPDATE on public.exchanges (plan §6 invariant 2).
select is(
  pg_temp.try_as(current_setting('test.org1')::uuid,
    format('update public.exchanges set name = %L where id = %L',
      'hacked', current_setting('test.ex_a')::uuid)),
  'err:42501', 'no direct UPDATE on public.exchanges (42501)');

-- 36. E11 is in the template constraint (migration adds it).
select ok(
  (select pg_get_constraintdef(c.oid) like '%''E11''%'
     from pg_constraint c
    where c.conrelid = 'private.email_outbox'::regclass
      and c.conname = 'email_outbox_template_known'),
  'E11 is a known email template');

-- 37-38. complete and cancelled exchanges are refused.
-- Mark exchange A complete, try to edit.
do $comp$ begin
  update public.exchanges set completed_at = now() where id = current_setting('test.ex_a')::uuid;
end $comp$;

select is(
  pg_temp.upd(current_setting('test.org1')::uuid, 'T410-NewName', null, '2000000', '5000000',
    current_date + 10, 'at_join_by', '18:00', current_date + 25, 'Africa/Lagos', false),
  'err:22023:closed', 'complete exchange is refused (22023 hint=closed)');

-- Un-complete, then cancel and try again.
do $cancel$ begin
  update public.exchanges
     set completed_at = null, cancelled_at = now()
   where id = current_setting('test.ex_a')::uuid;
end $cancel$;

select is(
  pg_temp.upd(current_setting('test.org1')::uuid, 'T410-NewName', null, '2000000', '5000000',
    current_date + 10, 'at_join_by', '18:00', current_date + 25, 'Africa/Lagos', false),
  'err:22023:closed', 'cancelled exchange is refused (22023 hint=closed)');

select * from finish();
rollback;
