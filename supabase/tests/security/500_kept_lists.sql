-- 500_kept_lists — slice 16 (GC-030 Delete an attached wishlist; plan docs/tasks/slice-16.md round 2, M1; owner decision Q9).
-- Covers:
--   public.delete_wishlist(p_wishlist_id)       replaced, same signature: a list that still has live items stays attached (the giver
--                                  keeps seeing it, AC-1); a list with no live items is detached from the owner's active membership in
--                                  every exchange that is not cancelled or complete (AC-2); a cancelled or complete exchange is left as
--                                  it is. Undo (restore_wishlist) restores the list and does not re-attach it. Not the owner, an unknown
--                                  id and an ideas list are still P0002. No email and no Activity event is written (AC-4).
--   public.get_wishlist_exchanges(p_wishlist)    owner only; names of the live exchanges the list is attached to, nothing else (AC-7);
--                                  not callable by anon.
-- Self-contained: creates its own users inside the transaction (needs the migrations through slice 16 M1 applied, not seed.sql).
-- Everything rolls back. Names are prefixed "T500".
-- Written BEFORE the kept_lists migration: until it is applied get_wishlist_exchanges does not exist and the empty list stays attached (red).
-- Pass: "ok 1".."ok N", "1..N", no "not ok".
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(21);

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
    return 'err:' || sqlstate || ':' || coalesce(h, '');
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

-- u(n): 1 Ada (owns the lists), 2 Bola (organises), 3 Chi (outsider).
create function pg_temp.u(n int) returns uuid
language sql immutable as $$
  select ('b0000000-0000-4000-8000-' || lpad('50' || lpad(n::text, 2, '0'), 12, '0'))::uuid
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
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at) values (v, pg_temp.u(1), true, now() - interval '10 days');
  return v;
end $$;

create function pg_temp.mkl(p_name text, p_with_item boolean) returns uuid
language plpgsql as $$
declare
  v uuid;
begin
  insert into public.wishlists (owner_id, name) values (pg_temp.u(1), p_name) returning id into v;
  if p_with_item then
    insert into public.wishlist_items (wishlist_id, name, priority) values (v, p_name || ' item', 'most_wanted');
  end if;
  return v;
end $$;

create function pg_temp.attach(p_ex uuid, p_list uuid) returns void
language sql as $$
  update public.exchange_members set attached_wishlist_id = p_list where exchange_id = p_ex and user_id = pg_temp.u(1)
$$;

create function pg_temp.attached(p_ex uuid) returns uuid
language sql as $$
  select attached_wishlist_id from public.exchange_members where exchange_id = p_ex and user_id = pg_temp.u(1)
$$;

do $fx$ begin
  perform pg_temp.mk_user(pg_temp.u(i), 'u500-' || i || '@example.test', jsonb_build_object('first_name', (array['Ada', 'Bola', 'Chi'])[i]))
  from generate_series(1, 3) i;
end $fx$;

-- Fixtures. K1 and K4 both carry Ada's kept list (it has an item); K2 carries her empty list; K3 is cancelled and carries an empty list;
-- K5 is complete and carries an empty list.
do $fx$ begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('test.k1', pg_temp.mkx('T500 K1 Alpha')::text, true);
  perform set_config('test.k2', pg_temp.mkx('T500 K2 Beta')::text, true);
  perform set_config('test.k3', pg_temp.mkx('T500 K3 Cancelled')::text, true);
  perform set_config('test.k4', pg_temp.mkx('T500 K4 Delta')::text, true);
  perform set_config('test.k5', pg_temp.mkx('T500 K5 Complete')::text, true);
  perform set_config('test.kept', pg_temp.mkl('T500 Kept', true)::text, true);
  perform set_config('test.empty', pg_temp.mkl('T500 Empty', false)::text, true);
  perform set_config('test.empty2', pg_temp.mkl('T500 Empty cancelled', false)::text, true);
  perform set_config('test.empty3', pg_temp.mkl('T500 Empty complete', false)::text, true);
  perform pg_temp.attach(current_setting('test.k1')::uuid, current_setting('test.kept')::uuid);
  perform pg_temp.attach(current_setting('test.k4')::uuid, current_setting('test.kept')::uuid);
  perform pg_temp.attach(current_setting('test.k2')::uuid, current_setting('test.empty')::uuid);
  perform pg_temp.attach(current_setting('test.k3')::uuid, current_setting('test.empty2')::uuid);
  perform pg_temp.attach(current_setting('test.k5')::uuid, current_setting('test.empty3')::uuid);
  update public.exchanges set cancelled_at = now() where id = current_setting('test.k3')::uuid;
  update public.exchanges set completed_at = now() - interval '2 days' where id = current_setting('test.k5')::uuid;
end $fx$;

-- 1-2. get_wishlist_exchanges: the owner reads the names of the live exchanges the list is attached to (AC-7).
select is(pg_temp.val_as(pg_temp.u(1), format('select string_agg(exchange_name, ''|'' order by exchange_name) from public.get_wishlist_exchanges(%L)', current_setting('test.kept'))),
  'T500 K1 Alpha|T500 K4 Delta', 'the owner reads the names of the exchanges a list is attached to');
select is(pg_temp.val_as(pg_temp.u(1), format('select count(*) from public.get_wishlist_exchanges(%L)', current_setting('test.empty2'))),
  '0', 'a list attached only to a cancelled exchange lists no exchange');

