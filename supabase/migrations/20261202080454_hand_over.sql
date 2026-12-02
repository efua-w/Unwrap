-- hand_over — slice 15 (GCO-014 Hand over organising; GC-007 Activity; plan docs/tasks/slice-15.md round 2, M4; owner decisions Q4, Q6, C1,
-- OC-2 and the E14 spec). Tests written first: supabase/tests/security/480_hand_over.sql.
-- Needs 20261202041628_exchange_writable_guard, 20261202042122_activity_kinds_slice15 and 20261202075636_cancel_exchange first.
--
-- WHAT THIS ADDS
--   email_outbox_template_known        gains E14 "You're now the organiser" (the full list from the cancel migration, plus E14).
--   activity_events_subject_matches_kind  replaced: a subject now belongs to member_joined, join_requested AND organiser_changed (the
--                                      new organiser, so the feed can say "{name} is now the organiser"); every other kind, became_organiser
--                                      included, still has none. No existing row can break it: no organiser_changed row exists yet.
--   public.get_hand_over_candidates    the organiser's picker: active members who take part, except the caller. NAMES ONLY (C1, CLAUDE.md:
--                                      an address is shown on Participants and nowhere else). No rows for anyone else or for a cancelled or
--                                      complete exchange.
--   public.hand_over_organiser         42501 signed out; P0002 unless the caller is the organiser (p_member is only the TARGET; who acts is
--                                      auth.uid() = organiser_id); the row is locked, then the cancelled / complete guard; 22023 not_eligible
--                                      unless the target is an active, taking-part member of THIS exchange other than the caller. Sets
--                                      organiser_id and nothing else of the exchange: the approval setting, zone, dates, exclusions and join
--                                      requests stay on the exchange, so they move with the role (Q4). An old organiser who takes part stays
--                                      in; one who only organised is set to left and every unsent email to them is cancelled. The old
--                                      organiser's unsent organiser-only emails (E08, E15, E16) are cancelled and nothing is re-queued (OC-2).
--                                      Activity: became_organiser to the new organiser; organiser_changed (subject = the new organiser) to
--                                      every other active member and to the old organiser (Q6). E14 to the new organiser, the old organiser
--                                      as sender. Returns whether the old organiser left.
--   public.claim_due_emails            create or replace, the SAME return type: other_name also carries the sender's name for E14.
--
-- WHY the new organiser gains no access to the draw (R1): the draw rows are never read or written here. A role change moves only the
-- organiser's own reads (participants, requests, exclusions, repair status, invite link), which all key off exchanges.organiser_id live;
-- the new organiser's own draw read stays the one narrow function every member has, and the old organiser keeps theirs if they take part.
-- WHY E14 carries next_step in its payload (the slice 14 item 136 trap): "What's next" needs the draw facts and the wishlist count, which the
-- claim does not return. They are computed here, where the data is to hand, and stored with the row: drawn, draw_mode, draw_at (only for
-- "draw at join-by"), wishlists_in and wishlists_of. Facts only: nothing about who gives to whom, no address. The sender renders them.
-- WHY the dedupe key includes the moment: the role can be passed on, and back; each hand-over to the same person is a new fact.
-- WHY p_member is a member id and not a person id: the same convention as remove_member and the draw (core rule: person ids are not
-- passed around to say who gives to whom); the picker returns member ids for exactly this call.

-- 1. The outbox gains E14 ------------------------------------------------------------------------------------------------------
alter table private.email_outbox drop constraint email_outbox_template_known;
alter table private.email_outbox
  add constraint email_outbox_template_known
  check (template in ('E06', 'E07', 'E08', 'E09', 'E10', 'E11', 'E12', 'E13', 'E14', 'E15', 'E16', 'E19', 'E21', 'E22', 'E23', 'E24'));

-- 2. Activity: organiser_changed carries a subject --------------------------------------------------------------------------------
alter table public.activity_events drop constraint activity_events_subject_matches_kind;
alter table public.activity_events
  add constraint activity_events_subject_matches_kind
  check ((kind in ('member_joined', 'join_requested', 'organiser_changed')) = (subject_user_id is not null));

