-- exchange_writable_guard — slice 15 (GCO-013 cancel, GCO-015 complete: once an exchange is cancelled or complete nothing in
-- it can be edited, cancelled, left or fixed; plan docs/tasks/slice-15.md round 2, findings F1-F3, the writable-guard audit).
-- Tests written first: supabase/tests/security/450_writable_guard.sql.
--
-- WHAT THIS ADDS
--   private.assert_exchange_writable   the one place that says "this exchange accepts no more changes": raises 22023 with the
--                                      hint cancelled or complete, and P0002 when there is no such exchange.
--   private.repair_kind                create or replace: returns 'none' first for a cancelled or complete exchange (F1).
--   public.fix_pairs, public.redraw_names, public.give_them_someone, public.reopen_joining
--                                      create or replace: the guard, right after the organiser check and the row lock (F1).
--                                      As built in slice 14 an organiser could fix pairs on a cancelled exchange.
--   public.mark_assignment_revealed    create or replace: the guard, after the caller's own row is found (F2).
--   public.get_exchange_invite_token   create or replace: the guard, after the organiser check (F3, open item 57).
-- NOT HERE (F4): every other writer already refuses cancelled or complete through a status check; they are proved by test 450,
-- not re-copied, so this file cannot repeat the copy-the-old-body bugs of slice 14.
-- public.get_repair_status needs no change: it returns no rows when private.repair_kind answers 'none'.
--
-- WHY the organiser (or own-row) check comes BEFORE the guard everywhere: the refusal for a non-organiser stays P0002, so the guard
-- never tells a member or an outsider what state an exchange is in.
-- WHY nothing here reads or returns a pair: the guard reads the exchange's own status only (private.exchange_status).

-- 1. The guard -------------------------------------------------------------------------------------------------------------
-- WHY stable and no locking of its own: callers take the exchange row lock first (R6), then call this. WHY the status helper and
-- not the two columns: private.exchange_status is the one definition of cancelled and complete (cancelled wins).
create function private.assert_exchange_writable(p_exchange uuid) returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_state public.exchange_status;
begin
  v_state := private.exchange_status(p_exchange);
  if v_state is null then
    raise exception 'exchange not found' using errcode = 'P0002';
  elsif v_state = 'cancelled' then
    raise exception 'exchange cancelled' using errcode = '22023', hint = 'cancelled';
  elsif v_state = 'complete' then
    raise exception 'exchange complete' using errcode = '22023', hint = 'complete';
  end if;
end $$;

revoke execute on function private.assert_exchange_writable(uuid) from public, anon, authenticated, service_role;

-- 2. private.repair_kind: nothing to repair once cancelled or complete -----------------------------------------------------
-- Same body as 20261130204551_leave_and_repairs, plus the block marked NEW. WHY here and not in every caller: this is the one
-- place that decides what repair an exchange needs; get_repair_status, the join gate (request_to_join, approve_join_request,
-- get_invite_preview, get_join_details) and remove_member's inline re-match all read it, so they all become right at once.
create or replace function private.repair_kind(p_exchange uuid) returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  e public.exchanges%rowtype;
  v_g uuid[];
  v_r uuid[];
  v_count integer;
  v_first uuid[];
  v_second uuid[];
  v_event_passed boolean;
begin
  select * into e from public.exchanges where id = p_exchange;
  if not found then
    return 'none';
  end if;
  -- NEW (slice 15): a cancelled or complete exchange has nothing to repair, whatever its draw rows look like.
  if e.cancelled_at is not null or e.completed_at is not null then
    return 'none';
  end if;
  if not exists (select 1 from private.assignments a where a.exchange_id = p_exchange and a.superseded_at is null) then
    return 'none';
  end if;

  select o.givers, o.receivers into v_g, v_r from private.orphans(p_exchange) o;
  if coalesce(cardinality(v_g), 0) = 0 then
    return 'none';
  end if;

  v_event_passed := now() >= ((e.gift_day + 1)::timestamp at time zone e.organiser_tz);

  select count(*)::integer into v_count
    from public.exchange_members m
   where m.exchange_id = p_exchange and m.state = 'active' and m.taking_part;

  if v_count < 3 and not v_event_passed then
    if e.reopened_join_by_at is not null and e.reopened_join_by_at > now() then
      return 'reopened';
    end if;
    return 'only_two';
  end if;

  if v_event_passed then
    return 'assign';
  end if;

  select coalesce(array_agg(x.first_member_id), '{}'::uuid[]), coalesce(array_agg(x.second_member_id), '{}'::uuid[])
    into v_first, v_second
    from private.exclusion_pairs(p_exchange) x;

  if exists (select 1 from private.compute_rematch(v_g, v_r, v_first, v_second, 0)) then
    return 'rematch';
  end if;

  return 'redraw';
