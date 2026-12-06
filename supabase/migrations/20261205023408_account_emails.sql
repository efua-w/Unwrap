-- account_emails — slice 16 (GC-027 Privacy "Request a copy of my data", E25; GC-028 E26; plan docs/tasks/slice-16.md round 2, M2;
-- owner decisions Q3, Q10, Q11, D1). Tests written first: supabase/tests/security/510_data_export.sql.
--
-- WHAT THIS ADDS
--   email_outbox_template_known     gains E25 "Your data is ready" and E26 "Account deleted". The full current list is copied forward from
--                                   20261202080454_hand_over (E06-E16, E19, E21-E24), so no email that already works starts failing its insert.
--   public.request_data_export      the Privacy page's "Email me my data". 42501 signed out; at most 3 requests in 24 hours (P0429, hint
--                                   export_limit, on the 4th; a refused request rolls its count back); queues ONE E25 to the caller. The queued
--                                   row carries no personal data at all: the file is built when the sender claims it (get_data_export).
--   public.get_data_export_allowance  how many requests the caller has left today, 3 to 0, so the page can show "You've asked 3 times today" on
--                                   load without spending a request. Read-only.
--   public.get_data_export          SERVICE ROLE ONLY. Builds the file for a CLAIMED, unsent, uncancelled E25 row and only for that row's own
--                                   person (P0002 otherwise). Contents (Q10): profile name, settings, the person's lists (live, ideas, and deleted
--                                   ones still attached to an exchange) with their live items, and the exchanges they are in. NEVER: an
--                                   assignment, a recipient, a giver, a got-it mark, any address, any other person's name, any id. Timestamps are ISO
--                                   8601 UTC and the person's time zone is stated once (Q11).
--   email_outbox_drop_e26_address   BEFORE UPDATE trigger: the moment an E26 is sent or cancelled, by ANY path, its address is dropped and the row
--                                   is re-keyed to the (anonymised) person who sent it to themselves.
--
-- WHY the E26 rule is a trigger and not an extension of mark_email_result (the plan's wording): an E26 can also be cancelled by
-- claim_due_emails' give-up step (5 failed attempts) and by cancel_pending_emails, neither of which goes through mark_email_result. One
-- trigger covers every path without replacing three large functions (slice 14 R5: copied bodies drift). It satisfies D1 the same way.
-- WHY E26 is queued with recipient_email and no recipient_user_id: by the time it is sent the login is gone, so the address cannot be read live
-- from auth.users; the outbox row is the only place it can live until it sends. The existing claim already uses recipient_email when there is
-- no user, and email_outbox_one_recipient needs one of the two, which is why the sent row is re-keyed to the anonymised profile.
-- WHY the export is of "the row's own person": get_data_export takes an outbox id, never a user id, so a caller (if ever one got service_role)
-- cannot ask for somebody else's data; the sender can only build what the claim has already addressed to that person.

-- 1. The outbox gains E25 and E26 ------------------------------------------------------------------------------------------------
alter table private.email_outbox drop constraint email_outbox_template_known;
alter table private.email_outbox
  add constraint email_outbox_template_known
  check (template in ('E06', 'E07', 'E08', 'E09', 'E10', 'E11', 'E12', 'E13', 'E14', 'E15', 'E16', 'E19', 'E21', 'E22', 'E23', 'E24', 'E25', 'E26'));

-- 2. The caller's two functions -------------------------------------------------------------------------------------------------
create function public.request_data_export() returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if not private.hit_rate_limit('export:' || v_uid::text, 3, interval '1 day') then
    raise exception 'rate limited' using errcode = 'P0429', hint = 'export_limit';
  end if;
  -- An anonymised caller is refused silently by enqueue_email (no row); the sender never has anything to build for them.
  perform private.enqueue_email('E25', v_uid, null, null, null, null,
    'export:' || v_uid::text || ':' || (extract(epoch from clock_timestamp()) * 1000000)::bigint::text);
end $$;

revoke execute on function public.request_data_export() from public, anon, authenticated;
grant execute on function public.request_data_export() to authenticated;

create function public.get_data_export_allowance() returns integer
language sql stable security definer set search_path = ''
as $$
  select case
    when auth.uid() is null then null
    else coalesce((
      select case when r.window_start <= now() - interval '1 day' then 3 else greatest(3 - r.hits, 0) end
        from private.rate_limits r
       where r.key = 'export:' || auth.uid()::text
    ), 3)
  end
$$;

revoke execute on function public.get_data_export_allowance() from public, anon, authenticated;
grant execute on function public.get_data_export_allowance() to authenticated;

-- 3. The file (service role only) -----------------------------------------------------------------------------------------------
create function public.get_data_export(p_outbox uuid) returns jsonb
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
      select jsonb_build_object('display_name', p.display_name, 'joined_at', to_char(p.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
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
                 'budget_preset', x.budget_preset,
                 'taking_part', x.taking_part,
                 'state', x.state,
                 'joined_at', to_char(x.joined_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
               order by x.joined_at, x.id)
        from (
          select distinct on (e.id) e.id, e.name, e.organiser_id, e.gift_day, e.budget_preset, m.taking_part, m.state, m.joined_at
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

-- 4. E26 holds an address only until it is sent or cancelled (D1) ---------------------------------------------------------------
create function private.drop_e26_address() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.template = 'E26' and new.recipient_email is not null and new.sender_id is not null
     and (new.sent_at is not null or new.cancelled_at is not null) then
    new.recipient_user_id := new.sender_id;
    new.recipient_email := null;
  end if;
  return new;
end $$;

revoke execute on function private.drop_e26_address() from public, anon, authenticated, service_role;

create trigger email_outbox_drop_e26_address
  before update on private.email_outbox
  for each row execute function private.drop_e26_address();
