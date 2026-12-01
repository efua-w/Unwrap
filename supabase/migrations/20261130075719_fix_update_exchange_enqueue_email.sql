-- fix_update_exchange_enqueue_email — slice 13 bugfix (GCO-010).
--
-- Bug: private.enqueue_email was called with both p_recipient_user (uid) and p_recipient_email
-- (from auth.users join), violating the email_outbox_one_recipient CHECK constraint
-- ((recipient_user_id IS NULL) <> (recipient_email IS NULL)). Active members are registered
-- users, so only p_recipient_user is needed; p_recipient_email must be null.
-- Found when running 410_update_exchange.sql: test 16 (gift-day change, notify=true) raised 23514.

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
  -- Auth check
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  -- Lock the exchange row and verify organiser (P0002 for missing, cancelled, or wrong caller — no
  -- confirmation that the exchange exists for non-organisers).
  select * into e from public.exchanges x where x.id = p_exchange for update;
  if not found or e.organiser_id <> v_uid then
    raise exception 'exchange not found' using errcode = 'P0002';
  end if;

  -- Derive state.
  v_state := private.exchange_status(p_exchange);

  -- Refuse complete and cancelled.
  if v_state in ('cancelled', 'complete') then
    raise exception 'exchange is not editable' using errcode = '22023', hint = 'closed';
  end if;

  -- Validate name and note (always editable).
  if v_name is null or char_length(v_name) not between 1 and 40 then
    raise exception 'invalid name' using errcode = '22023', hint = 'name';
  end if;
  if v_note is not null and char_length(v_note) > 280 then
    raise exception 'invalid note' using errcode = '22023', hint = 'note';
  end if;
  if p_budget is null then
    raise exception 'invalid budget' using errcode = '22023', hint = 'budget';
  end if;

  -- Validate time zone (Q7: store the caller's current zone).
  if p_time_zone is null or not exists (
    select 1 from pg_catalog.pg_timezone_names where name = p_time_zone
  ) then
    raise exception 'invalid time zone' using errcode = '22023', hint = 'time_zone';
  end if;

  -- After the draw (drawn or event_passed), only budget and gift_day are editable.
  -- WHY compare join-by dates (not timestamps): the user can only pick a date; the time and zone
  -- are stored separately and may not be what they typed.
  if v_state in ('drawn', 'event_passed') then
    if v_name <> btrim(coalesce(e.name, '')) then
      raise exception 'field locked after draw' using errcode = '22023', hint = 'locked';
    end if;
    if v_note is distinct from e.note then
      raise exception 'field locked after draw' using errcode = '22023', hint = 'locked';
    end if;
    if p_draw_mode <> e.draw_mode then
      raise exception 'field locked after draw' using errcode = '22023', hint = 'locked';
    end if;
    -- WHY compare the date portion only: the stored join_by_at is a timestamptz; the caller only
    -- supplies a date. If the date is the same, the field is not locked, even if the time differs.
    if p_join_by_date <> (e.join_by_at at time zone e.organiser_tz)::date then
      raise exception 'field locked after draw' using errcode = '22023', hint = 'locked';
    end if;
  end if;

  -- Validate gift day: must be strictly after join-by date (Q4, always applies).
  if p_gift_day is null then
    raise exception 'invalid gift day' using errcode = '22023', hint = 'event';
  end if;
  if p_join_by_date is null then
    raise exception 'invalid join-by' using errcode = '22023', hint = 'join_by';
  end if;
  if p_join_by_date >= p_gift_day then
    raise exception 'join-by day not before gift day' using errcode = '22023', hint = 'join_by';
  end if;

  -- Validate gift day not in the past — only when the exchange is not already in event_passed state
  -- (Q3: allow editing in event_passed even though the gift day has passed).
  if v_state <> 'event_passed' then
    if p_gift_day < (now() at time zone p_time_zone)::date then
      raise exception 'gift day in the past' using errcode = '22023', hint = 'event';
    end if;
  end if;

  -- Compute the new join_by_at and draw_at timestamps.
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

  -- Validate join-by in the future — only before the draw (after the draw, joining has closed, so
  -- the join-by moment is already in the past by definition).
  if v_state in ('open', 'joining_closed') then
    if v_join_by <= now() then
      raise exception 'invalid join-by' using errcode = '22023', hint = 'join_by';
    end if;
  end if;

  -- Collect what changed, for the E11 email and the activity event.
  -- WHY only budget and gift_day tracked for E11: join-by is locked after draw, and the email board
  -- (Email-E11) shows only Budget and Gift day as example change fields.
  -- Join-by is tracked separately to clear the blocked reason.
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
  -- Join-by or draw-time changed (detected by comparing the computed timestamp).
  if v_join_by is distinct from e.join_by_at then
    v_date_changed := true;
  end if;

  -- Write the update.
  update public.exchanges
     set name        = v_name,
         note        = v_note,
         budget_preset = p_budget,
         join_by_at  = v_join_by,
         draw_mode   = p_draw_mode,
         draw_at     = v_draw_at,
         gift_day    = p_gift_day,
         organiser_tz = p_time_zone,
         -- WHY clear: the date edit in slice 13 clears the blocked reason so the next tick retries
         -- (scheduled_jobs.sql line 38, GCO-011 AC-13).
         draw_blocked_reason = case when v_date_changed then null else draw_blocked_reason end,
         updated_at  = now()
   where id = p_exchange;

  -- If a date or budget changed, cancel reminders that are no longer valid (E23 for old join-by,
  -- E24 for old gift day). The existing claim already cancels them on the for_at mismatch check,
  -- but cancelling here too means they never get sent even if claimed before this update.
  if v_date_changed then
    update private.email_outbox o
       set cancelled_at = now(), claimed_until = null, last_error_code = 'date_changed'
     where o.exchange_id = p_exchange
       and o.template in ('E23', 'E24')
       and o.sent_at is null
       and o.cancelled_at is null;
  end if;

  -- Queue E11 to each active member except the organiser, with the changes in the payload.
  -- WHY payload not via claim_due_emails column: see get_outbox_payload comment in the base migration.
  -- WHY recipient_email = null: members are registered users; use their user_id only. Passing both
  -- would violate the email_outbox_one_recipient constraint (recipient_user_id IS NULL) <> (recipient_email IS NULL).
  if coalesce(p_notify, false) and jsonb_array_length(v_changes) > 0 then
    for r in
      select m.user_id as uid
        from public.exchange_members m
       where m.exchange_id = p_exchange
         and m.state = 'active'
         and m.user_id <> v_uid       -- WHY: the organiser never gets their own notification
      order by m.joined_at, m.id
    loop
      v_email_id := private.enqueue_email('E11', r.uid, null, p_exchange, v_uid, null, null);
      if v_email_id is not null then
        update private.email_outbox
           set payload = jsonb_build_object('exchange_id', p_exchange, 'changes', v_changes)
         where id = v_email_id;
      end if;
    end loop;
  end if;

  -- Write a details_changed activity event to each active member (not the organiser).
  -- WHY no subject_user_id (pair secrecy): the event announces an organiser action, not a person.
  if v_date_changed then
    for r in
      select m.user_id as uid
        from public.exchange_members m
       where m.exchange_id = p_exchange
         and m.state = 'active'
         and m.user_id <> v_uid
      order by m.joined_at, m.id
    loop
      perform private.add_activity_event(r.uid, p_exchange, 'details_changed', null);
    end loop;
  end if;
end $$;
