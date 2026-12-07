-- data_export_account_email — slice 16 follow-up (BC6, owner decision 2026-12-06; E25 "has your profile, account email, wishlists and items").
-- Tests: supabase/tests/security/510_data_export.sql (extended, not weakened: the "no address" scans now allow exactly the caller's own).
--
-- WHAT THIS CHANGES
--   public.get_data_export   replaced, SAME signature, SAME return type, still service_role ONLY and still only for a claimed, unsent E25 row.
--                            The ONLY difference: the `profile` object gains `email`, the account email of the row's own person, read from
--                            auth.users. E25's body promises "your profile, account email, wishlists and items", and the person asked for
--                            their own data, so their own address belongs in it.
-- WHY it is safe: the address is the claimed row's own person's, by construction (the function takes an outbox id, never a user id). It is
-- one scalar in `profile`; the export still carries no other person's name or address, no id, no assignment, recipient, giver or mark.
-- WHY a copy of the whole body: create or replace takes the whole function. The body below is 20261205023408 section 3 character for
-- character except the `email` line.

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
               -- NEW (BC6): the person's own sign-in address, from the login of the claimed row's person.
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