-- 3-5. Only the owner: not the organiser, not an outsider, not anon (no privilege at all).
select is(pg_temp.val_as(pg_temp.u(2), format('select count(*) from public.get_wishlist_exchanges(%L)', current_setting('test.kept'))),
  '0', 'the organiser of those exchanges learns nothing about the list');
select is(pg_temp.val_as(pg_temp.u(3), format('select count(*) from public.get_wishlist_exchanges(%L)', current_setting('test.kept'))),
  '0', 'an outsider learns nothing about the list');
select is(pg_temp.val_as(null, format('select count(*) from public.get_wishlist_exchanges(%L)', current_setting('test.kept'))),
  'err:42501:', 'anon cannot call get_wishlist_exchanges');

-- 6. Names only: the one column is the name.
select is((select pg_get_function_result(to_regprocedure('public.get_wishlist_exchanges(uuid)'))), 'TABLE(exchange_name text)',
  'get_wishlist_exchanges returns the exchange name and nothing else');

-- Snapshot what a delete must not write (AC-4).
select set_config('test.outbox', (select count(*)::text from private.email_outbox), true);
select set_config('test.activity', (select count(*)::text from public.activity_events), true);

-- 7-8. A list with live items is kept: still attached in both exchanges, deleted_at set (AC-1).
select is(pg_temp.val_as(pg_temp.u(1), format('select count(*) from (select public.delete_wishlist(%L)) s', current_setting('test.kept'))), '1', 'the owner deletes a list that has items');
select is(
  (pg_temp.attached(current_setting('test.k1')::uuid) = current_setting('test.kept')::uuid)::text || '/'
    || (pg_temp.attached(current_setting('test.k4')::uuid) = current_setting('test.kept')::uuid)::text || '/'
    || (select (deleted_at is not null)::text from public.wishlists where id = current_setting('test.kept')::uuid),
  'true/true/true', 'a list with items stays attached in every exchange (the giver keeps seeing it)');

-- 9-10. An empty list detaches from the live exchange (AC-2).
select is(pg_temp.val_as(pg_temp.u(1), format('select count(*) from (select public.delete_wishlist(%L)) s', current_setting('test.empty'))), '1', 'the owner deletes an empty list');
select is(pg_temp.attached(current_setting('test.k2')::uuid) is null, true, 'an empty list is detached from the live exchange');

-- 11-12. Undo restores the list and does not attach it again.
select is(pg_temp.val_as(pg_temp.u(1), format('select count(*) from (select public.restore_wishlist(%L)) s', current_setting('test.empty'))), '1', 'Undo restores the empty list');
select is(
  (select (deleted_at is null)::text from public.wishlists where id = current_setting('test.empty')::uuid) || '/'
    || (pg_temp.attached(current_setting('test.k2')::uuid) is null)::text,
  'true/true', 'Undo does not re-attach it');

-- 13-15. A cancelled and a complete exchange are left as they were, even with an empty list.
select is(pg_temp.val_as(pg_temp.u(1), format('select count(*) from (select public.delete_wishlist(%L)) s', current_setting('test.empty2'))), '1', 'the owner deletes an empty list attached to a cancelled exchange');
select is(pg_temp.val_as(pg_temp.u(1), format('select count(*) from (select public.delete_wishlist(%L)) s', current_setting('test.empty3'))), '1', 'the owner deletes an empty list attached to a complete exchange');
select is(
  (pg_temp.attached(current_setting('test.k3')::uuid) = current_setting('test.empty2')::uuid)::text || '/'
    || (pg_temp.attached(current_setting('test.k5')::uuid) = current_setting('test.empty3')::uuid)::text,
  'true/true', 'cancelled and complete exchanges keep their record');

-- 16. AC-4: no email and no Activity event came from any of it.
select is(
  (select count(*) from private.email_outbox)::text || '/' || (select count(*) from public.activity_events)::text,
  current_setting('test.outbox') || '/' || current_setting('test.activity'), 'deleting a list writes no email and no Activity event');

-- 17-19. The refusals are unchanged: not the owner, unknown id, anon.
select is(pg_temp.val_as(pg_temp.u(2), format('select count(*) from (select public.delete_wishlist(%L)) s', current_setting('test.kept'))), 'err:P0002:', 'someone else cannot delete the list');
select is(pg_temp.val_as(pg_temp.u(1), 'select count(*) from (select public.delete_wishlist(gen_random_uuid())) s'), 'err:P0002:', 'an unknown list is not found');
select is(pg_temp.val_as(null, format('select count(*) from (select public.delete_wishlist(%L)) s', current_setting('test.kept'))), 'err:42501:', 'anon cannot delete a list');

-- 20-21. Privileges: authenticated may call the replaced function and the new one; nobody else.
select ok(has_function_privilege('authenticated', 'public.delete_wishlist(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.delete_wishlist(uuid)', 'execute'), 'delete_wishlist: authenticated only');
select ok(to_regprocedure('public.get_wishlist_exchanges(uuid)') is not null
  and has_function_privilege('authenticated', 'public.get_wishlist_exchanges(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.get_wishlist_exchanges(uuid)', 'execute'), 'get_wishlist_exchanges: authenticated only');

select * from finish();
rollback;
