-- 505_auth_delete_guard — slice 16 (GC-028 Delete account; owner decision Q1, requirements OR-5, OR-6, OR-7, OR-8;
-- plan docs/tasks/slice-16.md round 2, M3 account_delete_guard).
-- Covers:
--   profiles_id_fkey               dropped: the login can be removed while the profile row stays (no cascade, no orphan). It is the ONLY
--                                  foreign key from profiles to auth.users, and it is gone.
--   profiles_anonymised_shape      an anonymised profile is always "Former member" with no photo, for every writer (OR-5).
--   guard on delete from auth.users   a BEFORE DELETE ROW trigger refuses (23503, hint not_anonymised) unless the account is fully
--                                  scrubbed: profile anonymised, no live list, no active membership in a live exchange, no live organised
--                                  exchange. A person with NO profile row is let through (the profile-first clean-up used by test 250 and
--                                  the e2e fixture). Memberships in cancelled or complete exchanges are a record and do not block.
--   cannot be bypassed (OR-6)      anon, authenticated and service_role cannot delete from auth.users at all (refused, not ignored); no
--                                  client can drop or disable the trigger, switch session_replication_role, run the guard directly, or
--                                  write anonymised_at (it is not in the column grant). The trigger is enabled and fires on every row.
--   referential integrity (OR-7)   after the login goes, the anonymised profile and the rows that reference it are still there.
--   re-registration (OR-8)         the address is free again and a new sign-up gets a NEW profile id with no link to the old one.
-- Self-contained: creates its own users inside the transaction (needs the migrations through slice 16 M3 applied, not seed.sql).
-- Everything rolls back. Names are prefixed "T505".
-- Written BEFORE the account_delete_guard migration: until it is applied the foreign key still blocks every delete and nothing is guarded (red).
-- Pass: "ok 1".."ok N", "1..N", no "not ok".
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(31);

-- own: run a statement as the current role (postgres); 'ok' or 'err:SQLSTATE:hint'.
create function pg_temp.own(stmt text) returns text
language plpgsql as $$
declare
  h text;
begin
  execute stmt;
  return 'ok';
exception when others then
  get stacked diagnostics h = pg_exception_hint;
  return 'err:' || sqlstate || ':' || coalesce(h, '');
end $$;

-- as_role: run a statement as a database role (with a JWT subject for authenticated).
create function pg_temp.as_role(p_role text, who uuid, stmt text) returns text
language plpgsql as $$
declare
  h text;
begin
  execute format('set local role %I', p_role);
  execute format('set local request.jwt.claims = %L', json_build_object('sub', who, 'role', p_role)::text);
  begin
    execute stmt;
    reset role;
    return 'ok';
  exception when others then
    get stacked diagnostics h = pg_exception_hint;
    reset role;
    return 'err:' || sqlstate || ':' || case when sqlstate = '42501' then '' else coalesce(h, '') end;
  end;
end $$;

create function pg_temp.mk_user(uid uuid, mail text, meta jsonb) returns void
language sql as $$
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  ) values (
    '00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', mail, '', now(),
    '{"provider":"email","providers":["email"]}'::jsonb, meta, now(), now(), '', '', '', ''
  )
$$;

-- u(n): 1 Ada (organises the live and the complete exchange, her profile is NOT anonymised), 2 Bola (anonymised, a live list),
-- 3 Chi (anonymised, active in a live exchange), 4 Dayo (anonymised, organises a live exchange), 5 Eze (anonymised, only cancelled and
-- complete exchanges), 6 Fola (fully scrubbed), 7 Gina (no profile row), 8 Hana (an ordinary signed-in user).
create function pg_temp.u(n int) returns uuid
language sql immutable as $$
  select ('b0000000-0000-4000-8000-' || lpad('505' || lpad(n::text, 2, '0'), 12, '0'))::uuid
$$;

create function pg_temp.mkx(p_name text, p_org uuid) returns uuid
language plpgsql as $$
declare
  v uuid;
begin
  insert into public.exchanges (organiser_id, name, budget_min_kobo, budget_max_kobo, join_by_at, draw_mode, gift_day, organiser_tz, tint, approval_required)
  values (p_org, p_name, 1000000, 2000000, now() + interval '5 days', 'organiser_chooses', current_date + 20, 'Africa/Lagos', 'clay', true)
  returning id into v;
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at) values (v, p_org, false, now() - interval '300 days');
  return v;
end $$;

create function pg_temp.join_ex(p_ex uuid, p_n int) returns void
language sql as $$
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at) values (p_ex, pg_temp.u(p_n), true, now() - interval '10 days')
$$;

create function pg_temp.anonymise(p_n int) returns void
language sql as $$
  update public.profiles set display_name = 'Former member', avatar_path = null, anonymised_at = now() where id = pg_temp.u(p_n)
$$;