end $$;

-- 3. The four repair writers refuse a cancelled or complete exchange (F1) --------------------------------------------------
-- Each is the body of 20261130204551_leave_and_repairs with ONE call added, right after the organiser check and the row lock
-- (lock, then guard, so a double tap or a concurrent cancel sees the same answer: R6). Nothing else differs.
create or replace function public.fix_pairs(p_exchange uuid)
returns table (people_changed integer)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  e public.exchanges%rowtype;
  v_kind text;
  v_g uuid[];
  v_r uuid[];
  v_first uuid[];
  v_second uuid[];
  r record;
  v_n integer := 0;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select * into e from public.exchanges x where x.id = p_exchange and x.organiser_id = v_uid for update;
  if not found then
    raise exception 'exchange not found' using errcode = 'P0002';
  end if;
  -- NEW (slice 15): a cancelled or complete exchange accepts no repair. The organiser check above comes first, so a member
  -- or an outsider still gets P0002 and learns nothing about the exchange's state.
  perform private.assert_exchange_writable(e.id);

  v_kind := private.repair_kind(e.id);
  if v_kind <> 'rematch' then
    raise exception 'no fix available' using errcode = '22023', hint = 'nothing';
  end if;

  select o.givers, o.receivers into v_g, v_r from private.orphans(e.id) o;
  select coalesce(array_agg(x.first_member_id), '{}'::uuid[]), coalesce(array_agg(x.second_member_id), '{}'::uuid[])
    into v_first, v_second
    from private.exclusion_pairs(e.id) x;

  for r in select * from private.compute_rematch(v_g, v_r, v_first, v_second, 0) loop
    insert into private.assignments (exchange_id, giver_member_id, receiver_member_id, draw_round, kind)
    values (e.id, r.giver, r.receiver, e.draw_round, 'rematch');
    perform private.notify_person_changed(e.id, r.giver);
    perform private.add_activity_event(
      (select user_id from public.exchange_members where id = r.giver), e.id, 'person_changed', null);
    v_n := v_n + 1;
  end loop;

  people_changed := v_n;
  return next;
end $$;

create or replace function public.redraw_names(p_exchange uuid)
returns table (people_count integer, told integer)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  e public.exchanges%rowtype;
  v_kind text;
  r record;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select * into e from public.exchanges x where x.id = p_exchange and x.organiser_id = v_uid for update;
  if not found then
    raise exception 'exchange not found' using errcode = 'P0002';
  end if;
  -- NEW (slice 15): a cancelled or complete exchange accepts no repair. The organiser check above comes first, so a member
  -- or an outsider still gets P0002 and learns nothing about the exchange's state.
  perform private.assert_exchange_writable(e.id);

  if now() >= ((e.gift_day + 1)::timestamp at time zone e.organiser_tz) then
    raise exception 'past the gift day' using errcode = '22023', hint = 'event';
  end if;

  v_kind := private.repair_kind(e.id);
  if not (
    v_kind = 'redraw'
    or (v_kind in ('reopened', 'only_two') and e.draw_mode <> 'at_join_by'
        and e.reopened_join_by_at is not null and now() >= e.reopened_join_by_at)
  ) then
    raise exception 'no redraw available' using errcode = '22023', hint = 'nothing';
  end if;

  select * into r from private.run_redraw(e.id);
  if r.outcome = 'few' then
    raise exception 'too few people' using errcode = '22023', hint = 'few';
  elsif r.outcome = 'exclusions' then
    raise exception 'no fair draw' using errcode = '22023', hint = 'exclusions';
  end if;

  people_count := r.people_count;
  told := r.told;
  return next;
