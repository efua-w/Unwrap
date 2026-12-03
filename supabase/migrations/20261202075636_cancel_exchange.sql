-- cancel_exchange — slice 15 (GCO-013 Cancel exchange; GC-029 a member opening a cancelled exchange; GC-002 an invite to a cancelled
-- exchange; plan docs/tasks/slice-15.md round 2, M3; owner decisions Q5, Q7, Q12, OC-1 and the E13 spec).
-- Tests written first: supabase/tests/security/470_cancel.sql. Needs 20261202041628_exchange_writable_guard first.
--
-- WHAT THIS ADDS
--   email_outbox_template_known   gains E13 "Exchange cancelled" (the board's template code; nothing else new). The full current list
--                                 is copied forward (E06-E12, E15, E16, E19, E21, E22, E23, E24) from 20261130204551_leave_and_repairs,
--                                 so no email that already works starts failing its insert.
--   public.cancel_exchange        the organiser's Cancel exchange. 42501 signed out; P0002 unless the caller is the organiser; the row is
--                                 locked, then the cancelled / complete guard (22023, hint cancelled / complete); allowed in every other
--                                 state, before the draw, after it, when nobody else joined, and after the gift day with names never
--                                 drawn. Sets cancelled_at; cancels every UNSENT email of the exchange; settles pending join requests as
--                                 declined, silently (OC-1: no email, as slice 6 decided for a declined request); queues E13 to every
--                                 active member except the organiser (sender = the organiser, always sent, one per person); writes NO
--                                 Activity event (Q7); leaves the draw rows exactly as they were. Returns how many were told.
--   public.get_cancelled_exchange   one row (the exchange's name, the first name of the person who cancelled it, when) for an ACTIVE member
--                                 or the organiser of a cancelled exchange; no rows for anyone else and for a live exchange (Q12, OC-3).
--   public.get_my_cancelled_exchanges   the same two facts for every cancelled exchange the caller is in, for the Past list
--                                 ("Cancelled by {name}", Q5), in one call instead of one per exchange.
--   public.claim_due_emails       create or replace, the SAME return type: other_name also carries the sender's name for E13, so the
--                                 email can say "{organiser} has cancelled {exchange}".
--
-- WHY "cancelled by" is the exchange's organiser (A1): hand-over refuses a cancelled exchange, so the organiser at cancel time is the
-- organiser now and always. The canceller's first name needs a definer read because profiles is readable only by its owner (F9).
-- WHY E13 is always sent (the Notifications board: "You can't turn these off: an exchange you're in is cancelled, ..."): private.enqueue_email
-- applies a toggle only to E07, E08, E19, E21, E23 and E24, so E13 passes it without a change to that function.
-- WHY pair secrecy holds: nothing here reads the draw table. Cancelling leaves every draw row as it is, so the pairs stay unreadable
-- (the Cancel sheet says "nobody will ever see them"). E13 carries the exchange id and the organiser as sender, nothing about a pair, a
-- person's address or who else was told.
-- WHY unsent emails are cancelled before E13 is queued: every other unsent email (a reminder, a nudge, an organiser notice) would be about
-- an exchange that no longer exists; E13 is the one email left to send. Sent rows are never touched.
-- WHY get_cancelled_exchange / get_my_cancelled_exchanges return a name and a first name only: the Cancelled page and the Past row need
-- nothing more, and a member must not learn another member's address or id through them.

-- 1. The outbox gains E13 -----------------------------------------------------------------------------------------------------
alter table private.email_outbox drop constraint email_outbox_template_known;
alter table private.email_outbox
  add constraint email_outbox_template_known
  check (template in ('E06', 'E07', 'E08', 'E09', 'E10', 'E11', 'E12', 'E13', 'E15', 'E16', 'E19', 'E21', 'E22', 'E23', 'E24'));

-- 2. public.cancel_exchange (GCO-013) -------------------------------------------------------------------------------------------
create function public.cancel_exchange(p_exchange uuid)
returns table (told integer)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  e public.exchanges%rowtype;
  r record;
  v_told integer := 0;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select * into e from public.exchanges x where x.id = p_exchange and x.organiser_id = v_uid for update;
  if not found then
    raise exception 'exchange not found' using errcode = 'P0002';
  end if;
  perform private.assert_exchange_writable(e.id);

  update public.exchanges set cancelled_at = now() where id = e.id;

  update private.email_outbox o
     set cancelled_at = now(), claimed_until = null, last_error_code = 'cancelled'
   where o.exchange_id = e.id and o.sent_at is null and o.cancelled_at is null;

  update public.join_requests set status = 'declined', decided_at = now()
   where exchange_id = e.id and status = 'pending';

  for r in
    select m.user_id as uid
      from public.exchange_members m
     where m.exchange_id = e.id and m.state = 'active' and m.user_id <> e.organiser_id
     order by m.joined_at, m.id
  loop
    if private.enqueue_email('E13', r.uid, null, e.id, e.organiser_id, null,
         'cancel:' || e.id::text || ':' || r.uid::text) is not null then
      v_told := v_told + 1;
    end if;
  end loop;

  told := v_told;
  return next;
end $$;

revoke execute on function public.cancel_exchange(uuid) from public, anon, authenticated;
grant execute on function public.cancel_exchange(uuid) to authenticated;

-- 3. The two reads of a cancelled exchange --------------------------------------------------------------------------------------
-- WHY the first name is split here and not by the caller: the column is called "first", and the other reads that return a display name
-- leave the splitting to the app; this one is only ever shown as "{First} cancelled it", so it returns exactly that and no more.
create function public.get_cancelled_exchange(p_exchange uuid)
returns table (exchange_name text, cancelled_by_first text, cancelled_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select e.name, split_part(btrim(p.display_name), ' ', 1), e.cancelled_at
    from public.exchanges e
    join public.profiles p on p.id = e.organiser_id
   where e.id = p_exchange
     and e.cancelled_at is not null
     and (
       e.organiser_id = auth.uid()
       or exists (
         select 1 from public.exchange_members m
          where m.exchange_id = e.id and m.user_id = auth.uid() and m.state = 'active'
       )
     )
$$;

revoke execute on function public.get_cancelled_exchange(uuid) from public, anon, authenticated;
grant execute on function public.get_cancelled_exchange(uuid) to authenticated;

create function public.get_my_cancelled_exchanges()
returns table (exchange_id uuid, cancelled_by_first text)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, split_part(btrim(p.display_name), ' ', 1)
    from public.exchanges e
    join public.profiles p on p.id = e.organiser_id
   where e.cancelled_at is not null
     and (
       e.organiser_id = auth.uid()
       or exists (
         select 1 from public.exchange_members m
          where m.exchange_id = e.id and m.user_id = auth.uid() and m.state = 'active'
       )
     )
   order by e.cancelled_at desc, e.id
$$;

revoke execute on function public.get_my_cancelled_exchanges() from public, anon, authenticated;
grant execute on function public.get_my_cancelled_exchanges() to authenticated;

-- 4. claim_due_emails: E13 names the organiser ---------------------------------------------------------------------------------
-- Body of 20261124192342_scheduled_jobs with ONE change (marked NEW): other_name also looks up the sender for E13. The result type is
-- unchanged (test 370 pins its columns), so create or replace keeps the owner and the grant.

create or replace function public.claim_due_emails(p_limit integer default 20)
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
  budget_preset text,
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
  -- NEW 4: E23. Still open, still the date it was queued for, the person is in, has no list and still wants it.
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
  -- NEW 4: E24. Still drawn, the person is in and still wants it, the gift day has not started for them, and the date is the
  -- one it was queued for.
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
         -- NEW 1.
         case when c.template in ('E06', 'E19', 'E21', 'E24') then x.budget_preset::text end,
         case when c.template in ('E06', 'E15', 'E23') then x.join_by_at end,
         case when c.template in ('E06', 'E19', 'E21', 'E24') then x.gift_day end,
         case when c.template = 'E06' then x.note end,
         case when c.template = 'E10' then x.draw_mode::text end,
         case when c.template = 'E10' then x.draw_at end,
         -- NEW 2.
         case
           when c.template in ('E19', 'E21') then private.drawn_people_count(c.exchange_id)
           when c.template = 'E15' then cardinality(private.draw_people(c.exchange_id))
         end,
         -- NEW 3.
         case when c.template = 'E24' then private.reveal_flag(c.exchange_id, c.recipient_user_id) end
    from claimed c
    left join auth.users u on u.id = c.recipient_user_id
    left join public.profiles p on p.id = c.recipient_user_id
    left join public.user_settings s on s.user_id = c.recipient_user_id
    left join public.exchanges x on x.id = c.exchange_id
    left join public.profiles other on other.id = case
      when c.template in ('E07', 'E08') then (c.payload ->> 'subject_user_id')::uuid
      -- NEW (slice 15): E13 names the organiser who cancelled.
      when c.template in ('E06', 'E10', 'E13', 'E19') then c.sender_id
    end
   order by c.send_after, c.id;
end $$;

revoke execute on function public.claim_due_emails(integer) from public, anon, authenticated, service_role;
grant execute on function public.claim_due_emails(integer) to service_role;
