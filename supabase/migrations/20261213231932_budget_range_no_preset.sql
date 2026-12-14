-- budget_range_no_preset — owner decision 2026-12-14: replace the four fixed budget presets with a free
-- dragging min/max range in kobo, plus a "no budget" option (both null). Reverses the 2026-11-03 fixed-
-- presets decision. Design boards: Org-Budget-default-m, Org-Budget-nobudget-m, Org-Edit-default-m,
-- Org-Edit-afterdraw-m, Org-People-nobudget-m, Exchange-Detail-obefore(-nobudget)-d,
-- Exchange-Detail-before-nobudget-d, Org-List-itemoverbudget-d.
--
-- Tests updated: every security test that calls create_exchange/update_exchange or reads budget_preset
-- (090, 100, 120, 130, 170, 220, 270, 310, 330, 370, 380, 390, 400, 410, 450, 460, 470, 480, 485, 500,
-- 505, 510, 520, 525, 530, 540).
--
-- WHAT THIS CHANGES
--   public.exchanges             budget_preset (not null enum) dropped; budget_min_kobo, budget_max_kobo
--                                 (nullable integer, kobo) added. Both null = no budget (owner decision:
--                                 "no mention of budget anywhere... not even 'no budget'"). min set, max
--                                 null = open-ended ("₦X and above": owner decision 2026-12-14, dragging
--                                 the slider's max handle to the top of the track, like the old 50k_plus
--                                 preset). max can never be set without min.
--   public.exchange_budget_preset  dropped (no column uses it after this migration).
--   public.create_exchange       p_budget (enum) replaced by p_budget_min_kobo, p_budget_max_kobo
--                                 (integer; both null, or min set with max null or max >= min >= 0).
--   public.update_exchange       same parameter change; "budget" change-tracking compares both columns.
--   public.exchanges_visible     view recreated with the new columns in place of budget_preset.
--   public.get_invite_preview,
--   public.get_join_details      jsonb payload carries budget_min_kobo/budget_max_kobo (null/null for no
--                                 budget) instead of budget_preset. No copy decision here: the client
--                                 decides what to render, same as it already did for budget_preset.
--   public.claim_due_emails      result column budget_preset (text) replaced by budget_min_kobo,
--                                 budget_max_kobo (integer); same template gating as before.
--   public.get_data_export       payload field renamed the same way.
--
-- WHY no hard hasn't-exceeded-budget check here (owner decision, option B): the cap applies only to
-- exchange_ideas wishlist items, enforced in application validation (lib/validation/wishlist.ts) against
-- this exchange's range, never against a personal wishlist. Nothing to enforce in SQL for this slice.
--
-- WHY a check constraint, not a trigger: it is a static invariant on one row.

-- 1. exchanges: drop the preset column, add the range columns -------------------------------------
alter table public.exchanges
  add column budget_min_kobo integer,
  add column budget_max_kobo integer,
  -- WHY max implies min, not both-or-neither: the top of the slider's track is open-ended (min set,
  -- max null, "₦X and above"), but a max can never exist without a min.
  add constraint exchanges_budget_max_needs_min
    check (budget_max_kobo is null or budget_min_kobo is not null),
  add constraint exchanges_budget_range_valid
    check (budget_min_kobo is null or (budget_min_kobo >= 0
      and (budget_max_kobo is null or budget_max_kobo >= budget_min_kobo)));

-- 2. Drop everything that references budget_preset or the enum, in dependency order ----------------
drop view public.exchanges_visible;

drop function public.create_exchange(
  text, text, public.exchange_budget_preset, date, public.exchange_draw_mode, time, date, text, boolean, boolean
);
drop function public.update_exchange(
  uuid, text, text, public.exchange_budget_preset, date, public.exchange_draw_mode, time, date, text, boolean
);
-- WHY drop then create (not create or replace): the return type gains a column, same trap as
-- 20261124192342_scheduled_jobs.sql's own comment on this function.
drop function public.claim_due_emails(integer);

-- 3. exchanges: now safe to drop budget_preset and the enum type -----------------------------------
alter table public.exchanges drop column budget_preset;
drop type public.exchange_budget_preset;