do $fx$ begin
  perform pg_temp.mk_user(pg_temp.u(i), 'u505-' || i || '@example.test',
    jsonb_build_object('first_name', (array['Ada', 'Bola', 'Chi', 'Dayo', 'Eze', 'Fola', 'Gina', 'Hana'])[i]))
  from generate_series(1, 8) i;
end $fx$;

do $fx$ begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('test.live', pg_temp.mkx('T505 Live', pg_temp.u(1))::text, true);
  perform set_config('test.dayo', pg_temp.mkx('T505 Dayo organises', pg_temp.u(4))::text, true);
  perform set_config('test.cancelled', pg_temp.mkx('T505 Cancelled', pg_temp.u(5))::text, true);
  perform set_config('test.complete', pg_temp.mkx('T505 Complete', pg_temp.u(1))::text, true);
  perform pg_temp.join_ex(current_setting('test.live')::uuid, 3);
  perform pg_temp.join_ex(current_setting('test.cancelled')::uuid, 1);
  perform pg_temp.join_ex(current_setting('test.complete')::uuid, 5);
  update public.exchanges set cancelled_at = now() where id = current_setting('test.cancelled')::uuid;
  update public.exchanges set completed_at = now() - interval '2 days' where id = current_setting('test.complete')::uuid;
  insert into public.wishlists (owner_id, name) values (pg_temp.u(2), 'T505 Bola list');
  perform pg_temp.anonymise(i) from generate_series(2, 6) i;
  delete from public.profiles where id = pg_temp.u(7);
end $fx$;

-- 1-2. The foreign key is gone, and it was the only one from profiles to auth.users (OR-1).
select is((select count(*) from pg_constraint where contype = 'f' and conrelid = 'public.profiles'::regclass and confrelid = 'auth.users'::regclass),
  0::bigint, 'profiles has no foreign key to auth.users');
select is((select count(*) from pg_constraint where conname = 'profiles_anonymised_shape' and conrelid = 'public.profiles'::regclass),
  1::bigint, 'profiles_anonymised_shape exists');

-- 3-6. The guard refuses every delete that is not fully scrubbed (23503 not_anonymised).
select is(pg_temp.own(format('delete from auth.users where id = %L', pg_temp.u(1))), 'err:23503:not_anonymised',
  'a login whose profile is not anonymised cannot be deleted');
select is(pg_temp.own(format('delete from auth.users where id = %L', pg_temp.u(2))), 'err:23503:not_anonymised',
  'an anonymised profile that still has a live list blocks the delete');
select is(pg_temp.own(format('delete from auth.users where id = %L', pg_temp.u(3))), 'err:23503:not_anonymised',
  'an anonymised profile still active in a live exchange blocks the delete');
select is(pg_temp.own(format('delete from auth.users where id = %L', pg_temp.u(4))), 'err:23503:not_anonymised',
  'an anonymised profile that still organises a live exchange blocks the delete');

-- 7. Nothing was removed by the refused deletes.
select is((select count(*) from auth.users where id in (pg_temp.u(1), pg_temp.u(2), pg_temp.u(3), pg_temp.u(4))), 4::bigint,
  'the refused deletes removed nothing');

-- 8-9. Fully scrubbed accounts go: one with no memberships, one with only cancelled and complete exchanges (a record, so no block).
select is(pg_temp.own(format('delete from auth.users where id = %L', pg_temp.u(6))), 'ok', 'a fully scrubbed login can be deleted');
select is(pg_temp.own(format('delete from auth.users where id = %L', pg_temp.u(5))), 'ok',
  'memberships and organising in cancelled or complete exchanges do not block the delete');

-- 10. A login with no profile row is let through (the profile-first clean-up).
select is(pg_temp.own(format('delete from auth.users where id = %L', pg_temp.u(7))), 'ok', 'a login with no profile row can be deleted');

-- 11-13. OR-7: the profile rows and the rows that reference them survive the login.
select is((select count(*) from public.profiles where id in (pg_temp.u(5), pg_temp.u(6))), 2::bigint, 'the anonymised profiles are still there');
select is((select count(*) from public.exchange_members where user_id = pg_temp.u(5)), 2::bigint, 'the cancelled and complete memberships are still there');
select is((select count(*) from public.exchanges where organiser_id = pg_temp.u(5)), 1::bigint, 'the exchange they organised is still there');

-- 14. user_settings cascades with the login, as before.
select is((select count(*) from public.user_settings where user_id in (pg_temp.u(5), pg_temp.u(6))), 0::bigint, 'their settings go with the login');

-- 15-16. OR-8: the address is free again, and a new sign-up is a NEW person.
select is(pg_temp.own($q$select pg_temp.mk_user(pg_temp.u(9), 'u505-6@example.test', '{"first_name":"Newer"}'::jsonb)$q$), 'ok',
  'the same address can sign up again');
select is(
  (select count(*) from public.profiles where id = pg_temp.u(9) and display_name = 'Newer' and anonymised_at is null)::text || '/'
    || (select display_name from public.profiles where id = pg_temp.u(6)),
  '1/Former member', 'the new sign-up has its own profile, and the old one is still Former member');

