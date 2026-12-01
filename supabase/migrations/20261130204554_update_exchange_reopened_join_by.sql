-- update_exchange_reopened_join_by — slice 14 (GCO-010 tie-in, Q9: the join-by field is editable while joining is
-- reopened). Same body as 20261130081037_fix_update_exchange_validation_order, plus the lines marked NEW.
--
-- WHY a separate migration over the validated body (plan §5, not the slice 13 bugfix migrations themselves): this is
-- a new rule, not a bugfix, and the function already has three bugfix migrations behind it; this keeps each change in
-- its own file as the project's migration convention asks.
-- WHAT CHANGES: while reopened_join_by_at is in the future, p_join_by_date is no longer compared against the
-- original join_by_at for the "field locked after draw" rule; instead it edits reopened_join_by_at, under the same
-- rules reopen_joining uses (must still land before p_gift_day, checked below unconditionally; must be in the
-- future). join_by_at, draw_at and draw_mode are left exactly as they were. Every other field and check in this
-- function is unchanged.
create or replace function public.update_exchange(
  p_exchange       uuid,
  p_name           text,
  p_note           text,
  p_budget         public.exchange_budget_preset,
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

  -- NEW: while joining is reopened, the join-by field edits reopened_join_by_at instead of join_by_at.
  v_reopened := e.reopened_join_by_at is not null and e.reopened_join_by_at > now();

  if v_name is null or char_length(v_name) not between 1 and 40 then
    raise exception 'invalid name' using errcode = '22023', hint = 'name';
  end if;
  if v_note is not null and char_length(v_note) > 280 then
    raise exception 'invalid note' using errcode = '22023', hint = 'note';
  end if;
  if p_budget is null then
    raise exception 'invalid budget' using errcode = '22023', hint = 'budget';
  end if;

  if p_time_zone is null or not exists (
    select 1 from pg_catalog.pg_timezone_names where name = p_time_zone
  ) then
    raise exception 'invalid time zone' using errcode = '22023', hint = 'time_zone';
  end if;

  -- After the draw (drawn or event_passed), only name, join-by and draw-mode are locked.
  -- WHY join-by is NOT locked while reopened (NEW): the organiser is meant to be able to move the new join-by date
  -- from this same screen (Q9), the same way reopen_joining sets it in the first place.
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

  -- NEW: the reopened join-by must stay in the future, under the same rule reopen_joining enforces, whatever the
  -- exchange's state (it is 'drawn' while reopened, not 'open' or 'joining_closed').
  if v_reopened then
    if v_join_by <= now() then
      raise exception 'invalid join-by' using errcode = '22023', hint = 'join_by';
    end if;
  elsif v_state in ('open', 'joining_closed') then
    if v_join_by <= now() then
      raise exception 'invalid join-by' using errcode = '22023', hint = 'join_by';
    end if;
  end if;

  if p_budget <> e.budget_preset then
    v_changes := v_changes || jsonb_build_array(
      jsonb_build_object('field', 'budget', 'was', e.budget_preset::text, 'now', p_budget::text)
    );
    v_date_changed := true;
  end if;
  if p_gift_day <> e.gift_day then
    v_changes := v_changes || jsonb_build_array(
      jsonb_build_object('field', 'gift_day', 'was', e.gift_day::text, 'now', p_gift_day::text)
    );
    v_date_changed := true;
  end if;
  -- NEW: while reopened, a changed join-by compares against reopened_join_by_at, not join_by_at.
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
         budget_preset = p_budget,
         -- NEW: while reopened, write the new date to reopened_join_by_at and leave join_by_at and draw_at as they
         -- were; otherwise behave exactly as before.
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

  -- WHY gated on p_notify: a silent save must not surface activity events or E11 emails to members.
  -- WHY recipient_email = null: members are registered users; passing both violates one_recipient constraint.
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

revoke execute on function public.update_exchange(uuid, text, text, public.exchange_budget_preset, date, public.exchange_draw_mode, time, date, text, boolean)
  from public, anon, authenticated;
grant execute on function public.update_exchange(uuid, text, text, public.exchange_budget_preset, date, public.exchange_draw_mode, time, date, text, boolean)
  to authenticated;
