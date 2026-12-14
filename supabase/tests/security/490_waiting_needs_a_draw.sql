-- 490_waiting_needs_a_draw — slice 15 fix round (tester T1-1, docs/progress.md item 146).
-- get_my_assignment.waiting is true only when a draw exists: a member of a never-drawn exchange reads no waiting row, while a
-- genuinely orphaned giver in a drawn exchange (someone left after the draw) still reads waiting = true.
-- Self-contained: creates its own users inside the transaction. Everything rolls back. Names prefixed "T490".
-- Written BEFORE the migration: the first assertion fails (red) until 20261202120000_waiting_needs_a_draw is applied.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(3);

create function pg_temp.val_as(who uuid, expr text) returns text
language plpgsql as $$
declare
  v text;
  h text;
begin
  set local role authenticated;
  execute format('set local request.jwt.claims = %L', json_build_object('sub', who, 'role', 'authenticated')::text);
  begin
    execute format('select (%s)::text', expr) into v;
    reset role;
    return v;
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

-- u(n): 1 Ada (organiser, takes part), 2 Bola, 3 Chi, 4 Dayo, 5 Eze.
create function pg_temp.u(n int) returns uuid
language sql immutable as $$
  select ('b0000000-0000-4000-8000-' || lpad('49' || lpad(n::text, 2, '0'), 12, '0'))::uuid
$$;

do $fx$ begin
  perform pg_temp.mk_user(pg_temp.u(i), 'u490-' || i || '@example.test',
    jsonb_build_object('first_name', (array['Ada', 'Bola', 'Chi', 'Dayo', 'Eze'])[i]))
  from generate_series(1, 5) i;
end $fx$;

do $fx$ begin
  perform pg_temp.val_as(pg_temp.u(1), format(
    'public.create_exchange(%L, null, %s, %s, current_date + 10, %L, %L, current_date + 20, %L, true, false)',
    'T490 Never', 1000000, 2000000, 'organiser_chooses', '18:00', 'Africa/Lagos'));
  perform pg_temp.val_as(pg_temp.u(1), format(
    'public.create_exchange(%L, null, %s, %s, current_date + 10, %L, %L, current_date + 20, %L, true, false)',
    'T490 Drawn', 1000000, 2000000, 'organiser_chooses', '18:00', 'Africa/Lagos'));
  perform set_config('request.jwt.claims', '', true);
  perform set_config('test.ex_n', (select id::text from public.exchanges where name = 'T490 Never'), true);
  perform set_config('test.ex_d', (select id::text from public.exchanges where name = 'T490 Drawn'), true);
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at)
    select e.id, pg_temp.u(n), true, now() - interval '1 day'
      from (select id from public.exchanges where name in ('T490 Never', 'T490 Drawn')) e, unnest(array[2, 3, 4, 5]) n;
end $fx$;

-- 1. Never drawn: a member and the organiser both read no row at all (no waiting row).
select is(
  pg_temp.val_as(pg_temp.u(2), format('(select count(*) from public.get_my_assignment(%L))', current_setting('test.ex_n')))
  || '/' || pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.get_my_assignment(%L))', current_setting('test.ex_n'))),
  '0/0', 'a member of a never-drawn exchange gets no waiting row from get_my_assignment');

-- 2. Draw, then Dayo leaves: the giver who was buying for Dayo is orphaned.
do $fx$ begin
  perform pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.draw_names(%L))', current_setting('test.ex_d')));
  perform pg_temp.val_as(pg_temp.u(4), format('(select count(*) from public.leave_exchange(%L))', current_setting('test.ex_d')));
end $fx$;
do $fx$ begin
  perform set_config('test.orphan', (
    select g.user_id::text from private.assignments a
    join public.exchange_members g on g.id = a.giver_member_id
    join public.exchange_members r on r.id = a.receiver_member_id
    where a.exchange_id = current_setting('test.ex_d')::uuid and a.superseded_at is not null
      and r.user_id = pg_temp.u(4) and g.user_id <> pg_temp.u(4)), true);
end $fx$;
select is(
  pg_temp.val_as(current_setting('test.orphan')::uuid,
    format('(select waiting::text || '':'' || (assignment_id is null)::text from public.get_my_assignment(%L))', current_setting('test.ex_d'))),
  'true:true', 'an orphaned giver in a drawn exchange still reads waiting with no id');

-- 3. The three other givers still have a person, so none reads waiting.
select is(
  (select count(*)::text from unnest(array[1, 2, 3, 5]) n
    where pg_temp.u(n) <> current_setting('test.orphan')::uuid
      and pg_temp.val_as(pg_temp.u(n), format('(select waiting::text from public.get_my_assignment(%L))', current_setting('test.ex_d'))) = 'false'),
  '3', 'the three givers who still have a person read waiting = false');

select * from finish();
rollback;