-- 17-19. The anonymised shape holds for every writer (OR-5).
select is(pg_temp.own(format($q$update public.profiles set display_name = 'Bola' where id = %L$q$, pg_temp.u(5))), 'err:23514:',
  'an anonymised profile cannot be renamed, even by the owner of the database');
select is(pg_temp.own(format($q$update public.profiles set avatar_path = 'x/y.png' where id = %L$q$, pg_temp.u(5))), 'err:23514:',
  'an anonymised profile cannot be given a photo');
select is(pg_temp.as_role('authenticated', pg_temp.u(5), format($q$update public.profiles set display_name = 'Eze' where id = %L$q$, pg_temp.u(5))),
  'err:23514:', 'an anonymised person cannot rename themselves through the API');

-- 20-21. A client cannot write anonymised_at (not in the column grant), so cannot make themselves look scrubbed.
select is(pg_temp.as_role('authenticated', pg_temp.u(8), format($q$update public.profiles set anonymised_at = now() where id = %L$q$, pg_temp.u(8))),
  'err:42501:', 'a client cannot set anonymised_at');
select is(pg_temp.as_role('authenticated', pg_temp.u(8), format($q$insert into public.profiles (id, display_name, anonymised_at) values (%L, 'Former member', now())$q$, gen_random_uuid())),
  'err:42501:', 'a client cannot insert a profile, so dropping the foreign key opens no way to make one without a login');

-- 22-24. No API role can delete a login at all (refused, not silently ignored).
-- NOT COVERED HERE: supabase_auth_admin (the role GoTrue and the Admin API delete as). The test runner connects as postgres, which is not
-- a superuser and cannot SET ROLE supabase_auth_admin ("role memberships are reserved"). It is proved by hand as supabase_admin; see
-- docs/tasks/slice-16.md, Builder round 2.
select is(pg_temp.as_role('authenticated', pg_temp.u(8), format('delete from auth.users where id = %L', pg_temp.u(8))), 'err:42501:', 'authenticated cannot delete from auth.users');
select is(pg_temp.as_role('anon', null, format('delete from auth.users where id = %L', pg_temp.u(8))), 'err:42501:', 'anon cannot delete from auth.users');
select is(pg_temp.as_role('service_role', null, format('delete from auth.users where id = %L', pg_temp.u(8))), 'err:42501:', 'service_role cannot delete from auth.users');

-- 25-27. A client cannot switch the guard off.
select is(pg_temp.as_role('authenticated', pg_temp.u(8), 'drop trigger guard_auth_user_delete on auth.users'), 'err:42501:', 'a client cannot drop the guard');
select is(pg_temp.as_role('authenticated', pg_temp.u(8), 'alter table auth.users disable trigger guard_auth_user_delete'), 'err:42501:', 'a client cannot disable the guard');
select is(pg_temp.as_role('authenticated', pg_temp.u(8), 'set session_replication_role = replica'), 'err:42501:', 'a client cannot switch session_replication_role');

-- 28. Nobody but the owner can run the guard directly.
select ok(not has_function_privilege('anon', to_regprocedure('private.guard_auth_user_delete()'), 'execute')
  and not has_function_privilege('authenticated', to_regprocedure('private.guard_auth_user_delete()'), 'execute')
  and not has_function_privilege('service_role', to_regprocedure('private.guard_auth_user_delete()'), 'execute')
  and not has_function_privilege('anon', to_regprocedure('private.account_can_lose_login(uuid)'), 'execute')
  and not has_function_privilege('authenticated', to_regprocedure('private.account_can_lose_login(uuid)'), 'execute')
  and not has_function_privilege('service_role', to_regprocedure('private.account_can_lose_login(uuid)'), 'execute'),
  'no API role can execute the guard or the scrub check');

-- 29. The trigger is enabled, BEFORE, DELETE, FOR EACH ROW (tgtype 1 + 2 + 8 = 11), on auth.users, and runs the guard.
select is((select tgtype::int || '/' || tgenabled::text || '/' || tgfoid::regproc::text from pg_trigger
            where tgrelid = 'auth.users'::regclass and tgname = 'guard_auth_user_delete' and not tgisinternal),
  '11/O/private.guard_auth_user_delete', 'the guard is an enabled BEFORE DELETE row trigger on auth.users');

-- 30. The sign-up trigger is unaffected.
select is((select count(*) from pg_trigger where tgrelid = 'auth.users'::regclass and tgname = 'on_auth_user_created' and tgenabled = 'O'),
  1::bigint, 'on_auth_user_created is still enabled');

-- 31. Both helpers are definers with a fixed search_path (test 040 checks the same for every definer; this names them).
select is((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'private' and p.proname in ('guard_auth_user_delete', 'account_can_lose_login')
              and p.prosecdef and p.proconfig @> array['search_path=""']),
  2::bigint, 'the guard and the scrub check are security definers with an empty search_path');

select * from finish();
rollback;