-- 4. Column grant: budget_min_kobo/budget_max_kobo in place of budget_preset -------------------------
-- WHY draw_blocked_reason is NOT in this list: 20261124192342_scheduled_jobs.sql revoked it from the
-- authenticated column grant (members read it only through get_draw_blocked_reason, organiser-only).
-- `revoke all` + `grant select (...)` must not bring it back.
revoke all on public.exchanges from public, anon, authenticated;
grant select (
  id, organiser_id, name, note, budget_min_kobo, budget_max_kobo, join_by_at, draw_mode, draw_at,
  organiser_tz, approval_required, tint, cancelled_at, completed_at, reopened_join_by_at,
  draw_round, created_at, updated_at, gift_day
) on public.exchanges to authenticated;

-- 5. exchanges_visible: recreated with the new columns (still without draw_blocked_reason) -----------
create view public.exchanges_visible with (security_invoker = true) as
select
  id, organiser_id, name, note, budget_min_kobo, budget_max_kobo, join_by_at, draw_mode, draw_at,
  organiser_tz, approval_required, tint, cancelled_at, completed_at, reopened_join_by_at,
  draw_round, created_at, updated_at, gift_day
from public.exchanges;

revoke all on public.exchanges_visible from public, anon, authenticated;
grant select on public.exchanges_visible to authenticated;