end $$;

create or replace function public.give_them_someone(p_exchange uuid, p_ignore_exclusions boolean default false)
returns table (people_changed integer)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  e public.exchanges%rowtype;
  v_kind text;
  v_g uuid[];
  v_giver uuid;
  v_candidates uuid[];
  v_pick uuid;
  v_n integer := 0;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select * into e from public.exchanges x where x.id = p_exchange and x.organiser_id = v_uid for update;
  if not found then
    raise exception 'exchange not found' using errcode = 'P0002';
  end if;
  -- NEW (slice 15): a cancelled or complete exchange accepts no repair. The organiser check above comes first, so a member
  -- or an outsider still gets P0002 and learns nothing about the exchange's state.
  perform private.assert_exchange_writable(e.id);

  v_kind := private.repair_kind(e.id);
  if v_kind <> 'assign' then
    raise exception 'no assignment needed' using errcode = '22023', hint = 'nothing';
  end if;

  select o.givers into v_g from private.orphans(e.id) o;

  foreach v_giver in array v_g loop
    perform 1 from public.exchange_members cm
     where cm.exchange_id = e.id and cm.state = 'active' and cm.taking_part and cm.id <> v_giver
       and (p_ignore_exclusions or not exists (
             select 1 from private.exclusion_pairs(e.id) x
              where (x.first_member_id = v_giver and x.second_member_id = cm.id)
                 or (x.second_member_id = v_giver and x.first_member_id = cm.id)
           ));
    if not found then
      raise exception 'nobody eligible' using errcode = '22023', hint = 'none_eligible';
    end if;
  end loop;

  foreach v_giver in array v_g loop
    select coalesce(array_agg(cm.id), '{}'::uuid[]) into v_candidates
      from public.exchange_members cm
     where cm.exchange_id = e.id and cm.state = 'active' and cm.taking_part and cm.id <> v_giver
       and (p_ignore_exclusions or not exists (
             select 1 from private.exclusion_pairs(e.id) x
              where (x.first_member_id = v_giver and x.second_member_id = cm.id)
                 or (x.second_member_id = v_giver and x.first_member_id = cm.id)
           ));
    v_pick := v_candidates[1 + floor(random() * cardinality(v_candidates))::int];
    insert into private.assignments (exchange_id, giver_member_id, receiver_member_id, draw_round, kind)
    values (e.id, v_giver, v_pick, e.draw_round, 'assignment');
    perform private.notify_person_changed(e.id, v_giver);
    perform private.add_activity_event(
      (select user_id from public.exchange_members where id = v_giver), e.id, 'person_changed', null);
    v_n := v_n + 1;
  end loop;

  people_changed := v_n;
  return next;
end $$;

create or replace function public.reopen_joining(p_exchange uuid, p_join_by timestamptz)
returns table (told integer)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  e public.exchanges%rowtype;
  v_kind text;
  v_count integer;
  r record;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select * into e from public.exchanges x where x.id = p_exchange and x.organiser_id = v_uid for update;
  if not found then
    raise exception 'exchange not found' using errcode = 'P0002';
  end if;
  -- NEW (slice 15): a cancelled or complete exchange accepts no repair. The organiser check above comes first, so a member
  -- or an outsider still gets P0002 and learns nothing about the exchange's state.
  perform private.assert_exchange_writable(e.id);

  v_kind := private.repair_kind(e.id);
  if v_kind <> 'only_two' then
    raise exception 'reopen not available' using errcode = '22023', hint = 'nothing';
  end if;
  if p_join_by is null or p_join_by <= now() then
    raise exception 'join-by must be in the future' using errcode = '22023', hint = 'past';
  end if;
  if p_join_by >= (e.gift_day::timestamp at time zone e.organiser_tz) then
    raise exception 'join-by must be before the gift day' using errcode = '22023', hint = 'after_gift_day';
  end if;

  update public.exchanges set reopened_join_by_at = p_join_by where id = e.id;

  select count(*)::integer into v_count
    from public.exchange_members m
   where m.exchange_id = e.id and m.state = 'active' and m.user_id <> e.organiser_id;

  for r in
    select m.user_id as uid
      from public.exchange_members m
     where m.exchange_id = e.id and m.state = 'active' and m.user_id <> e.organiser_id
     order by m.joined_at, m.id
  loop
    perform private.add_activity_event(r.uid, e.id, 'joining_reopened', null);
  end loop;

  told := v_count;
  return next;
