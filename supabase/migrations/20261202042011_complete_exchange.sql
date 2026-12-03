-- complete_exchange — slice 15 (GCO-015 Mark as complete, GC-007 Activity "exchange_completed"; plan docs/tasks/slice-15.md round 2,
-- M2; owner decision OC-4: completing is allowed while a repair is still pending, the same as the automatic close).
-- Tests written first: supabase/tests/security/460_complete.sql. Needs 20261202041628_exchange_writable_guard first.
--
-- WHAT THIS ADDS
--   private.complete_exchange   the ONE completion, called by both the organiser's button and the scheduled job. The caller holds
--                               the exchange row lock. Returns true when it completed the exchange; false (writing nothing) when
--                               it is already complete, cancelled, or was never drawn. Sets completed_at, writes one
--                               exchange_completed Activity event to every ACTIVE member (no subject), and cancels every unsent
--                               email of the exchange (sent rows stay).
--   public.complete_exchange    the organiser's Mark as complete. 42501 signed out; P0002 unless the caller is the organiser;
--                               the row is locked, then the cancelled / complete guard (22023, hint cancelled / complete); 22023
--                               not_passed until the END of the gift day in the organiser's own zone; 22023 not_drawn when names
--                               were never drawn; then private.complete_exchange. Returns nothing.
--   private.tick                create or replace: block 3 (automatic completion) now calls private.complete_exchange. Every other
--                               block is the body of 20261130204551_leave_and_repairs, untouched.
--
-- WHY one shared function (plan F8 and R5): the button and the job must do exactly the same writes, so a later change cannot make
-- one cancel the unsent emails and the other not. WHY unsent emails are cancelled on completion: nothing sent after the exchange is
-- over may refer to it (a reminder, a nudge, a repair notice); only emails already sent remain.
-- WHY "drawn" is read through private.exchange_drawn_at and not from the draw table: the same rule test 220 applies to the email
-- senders, so completion can never turn into a read of who gives to whom. It returns a moment, nothing else.
-- WHY the boundary is (gift day + 1) at 00:00 in the organiser's zone: it is private.exchange_status's own definition of
-- event_passed, so the button appears exactly when the status says the gift day is over (R3).
-- WHY no pair, no address leaves: the function returns nothing, writes Activity events without a subject, and sends no email.

-- 1. The shared completion ---------------------------------------------------------------------------------------------------
create function private.complete_exchange(p_exchange uuid) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.exchanges%rowtype;
  mem record;
begin
  select * into e from public.exchanges x where x.id = p_exchange;
  if not found or e.completed_at is not null or e.cancelled_at is not null then
    return false;
  end if;
  if private.exchange_drawn_at(e.id) is null then
    return false;
  end if;

  update public.exchanges set completed_at = now() where id = e.id;
  for mem in
    select mm.user_id as uid
      from public.exchange_members mm
     where mm.exchange_id = e.id and mm.state = 'active'
     order by mm.joined_at, mm.id
  loop
    perform private.add_activity_event(mem.uid, e.id, 'exchange_completed', null);
  end loop;

  update private.email_outbox o
     set cancelled_at = now(), claimed_until = null, last_error_code = 'completed'
   where o.exchange_id = e.id and o.sent_at is null and o.cancelled_at is null;

  return true;
end $$;

revoke execute on function private.complete_exchange(uuid) from public, anon, authenticated, service_role;

