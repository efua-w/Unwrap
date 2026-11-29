-- update_exchange — slice 13 (GCO-010 edit exchange; plan §13; owner decisions 2026-11-29 Q1-Q10 in
-- docs/tasks/slice-13.md; schema approved 2026-11-29).
--
-- Tests written first: supabase/tests/security/410_update_exchange.sql. Changed: 200 (details_changed
-- activity kind), 220 (E11 template, 'changes' in claim columns allowlist).
-- Needs 20261124192342_scheduled_jobs.sql first.
--
-- WHAT THIS ADDS
--   public.update_exchange          SECURITY DEFINER RPC, organiser-only. Checks the caller is the
--                                   organiser of the exchange, enforces locked-field rules after the
--                                   draw, validates all inputs, writes the update, optionally queues
--                                   E11 to every active member except the organiser, and writes a
--                                   details_changed activity event to every member (not organiser)
--                                   when a date or budget changes.
--   public.get_outbox_payload       service_role-only helper: returns email_outbox.payload for a row.
--                                   WHY separate function (not a claim_due_emails column): Postgres
--                                   blocks CREATE OR REPLACE that changes a function's return type.
--                                   The Edge Function calls this for E11 rows to get the changes JSON.
--   activity_kind.details_changed   new enum value (Q8): events when the organiser edits details.
--   email_outbox.template E11       added to the template constraint (Q5).
--
-- LOCKED-FIELD RULES (Q2, Q4, Q10): after the draw (state = drawn or event_passed), only budget
-- and gift_day may change. Name, note, join-by date/time and draw mode are locked.
-- GIFT-DAY RULE IN EVENT-PASSED (Q3): do not refuse a past gift day — editing is allowed even
-- after the gift day has passed. The join-by constraint (gift day > join-by date) still applies (Q4).
-- TIMEZONE (Q7): update organiser_tz on every edit.
-- NOTIFICATIONS (Q6): E11 has its own toggle ("Tell everyone what changed"), ticked by default.
--   p_notify controls it; it is mandatory (no unsubscribe link).
-- PAIR SECRECY (core rule): update_exchange never reads or writes assignments. The activity event
--   has no subject_user_id. The E11 payload holds only exchange_id and changes (no giver/receiver).
-- WHY no retry loop (never-do 7): date edit sets draw_blocked_reason = null so the next tick retries.

-- 1. Activity kind: details_changed ---------------------------------------------------------------
-- NOTE: a value added to an enum cannot be used in this transaction (Postgres limitation). It is
-- used in the plpgsql body below, which is not evaluated until it runs.
alter type public.activity_kind add value 'details_changed';

-- 2. E11 in the template constraint ---------------------------------------------------------------
alter table private.email_outbox drop constraint email_outbox_template_known;
alter table private.email_outbox
  add constraint email_outbox_template_known
  check (template in ('E06', 'E07', 'E08', 'E09', 'E10', 'E11', 'E12', 'E15', 'E19', 'E21', 'E23', 'E24'));

-- 3. get_outbox_payload: service_role helper for the Edge Function --------------------------------
-- WHY not in claim_due_emails: Postgres refuses CREATE OR REPLACE that changes a return type;
-- DROP FUNCTION triggers a confirmation the MCP connector cannot pass. This helper lets the Edge
-- Function read the payload for E11 rows via a separate RPC call rather than adding a column.
create function public.get_outbox_payload(p_id uuid)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select payload from private.email_outbox where id = p_id
$$;

revoke execute on function public.get_outbox_payload(uuid) from public, anon, authenticated;
grant execute on function public.get_outbox_payload(uuid) to service_role;

-- 4. update_exchange RPC --------------------------------------------------------------------------
-- WHY SECURITY DEFINER (plan §6): the function writes public.exchanges, which has no UPDATE grant.
-- WHY set search_path = '' (plan §6): every object is schema-qualified; no ambient schema injection.
create function public.update_exchange(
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
  -- WHY payload not via claim_due_emails column: see get_outbox_payload comment above.
  if coalesce(p_notify, false) and jsonb_array_length(v_changes) > 0 then
    for r in
      select m.user_id as uid, u.email as email
        from public.exchange_members m
        join auth.users u on u.id = m.user_id
       where m.exchange_id = p_exchange
         and m.state = 'active'
         and m.user_id <> v_uid       -- WHY: the organiser never gets their own notification
      order by m.joined_at, m.id
    loop
      v_email_id := private.enqueue_email('E11', r.uid, r.email, p_exchange, v_uid, null, null);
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

revoke execute on function public.update_exchange(uuid, text, text, public.exchange_budget_preset, date, public.exchange_draw_mode, time, date, text, boolean)
  from public, anon, authenticated;
grant execute on function public.update_exchange(uuid, text, text, public.exchange_budget_preset, date, public.exchange_draw_mode, time, date, text, boolean)
  to authenticated;