-- 3. The picker ----------------------------------------------------------------------------------------------------------------
create function public.get_hand_over_candidates(p_exchange uuid)
returns table (member_id uuid, display_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, p.display_name
    from public.exchanges e
    join public.exchange_members m on m.exchange_id = e.id
    join public.profiles p on p.id = m.user_id
   where e.id = p_exchange
     and e.organiser_id = auth.uid()
     and e.cancelled_at is null and e.completed_at is null
     and m.state = 'active' and m.taking_part and m.user_id <> e.organiser_id
   order by m.joined_at, m.id
$$;

revoke execute on function public.get_hand_over_candidates(uuid) from public, anon, authenticated;
grant execute on function public.get_hand_over_candidates(uuid) to authenticated;

-- 4. The hand-over ---------------------------------------------------------------------------------------------------------------
create function public.hand_over_organiser(p_exchange uuid, p_member uuid)
returns table (left_exchange boolean)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  e public.exchanges%rowtype;
  t public.exchange_members%rowtype;
  v_old_takes_part boolean;
  v_in integer;
  v_of integer;
  v_email_id uuid;
  r record;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select * into e from public.exchanges x where x.id = p_exchange and x.organiser_id = v_uid for update;
  if not found then
    raise exception 'exchange not found' using errcode = 'P0002';
  end if;
  perform private.assert_exchange_writable(e.id);

  select * into t
    from public.exchange_members m
   where m.id = p_member and m.exchange_id = e.id and m.state = 'active' and m.taking_part and m.user_id <> v_uid;
  if not found then
    raise exception 'not eligible' using errcode = '22023', hint = 'not_eligible';
  end if;

  select coalesce(bool_or(m.taking_part), false) into v_old_takes_part
    from public.exchange_members m
   where m.exchange_id = e.id and m.user_id = v_uid and m.state = 'active';

  update public.exchanges set organiser_id = t.user_id where id = e.id;

  -- OC-2: what was queued for the old organiser as organiser (a join request, a blocked draw, a repair) is no longer theirs to act on.
  update private.email_outbox o
     set cancelled_at = now(), claimed_until = null, last_error_code = 'handed_over'
   where o.recipient_user_id = v_uid and o.exchange_id = e.id and o.template in ('E08', 'E15', 'E16')
     and o.sent_at is null and o.cancelled_at is null;

  if not v_old_takes_part then
    update public.exchange_members set state = 'left', left_at = now()
     where exchange_id = e.id and user_id = v_uid and state = 'active';
    perform private.cancel_pending_emails(v_uid, e.id);
  end if;

  perform private.add_activity_event(t.user_id, e.id, 'became_organiser', null);
  for r in
    select x.uid
      from (
        select m.user_id as uid, m.joined_at as joined, m.id as mid
          from public.exchange_members m
         where m.exchange_id = e.id and m.state = 'active' and m.user_id <> t.user_id
        union
        select v_uid, now(), null::uuid
         where not exists (
           select 1 from public.exchange_members m
            where m.exchange_id = e.id and m.user_id = v_uid and m.state = 'active')
      ) x
     order by x.joined, x.mid
  loop
    perform private.add_activity_event(r.uid, e.id, 'organiser_changed', t.user_id);
  end loop;

  select count(*) filter (where private.member_has_list(m.attached_wishlist_id))::integer, count(*)::integer
    into v_in, v_of
    from public.exchange_members m
   where m.exchange_id = e.id and m.state = 'active' and m.taking_part;

  v_email_id := private.enqueue_email('E14', t.user_id, null, e.id, v_uid, null,
    'organiser:' || e.id::text || ':' || t.user_id::text || ':' || (extract(epoch from clock_timestamp()) * 1000000)::bigint::text);
  if v_email_id is not null then
    update private.email_outbox
       set payload = payload || jsonb_build_object('next_step', jsonb_strip_nulls(jsonb_build_object(
             'drawn', private.exchange_drawn_at(e.id) is not null,
             'draw_mode', e.draw_mode,
             'draw_at', e.draw_at,
             'wishlists_in', v_in,
             'wishlists_of', v_of)))
     where id = v_email_id;
  end if;

  left_exchange := not v_old_takes_part;
  return next;
end $$;

revoke execute on function public.hand_over_organiser(uuid, uuid) from public, anon, authenticated;
grant execute on function public.hand_over_organiser(uuid, uuid) to authenticated;

-- 5. claim_due_emails: E14 names who handed over ---------------------------------------------------------------------------------
-- Body of 20261202075636_cancel_exchange (itself the body of 20261124192342_scheduled_jobs) with ONE change (marked NEW): other_name also
-- looks up the sender for E14. The result type is unchanged (test 370 pins its columns).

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
      -- NEW (slice 15): E14 names who handed over.
      when c.template in ('E06', 'E10', 'E13', 'E14', 'E19') then c.sender_id
    end
   order by c.send_after, c.id;
end $$;

revoke execute on function public.claim_due_emails(integer) from public, anon, authenticated, service_role;
grant execute on function public.claim_due_emails(integer) to service_role;
