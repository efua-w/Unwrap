-- account_delete_guard — slice 16 (GC-028 Delete account; owner decision Q1 option (a), requirements OR-5 to OR-8;
-- plan docs/tasks/slice-16.md round 2, M3). Tests written first: supabase/tests/security/505_auth_delete_guard.sql.
-- This is an approved change to the approved schema (owner, 2026-12-05): the foreign key public.profiles.id -> auth.users is replaced
-- by a database-level guard.
--
-- WHAT THIS CHANGES
--   profiles_id_fkey             DROPPED. It made "delete the login, keep the anonymised profile" impossible: with NO ACTION it blocked every
--                                delete of an auth user that has a profile. The audit (docs/tasks/slice-16.md, step 0) found it is the only
--                                foreign key from public to auth.users that blocks, and the same on the hosted project.
--   profiles_anonymised_shape    NEW check: a row with anonymised_at set is "Former member" with no photo, for every writer. A client cannot
--                                write anonymised_at at all (it is not in the column grant), and now cannot rename or re-photo an
--                                anonymised profile either, which matters while a stale access token is still valid (R4a).
--   private.account_can_lose_login  NEW, definer: true when the person has NO profile row (nothing left to protect: the profile-first clean-up
--                                that test 250 and the e2e fixture use), or when the profile is anonymised AND there is no live (undeleted)
--                                list of theirs, no active membership in an exchange that is not cancelled or complete, and no exchange
--                                that is not cancelled or complete that they organise. Cancelled and complete exchanges are a record and
--                                never block.
--   private.guard_auth_user_delete + trigger guard_auth_user_delete  NEW: BEFORE DELETE ROW on auth.users. Raises 23503 (hint
--                                not_anonymised) unless the account is scrubbed. 23503 on purpose: it is what the old foreign key raised,
--                                so every caller and test that expected a refusal still gets one.
--
-- HOW THE GUARD MEETS OR-5 AND OR-6
--   Only supabase_auth_admin (GoTrue, the Admin API, the dashboard) and postgres can delete from auth.users at all: anon, authenticated and
--   service_role have no privilege on it, so a client's attempt is refused outright (test 505). The trigger fires on every path, including
--   the dashboard and raw SQL. A client cannot bypass it: it cannot write anonymised_at (column grant), cannot fake the condition (the
--   check also needs no live list, membership or organised exchange, which only the delete RPC clears), cannot drop or disable the trigger
--   (that needs ownership of auth.users), cannot set session_replication_role (superuser), and cannot execute the guard (no grant).
--   Inserts stay closed too: authenticated has no INSERT on profiles, so dropping the foreign key cannot produce a profile with no login.
--   This does not reduce anyone's powers: the foreign key already blocked every such delete.
-- WHY the trigger function is a definer in `private` with an empty search_path: like every other definer here (test 040), and it must read
-- public tables the deleting role (supabase_auth_admin) has no grant on.
-- WHY no profile = allowed: without it the existing clean-up order (profile, then login) would start failing for no benefit.

-- 1. Drop the foreign key -----------------------------------------------------------------------------------------------------------
alter table public.profiles drop constraint profiles_id_fkey;

-- 2. An anonymised profile has one shape ------------------------------------------------------------------------------------------
alter table public.profiles
  add constraint profiles_anonymised_shape
  check (anonymised_at is null or (display_name = 'Former member' and avatar_path is null));

-- 3. The scrub check ------------------------------------------------------------------------------------------------------------
-- WHY the name: this gates removing the LOGIN. It checks that the profile is anonymised and that nothing live still points at the person
-- (no live list, no active membership in a live exchange, no live organised exchange). It does NOT check the address scrub (E26 trigger,
-- D1/D2): that is delete_my_account's job and is not a precondition for dropping the login.
create function private.account_can_lose_login(p_user uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select
    not exists (select 1 from public.profiles p where p.id = p_user)
    or (
      exists (select 1 from public.profiles p where p.id = p_user and p.anonymised_at is not null)
      and not exists (select 1 from public.wishlists w where w.owner_id = p_user and w.deleted_at is null)
      and not exists (
        select 1
          from public.exchange_members m
          join public.exchanges e on e.id = m.exchange_id
         where m.user_id = p_user and m.state = 'active' and e.cancelled_at is null and e.completed_at is null
      )
      and not exists (
        select 1 from public.exchanges e
         where e.organiser_id = p_user and e.cancelled_at is null and e.completed_at is null
      )
    )
$$;

revoke execute on function private.account_can_lose_login(uuid) from public, anon, authenticated, service_role;

-- 4. The guard and its trigger ------------------------------------------------------------------------------------------------------
create function private.guard_auth_user_delete() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.account_can_lose_login(old.id) then
    raise exception 'account is not anonymised' using errcode = '23503', hint = 'not_anonymised';
  end if;
  return old;
end $$;

revoke execute on function private.guard_auth_user_delete() from public, anon, authenticated, service_role;

create trigger guard_auth_user_delete
  before delete on auth.users
  for each row execute function private.guard_auth_user_delete();
