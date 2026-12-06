-- kept_lists — slice 16 (GC-030 Delete an attached wishlist; plan docs/tasks/slice-16.md round 2, M1; owner decision Q9).
-- Tests written first: supabase/tests/security/500_kept_lists.sql.
--
-- WHAT THIS CHANGES
--   public.delete_wishlist        replaced, the SAME signature and return type (090 and the app's Undo keep working). It still soft-deletes
--                                 the owner's personal list. NEW: when the list has no live items it is also detached from the owner's
--                                 active membership in every exchange that is not cancelled or complete, because an empty deleted list
--                                 would otherwise count as "has a list" in readiness and hide the "no list yet" state. A list that still
--                                 has live items stays attached on purpose: the giver keeps seeing it (GC-030 "kept" list). A cancelled or
--                                 complete exchange is a record and is never edited. restore_wishlist is unchanged, so Undo brings the
--                                 list back WITHOUT attaching it again.
--   public.get_wishlist_exchanges NEW. For the delete confirmation: the NAMES of the live exchanges the caller's own live list is attached
--                                 to. Owner only; no ids, no people, nothing but the name.
--   one-off data fix (Q9)         lists deleted BEFORE this change were never detached. Detach the empty ones from live exchanges once, so
--                                 members who deleted an empty list show "no list yet" like everyone else.
--
-- WHY "live items" is the test and not "was it ever filled": the confirmation says the items stay with the exchange, and only items that
-- would still be shown count (a list whose items were all removed shows nothing to the giver).
-- WHY no email and no Activity event: a list changing is the owner's own business (AC-4); the readiness count is derived, not stored.
-- WHY the detach update names exchange_members.state = 'active': a member who left no longer has an attachment that matters, and a left
-- row is history.

-- 1. delete_wishlist ----------------------------------------------------------------------------------------------------------------
create or replace function public.delete_wishlist(p_wishlist_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.wishlists
     set deleted_at = clock_timestamp()
   where id = p_wishlist_id
     and owner_id = auth.uid()
     and kind = 'personal'
     and deleted_at is null;
  if not found then
    raise exception 'wishlist not found' using errcode = 'P0002';
  end if;

  if not exists (
    select 1 from public.wishlist_items i where i.wishlist_id = p_wishlist_id and i.deleted_at is null
  ) then
    update public.exchange_members m
       set attached_wishlist_id = null
     where m.attached_wishlist_id = p_wishlist_id
       and m.user_id = auth.uid()
       and m.state = 'active'
       and exists (
         select 1 from public.exchanges e
          where e.id = m.exchange_id and e.cancelled_at is null and e.completed_at is null
       );
  end if;
end $$;

-- create or replace keeps the owner and the grants; they are restated so this file reads on its own.
revoke execute on function public.delete_wishlist(uuid) from public, anon, authenticated;
grant execute on function public.delete_wishlist(uuid) to authenticated;

-- 2. get_wishlist_exchanges ----------------------------------------------------------------------------------------------------------
create function public.get_wishlist_exchanges(p_wishlist uuid)
returns table (exchange_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select e.name
    from public.wishlists w
    join public.exchange_members m on m.attached_wishlist_id = w.id and m.user_id = w.owner_id and m.state = 'active'
    join public.exchanges e on e.id = m.exchange_id
   where w.id = p_wishlist
     and w.owner_id = auth.uid()
     and w.kind = 'personal'
     and w.deleted_at is null
     and e.cancelled_at is null and e.completed_at is null
   order by e.name, e.id
$$;

revoke execute on function public.get_wishlist_exchanges(uuid) from public, anon, authenticated;
grant execute on function public.get_wishlist_exchanges(uuid) to authenticated;

-- 3. One-off data fix (Q9) ------------------------------------------------------------------------------------------------------------
-- Deleted personal lists with no live items that are still attached to an active member in a live exchange.
update public.exchange_members m
   set attached_wishlist_id = null
  from public.wishlists w
 where w.id = m.attached_wishlist_id
   and w.kind = 'personal'
   and w.deleted_at is not null
   and m.state = 'active'
   and not exists (select 1 from public.wishlist_items i where i.wishlist_id = w.id and i.deleted_at is null)
   and exists (
     select 1 from public.exchanges e
      where e.id = m.exchange_id and e.cancelled_at is null and e.completed_at is null
   );