-- 6. create_exchange: p_budget_min_kobo / p_budget_max_kobo in place of p_budget ---------------------
-- Same body as 20261113105806_rate_limits.sql, with the budget parameter and validation changed.
create function public.create_exchange(
  p_name text,
  p_note text,
  p_budget_min_kobo integer,
  p_budget_max_kobo integer,
  p_join_by_date date,
  p_draw_mode public.exchange_draw_mode,
  p_draw_time time,
  p_gift_day date,
  p_time_zone text,
  p_taking_part boolean,
  p_approval_required boolean
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(p_name);
  v_note text := nullif(btrim(p_note), '');
  v_join_by timestamptz;
  v_draw timestamptz;
  v_tint public.exchange_tint;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  if v_name is null or char_length(v_name) not between 1 and 40 then
    raise exception 'invalid name' using errcode = '22023', hint = 'name';
  end if;
  if v_note is not null and char_length(v_note) > 280 then
    raise exception 'invalid note' using errcode = '22023', hint = 'note';
  end if;
  -- WHY max cannot exist without min, min >= 0, max >= min when both set: "no budget" is both null;
  -- min set with max null is the open-ended top of the slider's track ("₦X and above").
  if p_budget_max_kobo is not null and p_budget_min_kobo is null then
    raise exception 'invalid budget' using errcode = '22023', hint = 'budget';
  end if;
  if p_budget_min_kobo is not null
    and (p_budget_min_kobo < 0 or (p_budget_max_kobo is not null and p_budget_max_kobo < p_budget_min_kobo)) then
    raise exception 'invalid budget' using errcode = '22023', hint = 'budget';
  end if;
  -- WHY the zone list from Postgres: an unknown name would make `at time zone` raise a different
  -- error, and a stored bad zone would break every later calculation.
  if p_time_zone is null or not exists (
    select 1 from pg_catalog.pg_timezone_names where name = p_time_zone
  ) then
    raise exception 'invalid time zone' using errcode = '22023', hint = 'time_zone';
  end if;

  -- WHY the organiser's local today: the gift day counts as passed at the END of that day in their zone.
  if p_gift_day is null or p_gift_day < (now() at time zone p_time_zone)::date then
    raise exception 'gift day in the past' using errcode = '22023', hint = 'event';
  end if;

  if p_join_by_date is null or p_draw_mode is null then
    raise exception 'invalid join-by' using errcode = '22023', hint = 'join_by';
  end if;
  -- WHY on dates, both modes: "the day before the gift day or earlier" is what the person picked.
  if p_join_by_date >= p_gift_day then
    raise exception 'join-by day not before gift day' using errcode = '22023', hint = 'join_by';
  end if;
  if p_draw_mode = 'at_join_by' then
    if p_draw_time is null then
      raise exception 'invalid join-by' using errcode = '22023', hint = 'join_by';
    end if;
    v_join_by := (p_join_by_date + p_draw_time) at time zone p_time_zone;
    v_draw := v_join_by;
  else
    v_join_by := ((p_join_by_date + 1)::timestamp) at time zone p_time_zone;
    v_draw := null;
  end if;
  if v_join_by <= now() then
    raise exception 'invalid join-by' using errcode = '22023', hint = 'join_by';
  end if;

  perform private.enforce_rate_limit('create_exchange');

  select t.tint into v_tint
  from unnest(enum_range(null::public.exchange_tint)) as t(tint)
  left join (
    select e.tint, count(*) as n
    from public.exchanges e
    where e.organiser_id = v_uid and e.cancelled_at is null and e.completed_at is null
    group by e.tint
  ) u on u.tint = t.tint
  order by coalesce(u.n, 0), random()
  limit 1;

  insert into public.exchanges (
    organiser_id, name, note, budget_min_kobo, budget_max_kobo, join_by_at, draw_mode, draw_at, gift_day,
    organiser_tz, approval_required, tint
  ) values (
    v_uid, v_name, v_note, p_budget_min_kobo, p_budget_max_kobo, v_join_by, p_draw_mode, v_draw, p_gift_day,
    p_time_zone, coalesce(p_approval_required, false), v_tint
  )
  returning id into v_id;

  insert into public.exchange_members (exchange_id, user_id, taking_part, state)
  values (v_id, v_uid, coalesce(p_taking_part, true), 'active');

  return v_id;
end $$;

revoke execute on function public.create_exchange(
  text, text, integer, integer, date, public.exchange_draw_mode, time, date, text, boolean, boolean
) from public, anon, authenticated;
grant execute on function public.create_exchange(
  text, text, integer, integer, date, public.exchange_draw_mode, time, date, text, boolean, boolean
) to authenticated;

-- 7. update_exchange: p_budget_min_kobo / p_budget_max_kobo in place of p_budget ---------------------
-- Same body as 20261130204554_update_exchange_reopened_join_by.sql, with the budget parameter,
-- validation and change-tracking changed.
create function public.update_exchange(
  p_exchange       uuid,
  p_name           text,
  p_note           text,
  p_budget_min_kobo integer,
  p_budget_max_kobo integer,
  p_join_by_date   date,
  p_draw_mode      public.exchange_draw_mode,
  p_draw_time      time,
  p_gift_day       date,
  p_time_zone      text,
  p_notify         boolean
) returns void
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid        uuid := auth.uid();
  v_name       text := btrim(p_name);
  v_note       text := nullif(btrim(p_note), '');
  v_state      public.exchange_status;
  v_join_by    timestamptz;
  v_draw_at    timestamptz;
  v_changes    jsonb := '[]'::jsonb;
  v_date_changed  boolean := false;
  v_reopened   boolean;
  e            public.exchanges%rowtype;
  v_email_id   uuid;
  r            record;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  select * into e from public.exchanges x where x.id = p_exchange for update;
  if not found or e.organiser_id <> v_uid then
    raise exception 'exchange not found' using errcode = 'P0002';
  end if;

  v_state := private.exchange_status(p_exchange);

  if v_state in ('cancelled', 'complete') then
    raise exception 'exchange is not editable' using errcode = '22023', hint = 'closed';
  end if;

  -- while joining is reopened, the join-by field edits reopened_join_by_at instead of join_by_at.
  v_reopened := e.reopened_join_by_at is not null and e.reopened_join_by_at > now();

  if v_name is null or char_length(v_name) not between 1 and 40 then
    raise exception 'invalid name' using errcode = '22023', hint = 'name';
  end if;
  if v_note is not null and char_length(v_note) > 280 then
    raise exception 'invalid note' using errcode = '22023', hint = 'note';
  end if;
  if p_budget_max_kobo is not null and p_budget_min_kobo is null then
    raise exception 'invalid budget' using errcode = '22023', hint = 'budget';
  end if;
  if p_budget_min_kobo is not null
    and (p_budget_min_kobo < 0 or (p_budget_max_kobo is not null and p_budget_max_kobo < p_budget_min_kobo)) then
    raise exception 'invalid budget' using errcode = '22023', hint = 'budget';
  end if;

  if p_time_zone is null or not exists (
    select 1 from pg_catalog.pg_timezone_names where name = p_time_zone
  ) then
    raise exception 'invalid time zone' using errcode = '22023', hint = 'time_zone';
  end if;

  -- After the draw (drawn or event_passed), only name, join-by and draw-mode are locked. Budget and
  -- gift day stay editable (Org-Edit-afterdraw-m): budget keeps its own rules below either way.
  if v_state in ('drawn', 'event_passed') then
    if v_name <> btrim(coalesce(e.name, '')) then
      raise exception 'field locked after draw' using errcode = '22023', hint = 'locked';
    end if;
    if p_draw_mode <> e.draw_mode then
      raise exception 'field locked after draw' using errcode = '22023', hint = 'locked';
    end if;
    if not v_reopened and p_join_by_date <> (e.join_by_at at time zone e.organiser_tz)::date then
      raise exception 'field locked after draw' using errcode = '22023', hint = 'locked';
    end if;
  end if;

  if p_gift_day is null then
    raise exception 'invalid gift day' using errcode = '22023', hint = 'event';
  end if;
  if p_join_by_date is null then
    raise exception 'invalid join-by' using errcode = '22023', hint = 'join_by';
  end if;

  -- WHY gift-day-in-past comes before join-by-not-before-gift-day: when both are invalid
  -- (e.g. gift_day=yesterday, join_by=tomorrow), the gift day error is the primary signal.
  -- Swapping the order causes the join_by check to fire first and return the wrong hint.
  if v_state <> 'event_passed' then
    if p_gift_day < (now() at time zone p_time_zone)::date then
      raise exception 'gift day in the past' using errcode = '22023', hint = 'event';
    end if;
  end if;

  if p_join_by_date >= p_gift_day then
    raise exception 'join-by day not before gift day' using errcode = '22023', hint = 'join_by';
  end if;

  if p_draw_mode = 'at_join_by' then
    if p_draw_time is null then
      raise exception 'invalid draw time' using errcode = '22023', hint = 'join_by';
    end if;
    v_join_by := (p_join_by_date + p_draw_time) at time zone p_time_zone;
    v_draw_at := v_join_by;
  else
    v_join_by := ((p_join_by_date + 1)::timestamp) at time zone p_time_zone;
    v_draw_at := null;
  end if;

  if v_reopened then
    if v_join_by <= now() then
      raise exception 'invalid join-by' using errcode = '22023', hint = 'join_by';
    end if;
  elsif v_state in ('open', 'joining_closed') then
    if v_join_by <= now() then
      raise exception 'invalid join-by' using errcode = '22023', hint = 'join_by';
    end if;
  end if;

  if p_budget_min_kobo is distinct from e.budget_min_kobo or p_budget_max_kobo is distinct from e.budget_max_kobo then
    v_changes := v_changes || jsonb_build_array(
      jsonb_build_object(
        'field', 'budget',
        'was', jsonb_build_object('min', e.budget_min_kobo, 'max', e.budget_max_kobo),
        'now', jsonb_build_object('min', p_budget_min_kobo, 'max', p_budget_max_kobo)
      )
    );
    v_date_changed := true;
  end if;
  if p_gift_day <> e.gift_day then
    v_changes := v_changes || jsonb_build_array(
      jsonb_build_object('field', 'gift_day', 'was', e.gift_day::text, 'now', p_gift_day::text)
    );
    v_date_changed := true;
  end if;
  if v_reopened then
    if v_join_by is distinct from e.reopened_join_by_at then
      v_date_changed := true;
    end if;
  else
    if v_join_by is distinct from e.join_by_at then
      v_date_changed := true;
    end if;
  end if;

  update public.exchanges
     set name        = v_name,
         note        = v_note,
         budget_min_kobo = p_budget_min_kobo,
         budget_max_kobo = p_budget_max_kobo,
         join_by_at  = case when v_reopened then e.join_by_at else v_join_by end,
         reopened_join_by_at = case when v_reopened then v_join_by else e.reopened_join_by_at end,
         draw_mode   = p_draw_mode,
         draw_at     = case when v_reopened then e.draw_at else v_draw_at end,
         gift_day    = p_gift_day,
         organiser_tz = p_time_zone,
         draw_blocked_reason = case when v_date_changed then null else draw_blocked_reason end,
         updated_at  = now()
   where id = p_exchange;

  if v_date_changed then
    update private.email_outbox o
       set cancelled_at = now(), claimed_until = null, last_error_code = 'date_changed'
     where o.exchange_id = p_exchange
       and o.template in ('E23', 'E24')
       and o.sent_at is null
       and o.cancelled_at is null;
  end if;

  if coalesce(p_notify, false) and jsonb_array_length(v_changes) > 0 then
    for r in
      select m.user_id as uid
        from public.exchange_members m
       where m.exchange_id = p_exchange
         and m.state = 'active'
         and m.user_id <> v_uid
      order by m.joined_at, m.id
    loop
      v_email_id := private.enqueue_email('E11', r.uid, null, p_exchange, v_uid, null, null);
      if v_email_id is not null then
        update private.email_outbox
           set payload = jsonb_build_object('exchange_id', p_exchange, 'changes', v_changes)
         where id = v_email_id;
      end if;
      perform private.add_activity_event(r.uid, p_exchange, 'details_changed', null);
    end loop;
  end if;
end $$;

revoke execute on function public.update_exchange(
  uuid, text, text, integer, integer, date, public.exchange_draw_mode, time, date, text, boolean
) from public, anon, authenticated;
grant execute on function public.update_exchange(
  uuid, text, text, integer, integer, date, public.exchange_draw_mode, time, date, text, boolean
) to authenticated;

-- 8. get_invite_preview: budget_min_kobo/budget_max_kobo in place of budget_preset -------------------
-- Same body as 20261130204551_leave_and_repairs.sql (the latest redefinition), budget field renamed.
create or replace function public.get_invite_preview(p_token text) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  e public.exchanges%rowtype;
  v_state public.exchange_status;
  v_active integer;
  v_joined integer;
  v_status text;
  v_inviter text;
  v_reopened boolean;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{32}$' then
    return null;
  end if;
  select * into e from public.exchanges where invite_token = p_token;
  if not found then
    return null;
  end if;

  v_state := private.exchange_status(e.id);
  v_reopened := private.repair_kind(e.id) = 'reopened';
  select count(*), count(*) filter (where m.user_id <> e.organiser_id)
    into v_active, v_joined
    from public.exchange_members m
   where m.exchange_id = e.id and m.state = 'active';
  select p.display_name into v_inviter from public.profiles p where p.id = e.organiser_id;

  v_status := case
    when v_state = 'cancelled' then 'cancelled'
    when v_reopened then (case when v_active >= 100 then 'full' else 'approval' end)
    when v_state <> 'open' then 'closed'
    when v_active >= 100 then 'full'
    when e.approval_required then 'approval'
    else 'open'
  end;

  return jsonb_build_object(
    'status', v_status,
    'exchange_name', e.name,
    'tint', e.tint,
    'inviter_name', v_inviter,
    'budget_min_kobo', e.budget_min_kobo,
    'budget_max_kobo', e.budget_max_kobo,
    'join_by_at', e.join_by_at,
    'gift_day', e.gift_day,
    'joined_count', v_joined,
    'closed_at', case
      when v_status = 'closed' and v_state = 'drawn'
        then coalesce(private.exchange_drawn_at(e.id), greatest(e.join_by_at, coalesce(e.reopened_join_by_at, e.join_by_at)))
      when v_status = 'closed'
        then greatest(e.join_by_at, coalesce(e.reopened_join_by_at, e.join_by_at))
    end,
    'cancelled_at', e.cancelled_at,
    'draw_mode', e.draw_mode,
    'draw_at', e.draw_at,
    'can_ask', case
      when v_active >= 100 then false
      when v_reopened then true
      when v_state = 'open' then e.approval_required
      when v_state = 'joining_closed' then true
      else false
    end
  );
end $$;

-- 9. get_join_details: budget_min_kobo/budget_max_kobo in place of budget_preset ---------------------
-- Same body as 20261130204551_leave_and_repairs.sql (the latest redefinition), budget field renamed.
create or replace function public.get_join_details(p_token text) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  e public.exchanges%rowtype;
  v_state public.exchange_status;
  v_status text;
  v_viewer text;
  v_latest public.exchange_member_state;
  v_active integer;
  v_organiser text;
  v_can_ask boolean;
  v_reopened boolean;
  v_people jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_token is null or p_token !~ '^[0-9a-f]{32}$' then
    return null;
  end if;
  select * into e from public.exchanges where invite_token = p_token;
  if not found then
    return null;
  end if;

  select count(*) into v_active
    from public.exchange_members m
   where m.exchange_id = e.id and m.state = 'active';

  v_state := private.exchange_status(e.id);
  v_reopened := private.repair_kind(e.id) = 'reopened';
  v_status := case
    when v_state = 'cancelled' then 'cancelled'
    when v_reopened then (case when v_active >= 100 then 'full' else 'approval' end)
    when v_state = 'open' then case
      when v_active >= 100 then 'full'
      when e.approval_required then 'approval'
      else 'open' end
    else 'closed'
  end;

  select m.state into v_latest
    from public.exchange_members m
   where m.exchange_id = e.id and m.user_id = v_uid
   order by m.joined_at desc, m.left_at desc nulls first
   limit 1;

  if exists (
    select 1 from public.exchange_members m
    where m.exchange_id = e.id and m.user_id = v_uid and m.state = 'active'
  ) then
    v_viewer := 'member';
  elsif exists (
    select 1 from public.join_requests r
    where r.exchange_id = e.id and r.user_id = v_uid and r.status = 'pending'
  ) then
    v_viewer := 'requested';
  else
    v_viewer := case when v_latest = 'removed' then 'removed' else 'can_join' end;
  end if;

  v_can_ask := v_viewer <> 'member'
    and v_active < 100
    and (
      v_reopened
      or (v_state = 'open' and (e.approval_required or coalesce(v_latest = 'removed', false)))
      or v_state = 'joining_closed'
    );

  select p.display_name into v_organiser from public.profiles p where p.id = e.organiser_id;

  if v_viewer = 'member' or (v_viewer = 'can_join' and v_status in ('open', 'approval')) then
    select coalesce(jsonb_agg(
      jsonb_build_object('name', p.display_name, 'is_organiser', m.user_id = e.organiser_id)
      order by (m.user_id = e.organiser_id) desc, m.joined_at, m.id
    ), '[]'::jsonb)
      into v_people
      from public.exchange_members m
      join public.profiles p on p.id = m.user_id
     where m.exchange_id = e.id and m.state = 'active';
  end if;

  return jsonb_build_object(
    'status', v_status,
    'viewer', v_viewer,
    'exchange_id', case when v_viewer = 'member' then e.id end,
    'exchange_name', e.name,
    'tint', e.tint,
    'organiser_name', v_organiser,
    'budget_min_kobo', e.budget_min_kobo,
    'budget_max_kobo', e.budget_max_kobo,
    'join_by_at', e.join_by_at,
    'draw_mode', e.draw_mode,
    'draw_at', e.draw_at,
    'gift_day', e.gift_day,
    'note', e.note,
    'people', v_people,
    'can_ask', v_can_ask
  );
end $$;

-- 10. claim_due_emails: budget_min_kobo/budget_max_kobo in place of budget_preset --------------------
-- Same body as 20261202080454_hand_over.sql, budget return columns renamed from one text column to
-- two integer columns.
create function public.claim_due_emails(p_limit integer default 20)
returns table (
  id uuid,
  template text,
  to_email text,
  to_name text,
  to_timezone text,
  exchange_id uuid,
  exchange_name text,
  other_name text,
  invite_token text,
  attempts integer,
  budget_min_kobo integer,
  budget_max_kobo integer,
  join_by_at timestamptz,
  gift_day date,
  note text,
  draw_mode text,
  draw_at timestamptz,
  people_count integer,
  revealed boolean
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  update private.email_outbox o
     set cancelled_at = now(), claimed_until = null, last_error_code = 'no_recipient'
   where o.sent_at is null and o.cancelled_at is null and o.send_after <= now()
     and o.recipient_user_id is not null
     and (
       exists (select 1 from public.profiles p where p.id = o.recipient_user_id and p.anonymised_at is not null)
       or not exists (
         select 1 from auth.users u where u.id = o.recipient_user_id and coalesce(u.email, '') <> ''
       )
     );
  update private.email_outbox o
     set cancelled_at = now(), claimed_until = null, last_error_code = 'not_needed'
   where o.template = 'E10' and o.sent_at is null and o.cancelled_at is null and o.send_after <= now()
     and not exists (
       select 1 from public.exchange_members m
        where m.exchange_id = o.exchange_id and m.user_id = o.recipient_user_id
          and m.state = 'active' and m.taking_part
          and not private.member_has_list(m.attached_wishlist_id)
     );
  update private.email_outbox o
     set cancelled_at = now(), claimed_until = null, last_error_code = 'not_needed'
   where o.template = 'E23' and o.sent_at is null and o.cancelled_at is null and o.send_after <= now()
     and not exists (
       select 1
         from public.exchanges x
         join public.exchange_members m on m.exchange_id = x.id
         left join public.user_settings s on s.user_id = m.user_id
        where x.id = o.exchange_id and m.user_id = o.recipient_user_id
          and m.state = 'active' and m.taking_part
          and not private.member_has_list(m.attached_wishlist_id)
          and coalesce(s.notify_join_by_reminder, true)
          and private.exchange_status(x.id) = 'open'
          and greatest(x.join_by_at, coalesce(x.reopened_join_by_at, x.join_by_at)) = o.for_at
     );
  update private.email_outbox o
     set cancelled_at = now(), claimed_until = null, last_error_code = 'not_needed'
   where o.template = 'E24' and o.sent_at is null and o.cancelled_at is null and o.send_after <= now()
     and not exists (
       select 1
         from public.exchanges x
         join public.exchange_members m on m.exchange_id = x.id
         left join public.user_settings s on s.user_id = m.user_id
        where x.id = o.exchange_id and m.user_id = o.recipient_user_id
          and m.state = 'active' and m.taking_part
          and coalesce(s.notify_event_reminder, true)
          and private.exchange_status(x.id) = 'drawn'
          and now() < o.for_at
          and (select w.closes_at
                 from private.reminder_window(x.gift_day, coalesce(s.timezone, x.organiser_tz, 'Africa/Lagos')) w) = o.for_at
     );
  update private.email_outbox o
     set cancelled_at = now(), claimed_until = null, last_error_code = coalesce(o.last_error_code, 'gave_up')
   where o.sent_at is null and o.cancelled_at is null
     and o.attempts >= 5 and (o.claimed_until is null or o.claimed_until <= now());

  return query
  with due as (
    select o.id
      from private.email_outbox o
     where o.sent_at is null and o.cancelled_at is null and o.send_after <= now()
       and (o.claimed_until is null or o.claimed_until <= now())
       and o.attempts < 5
     order by o.send_after, o.id
     limit least(greatest(coalesce(p_limit, 20), 1), 50)
     for update skip locked
  ),
  claimed as (
    update private.email_outbox o
       set attempts = o.attempts + 1, claimed_until = now() + interval '10 minutes'
      from due
     where o.id = due.id
    returning o.*
  )
  select c.id, c.template,
         coalesce(u.email::text, c.recipient_email),
         p.display_name,
         coalesce(s.timezone, x.organiser_tz, 'Africa/Lagos'),
         c.exchange_id,
         x.name,
         other.display_name,
         case when c.template = 'E06' then x.invite_token end,
         c.attempts,
         case when c.template in ('E06', 'E19', 'E21', 'E24') then x.budget_min_kobo end,
         case when c.template in ('E06', 'E19', 'E21', 'E24') then x.budget_max_kobo end,
         case when c.template in ('E06', 'E15', 'E23') then x.join_by_at end,
         case when c.template in ('E06', 'E19', 'E21', 'E24') then x.gift_day end,
         case when c.template = 'E06' then x.note end,
         case when c.template = 'E10' then x.draw_mode::text end,
         case when c.template = 'E10' then x.draw_at end,
         case
           when c.template in ('E19', 'E21') then private.drawn_people_count(c.exchange_id)
           when c.template = 'E15' then cardinality(private.draw_people(c.exchange_id))
         end,
         case when c.template = 'E24' then private.reveal_flag(c.exchange_id, c.recipient_user_id) end
    from claimed c
    left join auth.users u on u.id = c.recipient_user_id
    left join public.profiles p on p.id = c.recipient_user_id
    left join public.user_settings s on s.user_id = c.recipient_user_id
    left join public.exchanges x on x.id = c.exchange_id
    left join public.profiles other on other.id = case
      when c.template in ('E07', 'E08') then (c.payload ->> 'subject_user_id')::uuid
      when c.template in ('E06', 'E10', 'E13', 'E14', 'E19') then c.sender_id
    end
   order by c.send_after, c.id;
end $$;

revoke execute on function public.claim_due_emails(integer) from public, anon, authenticated, service_role;
grant execute on function public.claim_due_emails(integer) to service_role;

-- 11. get_data_export: budget_min_kobo/budget_max_kobo in place of budget_preset ---------------------
-- Same body as 20261206090000_data_export_account_email.sql, budget field renamed.
create or replace function public.get_data_export(p_outbox uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_user uuid;
  v_tz text;
begin
  select o.recipient_user_id into v_user
    from private.email_outbox o
   where o.id = p_outbox and o.template = 'E25' and o.recipient_user_id is not null
     and o.sent_at is null and o.cancelled_at is null and o.claimed_until > now();
  if not found then
    raise exception 'export not found' using errcode = 'P0002';
  end if;

  select coalesce((select s.timezone from public.user_settings s where s.user_id = v_user), 'Africa/Lagos') into v_tz;

  return jsonb_build_object(
    'generated_at', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'time_zone', v_tz,
    'profile', (
      select jsonb_build_object(
               'display_name', p.display_name,
               'email', (select u.email::text from auth.users u where u.id = v_user),
               'joined_at', to_char(p.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
        from public.profiles p where p.id = v_user
    ),
    'settings', (
      select jsonb_build_object(
               'default_wishlist_visibility', s.default_wishlist_visibility,
               'notify_names_drawn', s.notify_names_drawn,
               'notify_someone_joins', s.notify_someone_joins,
               'notify_join_by_reminder', s.notify_join_by_reminder,
               'notify_event_reminder', s.notify_event_reminder)
        from public.user_settings s where s.user_id = v_user
    ),
    'wishlists', coalesce((
      select jsonb_agg(
               jsonb_strip_nulls(jsonb_build_object(
                 'name', w.name,
                 'kind', w.kind,
                 'visibility', w.visibility,
                 'exchange', (select x.name from public.exchanges x where x.id = w.exchange_id),
                 'deleted', w.deleted_at is not null,
                 'created_at', to_char(w.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
                 'items', coalesce((
                   select jsonb_agg(
                            jsonb_strip_nulls(jsonb_build_object(
                              'name', i.name,
                              'link', i.link,
                              'price_kobo', i.price_kobo,
                              'priority', i.priority,
                              'note', i.note,
                              'created_at', to_char(i.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')))
                            order by i.created_at, i.id)
                     from public.wishlist_items i
                    where i.wishlist_id = w.id and i.deleted_at is null), '[]'::jsonb)))
               order by w.created_at, w.id)
        from public.wishlists w
       where w.owner_id = v_user
         and (
           w.deleted_at is null
           or exists (select 1 from public.exchange_members m where m.attached_wishlist_id = w.id)
         )
    ), '[]'::jsonb),
    'exchanges', coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'name', x.name,
                 'you_organise', x.organiser_id = v_user,
                 'status', private.exchange_status(x.id),
                 'gift_day', to_char(x.gift_day, 'YYYY-MM-DD'),
                 'budget_min_kobo', x.budget_min_kobo,
                 'budget_max_kobo', x.budget_max_kobo,
                 'taking_part', x.taking_part,
                 'state', x.state,
                 'joined_at', to_char(x.joined_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
               order by x.joined_at, x.id)
        from (
          select distinct on (e.id) e.id, e.name, e.organiser_id, e.gift_day, e.budget_min_kobo, e.budget_max_kobo,
                 m.taking_part, m.state, m.joined_at
            from public.exchange_members m
            join public.exchanges e on e.id = m.exchange_id
           where m.user_id = v_user
           order by e.id, m.joined_at desc
        ) x
    ), '[]'::jsonb)
  );
end $$;

revoke execute on function public.get_data_export(uuid) from public, anon, authenticated, service_role;
grant execute on function public.get_data_export(uuid) to service_role;