end $$;

-- Grants are unchanged by create or replace; repeated so a reader sees the contract.
revoke execute on function public.fix_pairs(uuid) from public, anon, authenticated;
grant execute on function public.fix_pairs(uuid) to authenticated;
revoke execute on function public.redraw_names(uuid) from public, anon, authenticated;
grant execute on function public.redraw_names(uuid) to authenticated;
revoke execute on function public.give_them_someone(uuid, boolean) from public, anon, authenticated;
grant execute on function public.give_them_someone(uuid, boolean) to authenticated;
revoke execute on function public.reopen_joining(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.reopen_joining(uuid, timestamptz) to authenticated;

-- 4. mark_assignment_revealed (F2) -----------------------------------------------------------------------------------------
-- Same behaviour as 20261122215259_draw_and_reveal (stamps revealed_at once and returns it; 42501 not signed in; P0002 for
-- everyone who has no current row here), plus: a giver with a current row is refused 22023 (cancelled / complete) once the
-- exchange is over. Cancelling leaves the draw rows in place, so without this a giver could keep revealing on a cancelled exchange.
-- WHY the caller's own row is checked first and the guard second: an outsider (no row) gets P0002 whatever the exchange's state.
-- WHY the exchange row is locked (share) before the guard: a concurrent cancel or complete holds it for update, so the reveal
-- either lands before it or is refused after it, never half of each (R6).
create or replace function public.mark_assignment_revealed(p_exchange uuid) returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_at timestamptz;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if not exists (
    select 1
      from private.assignments a
      join public.exchange_members g on g.id = a.giver_member_id
     where g.user_id = v_uid and g.state = 'active'
       and a.exchange_id = p_exchange and a.superseded_at is null
  ) then
    raise exception 'no assignment' using errcode = 'P0002';
  end if;
  perform 1 from public.exchanges x where x.id = p_exchange for share;
  perform private.assert_exchange_writable(p_exchange);
  update private.assignments a
     set revealed_at = coalesce(a.revealed_at, clock_timestamp())
    from public.exchange_members g
   where g.id = a.giver_member_id and g.user_id = v_uid and g.state = 'active'
     and a.exchange_id = p_exchange and a.superseded_at is null
  returning a.revealed_at into v_at;
  if not found then
    raise exception 'no assignment' using errcode = 'P0002';
  end if;
  return v_at;
end $$;

revoke execute on function public.mark_assignment_revealed(uuid) from public, anon, authenticated;
grant execute on function public.mark_assignment_revealed(uuid) to authenticated;

-- 5. get_exchange_invite_token (F3, open item 57) --------------------------------------------------------------------------
-- Same as 20261109104934_exchanges (P0002 for a member who is not the organiser, an outsider and an unknown id), plus: the
-- organiser of a cancelled or complete exchange is refused 22023 (cancelled / complete), so a dead invite link is never handed
-- out. The exchange page must not ask for it once the exchange is over.
create or replace function public.get_exchange_invite_token(p_exchange uuid) returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_token text;
begin
  select e.invite_token into v_token
  from public.exchanges e
  where e.id = p_exchange and e.organiser_id = auth.uid();
  if not found then
    raise exception 'exchange not found' using errcode = 'P0002';
  end if;
  perform private.assert_exchange_writable(p_exchange);
  return v_token;
end $$;

revoke execute on function public.get_exchange_invite_token(uuid) from public, anon, authenticated;
grant execute on function public.get_exchange_invite_token(uuid) to authenticated;
