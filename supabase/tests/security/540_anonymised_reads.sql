-- 540_anonymised_reads — slice 16 (GC-028 "Former member"; requirements OR-1, OR-7, OR-8; plan docs/tasks/slice-16.md round 2, M4; AC-24, AC-33).
-- What everyone else reads after a person deletes their account, as the organiser, a member and an outsider:
--   names              every read that shows a name now shows "Former member" (Participants, the people list, Activity, the repair status), because
--                      names are read live from the anonymised profile; the organiser's Participants row for a person who is STILL a member of a
--                      complete or cancelled exchange shows no address (get_participants was an inner join on the login and would have dropped
--                      the row; it is a left join now); the address is never carried.
--   the record         the anonymised profile row and every row that referenced it are still there: memberships, the exchange they organised that
--                      is complete, activity events naming them, join request history, assignment rows (OR-1, OR-7).
--   the rest           an outsider reads nothing of the exchange; a member does not read Participants; the person's shared list no longer opens
--                      by its link; the same address can sign up again as a new, unrelated person (OR-8).
-- Self-contained: creates its own users inside the transaction (needs the migrations through slice 16 M4 applied, not seed.sql).
-- Everything rolls back. Names are prefixed "T540".
-- Written BEFORE the delete_account migration: until it is applied delete_my_account does not exist and nothing is anonymised (red).
-- Pass: "ok 1".."ok N", "1..N", no "not ok".
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(22);

create function pg_temp.val_as(who uuid, expr text) returns text
language plpgsql as $$
declare
  v text;
  h text;
begin
  if who is null then
    set local role anon;
    set local request.jwt.claims = '{"role":"anon"}';
  else
    set local role authenticated;
    execute format('set local request.jwt.claims = %L', json_build_object('sub', who, 'role', 'authenticated')::text);
  end if;
  begin
    execute format('select (%s)::text', expr) into v;
    reset role;
    return coalesce(v, 'null');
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

-- u(n): 1 Kim (deletes), 2 Bea (organises everything), 3 Lee (a member), 4 Mo (a member), 5 Zoe (outsider), 6 Newer (same address as Kim, later).
create function pg_temp.u(n int) returns uuid
language sql immutable as $$
  select ('b0000000-0000-4000-8000-' || lpad('540' || lpad(n::text, 2, '0'), 12, '0'))::uuid
$$;

create function pg_temp.mkx(p_name text) returns uuid
language plpgsql as $$
declare
  v uuid;
begin
  insert into public.exchanges (organiser_id, name, budget_min_kobo, budget_max_kobo, join_by_at, draw_mode, gift_day, organiser_tz, tint, approval_required)
  values (pg_temp.u(2), p_name, 1000000, 2000000, now() + interval '5 days', 'organiser_chooses', current_date + 20, 'Africa/Lagos', 'clay', true)
  returning id into v;
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at) values (v, pg_temp.u(2), false, now() - interval '300 days');
  return v;
end $$;

create function pg_temp.mem(p_ex uuid, p_n int, p_joined timestamptz) returns uuid
language sql as $$
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at) values (p_ex, pg_temp.u(p_n), true, p_joined) returning id
$$;

create function pg_temp.x(p_key text) returns uuid
language sql stable as $$ select current_setting('test.' || p_key)::uuid $$;

do $fx$ begin
  perform pg_temp.mk_user(pg_temp.u(i), 'u540-' || i || '@example.test', jsonb_build_object('first_name', (array['Kim', 'Bea', 'Lee', 'Mo', 'Zoe'])[i]))
  from generate_series(1, 5) i;
end $fx$;

-- L: live, Kim leaves it. C: complete, Kim stays a member (a record). K: cancelled. D: drawn ring Kim, Lee, Mo.
do $fx$
declare
  v_kim uuid;
  v_lee uuid;
  v_mo uuid;
  v_list uuid;
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('test.l', pg_temp.mkx('T540 Live')::text, true);
  perform set_config('test.c', pg_temp.mkx('T540 Complete')::text, true);
  perform set_config('test.k', pg_temp.mkx('T540 Cancelled')::text, true);
  perform set_config('test.d', pg_temp.mkx('T540 Drawn')::text, true);
  perform pg_temp.mem(pg_temp.x('l'), 1, now() - interval '30 days');
  perform pg_temp.mem(pg_temp.x('l'), 3, now() - interval '29 days');
  perform pg_temp.mem(pg_temp.x('c'), 1, now() - interval '100 days');
  perform pg_temp.mem(pg_temp.x('c'), 3, now() - interval '99 days');
  perform pg_temp.mem(pg_temp.x('k'), 1, now() - interval '3 days');
  v_kim := pg_temp.mem(pg_temp.x('d'), 1, now() - interval '30 days');
  v_lee := pg_temp.mem(pg_temp.x('d'), 3, now() - interval '29 days');
  v_mo := pg_temp.mem(pg_temp.x('d'), 4, now() - interval '28 days');
  insert into private.assignments (exchange_id, giver_member_id, receiver_member_id, draw_round, kind)
    values (pg_temp.x('d'), v_kim, v_lee, 1, 'full'), (pg_temp.x('d'), v_lee, v_mo, 1, 'full'), (pg_temp.x('d'), v_mo, v_kim, 1, 'full');
  update public.exchanges set draw_round = 1 where id = pg_temp.x('d');
  update public.exchanges set completed_at = now() - interval '2 days' where id = pg_temp.x('c');
  update public.exchanges set cancelled_at = now() where id = pg_temp.x('k');
  perform private.add_activity_event(pg_temp.u(2), pg_temp.x('l'), 'member_joined', pg_temp.u(1));
  insert into public.join_requests (exchange_id, user_id, status, decided_at) values (pg_temp.x('l'), pg_temp.u(1), 'approved', now() - interval '31 days');
  insert into public.wishlists (owner_id, name, visibility) values (pg_temp.u(1), 'T540 Kim shared', 'link') returning id into v_list;
  insert into public.wishlist_items (wishlist_id, name, priority) values (v_list, 'T540 item', 'most_wanted');
  perform set_config('test.token', (select share_token from public.wishlists where id = v_list), true);
