-- Slice 15 fix round (tester T1-1, docs/progress.md item 146). Test written first: supabase/tests/security/490_waiting_needs_a_draw.sql.
--
-- get_my_assignment reported waiting = true for every active taking-part member of an exchange where names were never drawn,
-- because private.orphans treats every such member as an orphaned giver when there is no current assignment at all.
-- "Waiting for a repair" only means something once a draw exists, so the waiting row is now gated on
-- private.exchange_drawn_at(p_exchange) is not null (a current assignment row exists for someone).
--
--   public.get_my_assignment   create or replace: the body of 20261130204551_leave_and_repairs section 14 plus that one
--                              condition. Same return shape, owner, search_path and grants (no drop needed).
create or replace function public.get_my_assignment(p_exchange uuid)
returns table (assignment_id uuid, revealed boolean, person_changed boolean, waiting boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with cur as (
    select a.id, a.revealed_at, a.giver_member_id
      from private.assignments a
      join public.exchange_members g on g.id = a.giver_member_id
     where a.exchange_id = p_exchange and a.superseded_at is null
       and g.user_id = auth.uid() and g.state = 'active'
  )
  select cur.id, (cur.revealed_at is not null),
         (cur.revealed_at is null and exists (
            select 1 from private.assignments p2
             where p2.exchange_id = p_exchange and p2.giver_member_id = cur.giver_member_id
               and p2.superseded_at is not null
         )),
         false
    from cur
  union all
  select null, false, false, true
   where not exists (select 1 from cur)
     -- WHY: with no draw, every member is an "orphan" to private.orphans; waiting must mean a drawn exchange with a gap.
     and private.exchange_drawn_at(p_exchange) is not null
     and exists (
       select 1
         from public.exchange_members g2
         cross join private.orphans(p_exchange) o
        where g2.exchange_id = p_exchange and g2.user_id = auth.uid() and g2.state = 'active'
          and g2.id = any (o.givers)
          and cardinality(o.givers) = cardinality(o.receivers)
     )
$$;