-- 2. The organiser's Mark as complete ----------------------------------------------------------------------------------------
create function public.complete_exchange(p_exchange uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  e public.exchanges%rowtype;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select * into e from public.exchanges x where x.id = p_exchange and x.organiser_id = v_uid for update;
  if not found then
    raise exception 'exchange not found' using errcode = 'P0002';
  end if;
  perform private.assert_exchange_writable(e.id);

  if now() < ((e.gift_day + 1)::timestamp at time zone e.organiser_tz) then
    raise exception 'the gift day has not ended' using errcode = '22023', hint = 'not_passed';
  end if;
  if private.exchange_drawn_at(e.id) is null then
    raise exception 'names were never drawn' using errcode = '22023', hint = 'not_drawn';
  end if;

  if not private.complete_exchange(e.id) then
    raise exception 'exchange complete' using errcode = '22023', hint = 'complete';
  end if;
end $$;

revoke execute on function public.complete_exchange(uuid) from public, anon, authenticated;
grant execute on function public.complete_exchange(uuid) to authenticated;

-- 3. tick: block 3 calls the shared completion ---------------------------------------------------------------------------------
-- Body of 20261130204551_leave_and_repairs, with ONE change, inside block 3 (marked NEW): the inner update, the member loop and the
-- count are replaced by a call to private.complete_exchange, so the automatic close writes exactly what the button writes. The
-- unused variable "mem" is dropped with the loop it served. Nothing else differs.

create or replace function private.tick()
returns table (ran boolean, drawn integer, blocked integer, reminders integer, completed integer)
language plpgsql
security definer
set search_path = ''
set statement_timeout = '50s'
as $$
#variable_conflict use_column
declare
  v_drawn integer := 0;
  v_blocked integer := 0;
  v_reminders integer := 0;
  v_completed integer := 0;
  e public.exchanges%rowtype;
  d record;
  r record;
  v_id uuid;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('unwrap:tick', 0)) then
    ran := false;
    drawn := 0;
    blocked := 0;
    reminders := 0;
    completed := 0;
    return next;
    return;
  end if;

  -- 1. The scheduled draw.
  for r in
    select x.id
      from public.exchanges x
     where x.draw_mode = 'at_join_by' and x.draw_round = 0 and x.draw_blocked_reason is null
       and x.cancelled_at is null and x.completed_at is null
       and x.join_by_at <= now()
       and private.exchange_status(x.id) = 'joining_closed'
     order by x.join_by_at, x.id
     limit 20
  loop
    begin
      select * into e from public.exchanges x where x.id = r.id for update skip locked;
      if not found then
        continue;
      end if;
      if e.draw_mode <> 'at_join_by' or e.draw_round <> 0 or e.draw_blocked_reason is not null
         or private.exchange_status(e.id) <> 'joining_closed' then
        continue;
      end if;

      select * into d from private.run_draw(e.id);
      if d.outcome = 'drawn' then
        v_drawn := v_drawn + 1;
      elsif d.outcome in ('few', 'exclusions') then
        update public.exchanges set draw_blocked_reason = d.outcome where id = e.id;
        perform private.enqueue_email('E15', e.organiser_id, null, e.id, null, null,
          'blocked:' || e.id::text || ':' || (extract(epoch from e.join_by_at))::bigint::text);
        v_blocked := v_blocked + 1;
      end if;
    exception when others then
      raise warning 'tick: draw failed for exchange % (sqlstate %)', r.id, sqlstate;
    end;
  end loop;

  -- NEW 1b. A re-draw at a reopened join-by (GCO-007, GC-013), at_join_by exchanges only (Q8).
  for r in
    select x.id
      from public.exchanges x
     where x.draw_mode = 'at_join_by' and x.cancelled_at is null and x.completed_at is null
       and x.reopened_join_by_at is not null and x.reopened_join_by_at <= now()
       and exists (select 1 from private.assignments a where a.exchange_id = x.id and a.superseded_at is null)
       and not exists (
         select 1 from private.assignments a
          where a.exchange_id = x.id and a.kind = 'full' and a.created_at >= x.reopened_join_by_at
       )
     order by x.reopened_join_by_at, x.id
     limit 20
  loop
    begin
      select * into e from public.exchanges x where x.id = r.id for update skip locked;
      if not found or e.draw_mode <> 'at_join_by' or e.reopened_join_by_at is null or e.reopened_join_by_at > now() then
        continue;
      end if;
      if exists (
        select 1 from private.assignments a
         where a.exchange_id = e.id and a.kind = 'full' and a.created_at >= e.reopened_join_by_at
      ) then
        continue;
      end if;

      select * into d from private.run_redraw(e.id);
      if d.outcome = 'drawn' then
        v_drawn := v_drawn + 1;
      elsif d.outcome in ('few', 'exclusions') then
        update public.exchanges set draw_blocked_reason = 'few' where id = e.id;
        perform private.enqueue_email('E15', e.organiser_id, null, e.id, null, null,
          'blocked-reopen:' || e.id::text || ':' || (extract(epoch from e.reopened_join_by_at))::bigint::text);
        v_blocked := v_blocked + 1;
      end if;
    exception when others then
      raise warning 'tick: reopen redraw failed for exchange % (sqlstate %)', r.id, sqlstate;
    end;
  end loop;

  -- 2a. Join-by reminders.
  for r in
    select m.user_id as uid, x.id as ex, b.by_at as by_at,
           'joinby:' || x.id::text || ':' || m.user_id::text || ':' || (extract(epoch from b.by_at))::bigint::text as dedupe
      from public.exchanges x
      cross join lateral (
        select greatest(x.join_by_at, coalesce(x.reopened_join_by_at, x.join_by_at)) as by_at
      ) b
      join public.exchange_members m on m.exchange_id = x.id and m.state = 'active' and m.taking_part
      join public.profiles p on p.id = m.user_id and p.anonymised_at is null
      left join public.user_settings s on s.user_id = m.user_id
     where x.cancelled_at is null and x.completed_at is null
       and x.join_by_at <= now() + interval '24 hours'
       and now() >= b.by_at - interval '24 hours' and now() < b.by_at
       and m.joined_at <= b.by_at - interval '24 hours'
       and coalesce(s.notify_join_by_reminder, true)
       and not private.member_has_list(m.attached_wishlist_id)
       and private.exchange_status(x.id) = 'open'
       and not exists (
         select 1 from private.email_outbox o
          where o.dedupe_key = 'joinby:' || x.id::text || ':' || m.user_id::text || ':' || (extract(epoch from b.by_at))::bigint::text
       )
       and not exists (
         select 1 from private.email_outbox o
          where o.template = 'E23' and o.exchange_id = x.id and o.recipient_user_id = m.user_id
            and o.sent_at is not null and o.for_at > b.by_at
       )
     order by b.by_at, x.id, m.joined_at, m.id
     limit 500
  loop
    begin
      v_id := private.enqueue_email('E23', r.uid, null, r.ex, null, null, r.dedupe);
      if v_id is not null then
        update private.email_outbox set for_at = r.by_at where id = v_id;
        perform private.add_activity_event(r.uid, r.ex, 'join_by_reminder', null);
        v_reminders := v_reminders + 1;
      end if;
    exception when others then
      raise warning 'tick: reminder failed for exchange % (sqlstate %)', r.ex, sqlstate;
    end;
  end loop;

  -- 2b. Event reminders, with what is left of the 500.
  for r in
    select m.user_id as uid, x.id as ex, w.closes_at as for_at,
           'event:' || x.id::text || ':' || m.user_id::text || ':' || (extract(epoch from w.closes_at))::bigint::text as dedupe
      from public.exchanges x
      join public.exchange_members m on m.exchange_id = x.id and m.state = 'active' and m.taking_part
      join public.profiles p on p.id = m.user_id and p.anonymised_at is null
      left join public.user_settings s on s.user_id = m.user_id
      cross join lateral private.reminder_window(x.gift_day, coalesce(s.timezone, x.organiser_tz, 'Africa/Lagos')) w
     where x.cancelled_at is null and x.completed_at is null
       and x.gift_day between (now() at time zone 'UTC')::date - 1 and (now() at time zone 'UTC')::date + 2
       and now() >= w.opens_at and now() < w.closes_at
       and coalesce(s.notify_event_reminder, true)
       and private.exchange_status(x.id) = 'drawn'
       and not exists (
         select 1 from private.email_outbox o
          where o.dedupe_key = 'event:' || x.id::text || ':' || m.user_id::text || ':' || (extract(epoch from w.closes_at))::bigint::text
       )
       and not exists (
         select 1 from private.email_outbox o
          where o.template = 'E24' and o.exchange_id = x.id and o.recipient_user_id = m.user_id
            and o.sent_at is not null and o.for_at > w.closes_at
       )
     order by w.opens_at, x.id, m.joined_at, m.id
     limit greatest(500 - v_reminders, 0)
  loop
    begin
      v_id := private.enqueue_email('E24', r.uid, null, r.ex, null, null, r.dedupe);
      if v_id is not null then
        update private.email_outbox set for_at = r.for_at where id = v_id;
        perform private.add_activity_event(r.uid, r.ex, 'event_reminder', null);
        v_reminders := v_reminders + 1;
      end if;
    exception when others then
      raise warning 'tick: reminder failed for exchange % (sqlstate %)', r.ex, sqlstate;
    end;
  end loop;

  -- 3. Automatic completion.
  for r in
    select x.id
      from public.exchanges x
     where x.completed_at is null and x.cancelled_at is null
       and x.gift_day <= (now() at time zone 'UTC')::date - 6
       and now() >= ((x.gift_day + 8)::timestamp at time zone x.organiser_tz)
       and exists (select 1 from private.assignments a where a.exchange_id = x.id and a.superseded_at is null)
     order by x.gift_day, x.id
     limit 100
  loop
    begin
      select * into e from public.exchanges x where x.id = r.id for update skip locked;
      if not found or e.completed_at is not null or e.cancelled_at is not null then
        continue;
      end if;
      -- NEW (slice 15): the shared completion (events, unsent emails cancelled); false means nothing was completed.
      if private.complete_exchange(e.id) then
        v_completed := v_completed + 1;
      end if;
    exception when others then
      raise warning 'tick: completion failed for exchange % (sqlstate %)', r.id, sqlstate;
    end;
  end loop;

  ran := true;
  drawn := v_drawn;
  blocked := v_blocked;
  reminders := v_reminders;
  completed := v_completed;
  return next;
end $$;

revoke execute on function private.tick() from public, anon, authenticated, service_role;