end $fx$;

-- Before: Bea reads Kim''s name and address in the complete exchange, and the shared list opens.
select is(pg_temp.val_as(pg_temp.u(2), format('select display_name || '':'' || email from public.get_participants(%L) where not is_organiser and email like ''u540-1@%%''', pg_temp.x('c'))),
  'Kim:u540-1@example.test', 'before: the organiser reads Kim and the address on Participants');
select is(pg_temp.val_as(null, format('select count(*) from (select public.get_shared_wishlist(%L)) s where get_shared_wishlist is not null', current_setting('test.token'))), '1', 'before: the shared list opens');

select is(pg_temp.val_as(pg_temp.u(1), 'select count(*) from (select public.delete_my_account(''[]''::jsonb)) s'), '1', 'Kim deletes her account');

-- Names: the organiser''s Participants and the people list.
select is(pg_temp.val_as(pg_temp.u(2), format('select string_agg(display_name || '':'' || coalesce(email, ''no address''), ''|'' order by is_organiser desc, display_name) from public.get_participants(%L)', pg_temp.x('c'))),
  'Bea:no address|Former member:no address|Lee:u540-3@example.test', 'the organiser still sees a row for the former member, with no address, in a complete exchange');
select is(pg_temp.val_as(pg_temp.u(2), format('select string_agg(display_name, ''|'' order by display_name) from public.get_participants(%L)', pg_temp.x('l'))),
  'Bea|Lee', 'the live exchange lists only the people still in it');
select is(pg_temp.val_as(pg_temp.u(3), format('select string_agg(display_name, ''|'' order by is_organiser desc, display_name) from public.get_exchange_people(%L)', pg_temp.x('c'))),
  'Bea|Former member|Lee', 'a member reads the former member by that name');
select is(pg_temp.val_as(pg_temp.u(3), format('select count(*) from public.get_participants(%L)', pg_temp.x('c'))), '0', 'a member still does not read Participants');

-- An outsider reads nothing.
select is(pg_temp.val_as(pg_temp.u(5), format('select count(*) from public.get_exchange_people(%L)', pg_temp.x('c'))), '0', 'an outsider reads no people');
select is(pg_temp.val_as(pg_temp.u(5), format('select count(*) from public.get_participants(%L)', pg_temp.x('c'))), '0', 'an outsider reads no Participants');

-- Activity: the subject''s name is read live.
select is(pg_temp.val_as(pg_temp.u(2), 'select string_agg(subject_name, ''|'') from public.get_my_activity(null, null, 20) where kind = ''member_joined'''), 'Former member',
  'Activity names the former member as Former member');

-- Repairs: the organiser''s status names the leaver, not a pair.
select is(pg_temp.val_as(pg_temp.u(2), format('select leaver_names::text from public.get_repair_status(%L)', pg_temp.x('d'))), '{"Former member"}', 'the repair status names the leaver as Former member');

-- The record: nothing was removed (OR-1, OR-7).
select is((select count(*) from public.profiles where id = pg_temp.u(1) and display_name = 'Former member' and avatar_path is null and anonymised_at is not null), 1::bigint,
  'the anonymised profile row is there');
select is((select count(*) from public.exchange_members where user_id = pg_temp.u(1)), 4::bigint, 'all four memberships are there');
select is((select string_agg(state::text, ',' order by state) from public.exchange_members where user_id = pg_temp.u(1)), 'active,active,left,left',
  'two are active (complete and cancelled: a record) and two left (live and drawn)');
select is((select count(*) from public.activity_events where subject_user_id = pg_temp.u(1)), 1::bigint, 'the activity event naming her is there');
select is((select count(*) from public.join_requests where user_id = pg_temp.u(1) and status = 'approved'), 1::bigint, 'her join request history is there');
select is((select count(*) from private.assignments where exchange_id = pg_temp.x('d')), 3::bigint, 'the draw rows are all still there (superseded, never deleted)');
select is((select count(*) from public.wishlists where owner_id = pg_temp.u(1) and deleted_at is not null), 1::bigint, 'her list is soft-deleted, not removed');

-- Her shared list no longer opens by its link.
select is(pg_temp.val_as(null, format('select count(*) from (select public.get_shared_wishlist(%L)) s where get_shared_wishlist is not null', current_setting('test.token'))), '0', 'her shared link no longer opens');

-- Her login is gone, and the address is free for a new person (OR-8).
select is((select count(*) from auth.users where id = pg_temp.u(1)), 0::bigint, 'her login is gone');
select lives_ok(format($q$select pg_temp.mk_user(%L, 'u540-1@example.test', '{"first_name":"Newer"}'::jsonb)$q$, pg_temp.u(6)), 'the same address signs up again');
select is((select count(*) from public.profiles where id = pg_temp.u(6) and display_name = 'Newer' and anonymised_at is null)::text || '/'
  || (select count(*) from public.exchange_members where user_id = pg_temp.u(6))::text, '1/0', 'the new sign-up is a new person with none of the old one''s exchanges');

select * from finish();
rollback;
