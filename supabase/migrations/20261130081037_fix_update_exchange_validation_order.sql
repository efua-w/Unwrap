-- fix_update_exchange_validation_order — slice 13 bugfix (GCO-010).
--
-- Bug: gift-day-in-past check came after join-by-not-before-gift-day check. When both conditions
-- are true (e.g. join_by=current_date+10, gift_day=current_date-1), the join_by check fires first
-- and returns hint='join_by'. Test 8 expects hint='event' because gift day is the primary error.
-- Fix: move the gift-day-in-past check before the join-by >= gift-day check, so a past gift day
-- always returns 'event' even when join_by would also be invalid.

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
  -- WHY note is NOT locked: AC-3/4 lists only name, join-by and draw-mode as locked after draw.
  if v_state in ('drawn', 'event_passed') then
    if v_name <> btrim(coalesce(e.name, '')) then
      raise exception 'field locked after draw' using errcode = '22023', hint = 'locked';
    end if;
    if p_draw_mode <> e.draw_mode then
      raise exception 'field locked after draw' using errcode = '22023', hint = 'locked';
    end if;
    if p_join_by_date <> (e.join_by_at at time zone e.organiser_tz)::date then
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

  if v_state in ('open', 'joining_closed') then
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
  if v_join_by is distinct from e.join_by_at then
    v_date_changed := true;
  end if;

  update public.exchanges
     set name        = v_name,
         note        = v_note,
         budget_preset = p_budget,
         join_by_at  = v_join_by,
         draw_mode   = p_draw_mode,
         draw_at     = v_draw_at,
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
