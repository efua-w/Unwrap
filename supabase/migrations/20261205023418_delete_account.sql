-- delete_account — slice 16 (GC-028 Delete account; GC-017 repairs; GCO-013, GCO-014; plan docs/tasks/slice-16.md round 2, M4; owner decisions
-- Q1, Q2, Q7, Q8, BC1, D1, D2, requirements OR-1 to OR-8). Tests written first: supabase/tests/security/520_delete_account.sql,
-- 525_delete_account_rollback.sql, 530_delete_account_no_leak.sql, 540_anonymised_reads.sql.
-- Needs 20261205023408_account_emails (E26 and the address rule) and 20261205023413_account_delete_guard (the guard) first.
--
-- WHAT THIS ADDS
--   public.get_account_deletion_preview   what the Delete sheet needs, one row per live exchange (not cancelled, not complete) the caller is in
--                                         or organises: its id (the caller's own exchange, already on their Exchanges list) and name, whether they
--                                         organise it, whether it is drawn and they take part (so a repair will be needed), whether anyone could
--                                         take over (organisers only), and the organiser's name. No address, no member id, no count, no pair.
--   public.delete_my_account(p_handovers) the deletion, ONE transaction (BC1): either everything below happens or nothing does. p_handovers is
--                                         an array of {exchange, member}, one per organised live exchange that has someone to take over; the member
--                                         id comes from get_hand_over_candidates, which the sheet already calls.
--   public.get_participants               replaced (same signature and shape): the join on auth.users becomes a LEFT join. A person who deleted
--                                         their account but is still a member of a complete or cancelled exchange has no login, and the inner join
--                                         would have dropped their row from the organiser's Participants. The address is null for them.
--
-- WHAT delete_my_account DOES, in this order (each step needs the one before):
--   1  refuses a signed-out or already anonymised caller (42501) and checks the SHAPE of p_handovers (22023 invalid_handovers).
--   2  every exchange the caller organises that is not cancelled or complete, oldest first: with a choice, public.hand_over_organiser is CALLED
--      (its own rules run: 22023 not_eligible unless the target is an active, taking-part member of THAT exchange who is not the caller);
--      without a choice and with someone who could take over, 22023 handover_required; with nobody, public.cancel_exchange is CALLED.
--      Both are called, never copied, so their locks, guards, mail and Activity stay in one place. auth.uid() is still the caller inside a
--      definer function, so they act as the caller.
--   3  this transaction's E13 and E14 are marked organiser_left_unwrap = true, so the email can say "{name} deleted their account" and the sender
--      does not have to guess (by send time the sender reads "Former member"). Same transaction-time pattern as E11 and E19.
--   4  leaves every other live exchange the caller is active in (public.leave_exchange is CALLED: after the draw it supersedes only their two draw
--      rows and tells the organiser, E16, naming only the leaver). Cancelled and complete exchanges stay as a record.
--   5  declines their pending join requests, silently (Q8, as slice 15 OC-1); cancels every unsent email addressed to them.
--   6  the address scrub (D1): unsent mail addressed to their ADDRESS (an invite sent before they had an account) is cancelled and every such row is
--      re-keyed to them with the address dropped; invite records with their own address are deleted (D2a) and so are the ones they sent in
--      exchanges that are cancelled (including by step 2) or complete (D2b). Invite records in handed-over exchanges are KEPT (D2c): the new
--      organiser reads them on Participants.
--   7  soft-deletes every list they own. Items are kept (Q13).
--   8  anonymises the profile: "Former member", no photo, anonymised_at. The row is NEVER deleted (OR-1, OR-7).
--   9  queues E26 with the address (the login is about to go, so it cannot be read live) and no user; it drops the address when it is sent.
--   10 deletes the login. The guard trigger (M3) checks the account is scrubbed; settings and sessions cascade.
-- A failure at any step raises and rolls back all of it (test 525, including a failure at the very last step).
--
-- WHY ordering: hand-over and cancel first because leave_exchange refuses an organiser; the leave before the anonymising because it reads the
-- live name only through the profile; the scrub before E26 because the scrub re-keys every row holding the address and E26 must keep it.
-- WHY the exchange id is in the preview although the plan said "no ids": the sheet needs one picker per organised exchange and has to send
-- {exchange, member} back; these are the caller's own exchanges, already known to them. Nothing about another person is in the row.
-- WHY the candidate check is fresh inside the loop and not trusted from the sheet: a person may have left since the sheet opened (Q2).

-- 1. Participants keeps the row of a person without a login ---------------------------------------------------------------------------
create or replace function public.get_participants(p_exchange uuid)
returns table (member_id uuid, display_name text, is_me boolean, is_organiser boolean, taking_part boolean, email text, has_wishlist boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, p.display_name, (m.user_id = auth.uid()), (m.user_id = e.organiser_id), m.taking_part,
         case when m.user_id = auth.uid() then null else u.email::text end,
         private.member_has_list(m.attached_wishlist_id)
  from public.exchange_members m
  join public.exchanges e on e.id = m.exchange_id
  join public.profiles p on p.id = m.user_id
  left join auth.users u on u.id = m.user_id
  where m.exchange_id = p_exchange
    and m.state = 'active'
    and e.organiser_id = auth.uid()
  order by (m.user_id = e.organiser_id) desc, m.joined_at, m.id
$$;

revoke execute on function public.get_participants(uuid) from public, anon, authenticated;
grant execute on function public.get_participants(uuid) to authenticated;

-- 2. The preview ------------------------------------------------------------------------------------------------------------------
create function public.get_account_deletion_preview()
returns table (exchange_id uuid, exchange_name text, you_organise boolean, drawn boolean, has_candidates boolean, organiser_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id,
         e.name,
         e.organiser_id = auth.uid(),
         -- WHY: "drawn" must mean the caller has a live assignment of their own, because only then does leave_exchange create a repair
         -- (a member added after the draw, or already superseded by an earlier repair, has none). Never under-claims, so no secrecy risk.
         coalesce(m.taking_part, false)
           and exists (
             select 1 from private.assignments a
              where a.exchange_id = e.id and a.superseded_at is null
                and (a.giver_member_id = m.id or a.receiver_member_id = m.id)),
         e.organiser_id = auth.uid()
           and exists (
             select 1 from public.exchange_members c
              where c.exchange_id = e.id and c.state = 'active' and c.taking_part and c.user_id <> e.organiser_id),
         op.display_name
    from public.exchanges e
    join public.profiles op on op.id = e.organiser_id
    left join public.exchange_members m on m.exchange_id = e.id and m.user_id = auth.uid() and m.state = 'active'
   where auth.uid() is not null
     and e.cancelled_at is null and e.completed_at is null
     and (m.id is not null or e.organiser_id = auth.uid())
   order by e.name, e.id
$$;

revoke execute on function public.get_account_deletion_preview() from public, anon, authenticated;
grant execute on function public.get_account_deletion_preview() to authenticated;

-- 3. The deletion -----------------------------------------------------------------------------------------------------------------
create function public.delete_my_account(p_handovers jsonb default '[]'::jsonb) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_handovers jsonb := coalesce(p_handovers, '[]'::jsonb);
  v_item jsonb;
  v_ex uuid;
  v_member uuid;
  v_seen uuid[] := '{}';
  v_pick uuid;
  r record;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  -- Locks the profile so two deletions cannot run at once; an anonymised caller (a stale token after deletion) is refused like a signed-out one.
  perform 1 from public.profiles p where p.id = v_uid and p.anonymised_at is null for update;
  if not found then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select u.email::text into v_email from auth.users u where u.id = v_uid;

  -- 1. The shape of the choices: an array of {exchange, member}, each exchange one the caller organises that is live, none twice.
  if jsonb_typeof(v_handovers) <> 'array' then
    raise exception 'invalid handovers' using errcode = '22023', hint = 'invalid_handovers';
  end if;
  for v_item in select * from jsonb_array_elements(v_handovers) loop
    begin
      v_ex := (v_item ->> 'exchange')::uuid;
      v_member := (v_item ->> 'member')::uuid;
    exception when invalid_text_representation then
      raise exception 'invalid handovers' using errcode = '22023', hint = 'invalid_handovers';
    end;
    if v_ex is null or v_member is null or v_ex = any (v_seen)
       or not exists (
         select 1 from public.exchanges x
          where x.id = v_ex and x.organiser_id = v_uid and x.cancelled_at is null and x.completed_at is null) then
      raise exception 'invalid handovers' using errcode = '22023', hint = 'invalid_handovers';
    end if;
    v_seen := v_seen || v_ex;
  end loop;

  -- 2. Everything the caller organises that is still live: hand it over, or cancel it when nobody could take over.
  for r in
    select x.id as ex_id
      from public.exchanges x
     where x.organiser_id = v_uid and x.cancelled_at is null and x.completed_at is null
     order by x.created_at, x.id
  loop
    v_pick := null;
    select (el ->> 'member')::uuid into v_pick from jsonb_array_elements(v_handovers) el where (el ->> 'exchange')::uuid = r.ex_id;
    if v_pick is not null then
      perform public.hand_over_organiser(r.ex_id, v_pick);
    elsif exists (
      select 1 from public.exchange_members c
       where c.exchange_id = r.ex_id and c.state = 'active' and c.taking_part and c.user_id <> v_uid
    ) then
      raise exception 'a new organiser is needed' using errcode = '22023', hint = 'handover_required';
    else
      perform public.cancel_exchange(r.ex_id);
    end if;
  end loop;

  -- 3. This transaction's cancel and hand-over mail says the organiser deleted their account (created_at = now() is this transaction).
  -- WHY: this marking depends on email_outbox.created_at defaulting to now() (20261117053228); changing that default to clock_timestamp()
  -- would silently stop the E13/E14 rows being marked.
  update private.email_outbox o
     set payload = o.payload || jsonb_build_object('organiser_left_unwrap', true)
   where o.sender_id = v_uid and o.template in ('E13', 'E14') and o.created_at = now()
     and o.sent_at is null and o.cancelled_at is null;

  -- 4. Leave every other live exchange (a repair mail to the organiser after the draw is leave_exchange's own).
  for r in
    select m.exchange_id as ex_id
      from public.exchange_members m
      join public.exchanges x on x.id = m.exchange_id
     where m.user_id = v_uid and m.state = 'active' and x.cancelled_at is null and x.completed_at is null
     order by x.created_at, x.id
  loop
    perform public.leave_exchange(r.ex_id);
  end loop;

  -- 5. Pending requests are declined silently (Q8); unsent mail to them is cancelled.
  update public.join_requests set status = 'declined', decided_at = now() where user_id = v_uid and status = 'pending';
  update private.email_outbox o
     set cancelled_at = now(), claimed_until = null, last_error_code = 'account_deleted'
   where o.recipient_user_id = v_uid and o.sent_at is null and o.cancelled_at is null;

  -- 6. No address of theirs survives (D1, D2).
  if coalesce(v_email, '') <> '' then
    update private.email_outbox o
       set cancelled_at = now(), claimed_until = null, last_error_code = 'account_deleted'
     where lower(o.recipient_email) = lower(v_email) and o.sent_at is null and o.cancelled_at is null;
    update private.email_outbox o
       set recipient_user_id = v_uid, recipient_email = null
     where lower(o.recipient_email) = lower(v_email);
  end if;
  delete from public.email_invites i
   where lower(i.invited_address) = lower(coalesce(v_email, ''))
      or (i.sent_by = v_uid and exists (
            select 1 from public.exchanges x
             where x.id = i.exchange_id and (x.cancelled_at is not null or x.completed_at is not null)));

  -- 7. Lists are soft-deleted, items kept (Q13).
  update public.wishlists set deleted_at = clock_timestamp() where owner_id = v_uid and deleted_at is null;

  -- 8. The profile stays, as nobody (OR-1, OR-7).
  update public.profiles set display_name = 'Former member', avatar_path = null, anonymised_at = now() where id = v_uid;

  -- 9. E26: the address only until it is sent, no exchange, no payload. After the scrub, which would have re-keyed it.
  if coalesce(v_email, '') <> '' then
    perform private.enqueue_email('E26', null, v_email, null, v_uid, null, 'deleted:' || v_uid::text);
  end if;

  -- 10. The login. The guard trigger checks the account is scrubbed; settings and sessions cascade.
  delete from auth.users where id = v_uid;
end $$;

revoke execute on function public.delete_my_account(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.delete_my_account(jsonb) to authenticated;
