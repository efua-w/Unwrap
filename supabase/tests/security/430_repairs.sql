-- 430_repairs — slice 14 (GC-017 "Fix the pairs"/"Draw all names again"/"Give them someone", GCO-006, GCO-009, GCO-011,
-- S37; owner decisions in docs/tasks/slice-14.md).
-- Covers: get_repair_status (organiser-only, the kinds, several leavers, a redraw-forcing pair); fix_pairs (only the
-- orphan rows change, a second call is "nothing", person_changed is true only for the affected givers and false for
-- an uninvolved one); redraw_names (draw_round + 1, refused past the gift day, refused for a non-organiser, refused
-- when no redraw is available); give_them_someone (never the giver, never excluded, none_eligible writes nothing,
-- the override assigns); every one of these refuses a non-organiser with P0002.
-- WHY assignments for exchange D are inserted directly rather than drawn: the engine's seeded shuffle does not let a
-- test pick which cycle structure comes out, and the redraw-forcing case (two people who drew each other) needs an
-- exact, known structure. The DB owner can write private.assignments directly; the app never can (no grant).
-- Self-contained: creates its own users inside the transaction. Everything rolls back. Names are prefixed "T430".
-- Written BEFORE the leave_and_repairs migration: until it is applied the first call to get_repair_status fails.
-- Pass: "ok 1".."ok 13", "1..13", no "not ok".
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(13);

create function pg_temp.try_as(who uuid, stmt text) returns text
language plpgsql as $$
declare
  n bigint;
begin
  if who is null then
    set local role anon;
    set local request.jwt.claims = '{"role":"anon"}';
  else
    set local role authenticated;
    execute format('set local request.jwt.claims = %L', json_build_object('sub', who, 'role', 'authenticated')::text);
  end if;
  begin
    execute stmt;
    get diagnostics n = row_count;
    reset role;
    return 'ok:' || n;
  exception when others then
    reset role;
    return 'err:' || sqlstate;
  end;
end $$;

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
    return v;
  exception when others then
    get stacked diagnostics h = pg_exception_hint;
    reset role;
    return 'err:' || sqlstate || ':' || coalesce(h, '');
  end;
end $$;

create function pg_temp.mk(p_name text, p_taking boolean) returns text
language sql as $$
  select format('select public.create_exchange(%L, null, %s, %s, current_date + 10, %L, %L, current_date + 20, %L, %s, true)',
    p_name, 1000000, 2000000, 'organiser_chooses', '18:00', 'Africa/Lagos', p_taking::text)
$$;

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

-- u(n): 1 Ada (organiser, takes part, exchange R - rematch/assign), 2 Bola, 3 Chi, 4 Dayo, 5 Eze, 6 Fola (R members),
-- 10 Joy (R member, used only as a non-organiser caller for refusals);
-- 7 Gina (organiser, exchange D - two mutual pairs for the redraw-forcing case), 8 Hugo, 9 Ivy, 11 Kolo (D members).
create function pg_temp.u(n int) returns uuid
language sql immutable as $$
  select ('b0000000-0000-4000-8000-' || lpad('15' || lpad(n::text, 2, '0'), 12, '0'))::uuid
$$;

create function pg_temp.mid(ex text, nm text) returns uuid
language sql as $$
  select m.id from public.exchange_members m join public.profiles p on p.id = m.user_id
  where m.exchange_id = ex::uuid and p.display_name = nm and m.state = 'active'
$$;

do $fx$ begin
  perform pg_temp.mk_user(pg_temp.u(i), 'u430-' || i || '@example.test',
    jsonb_build_object('first_name', (array['Ada', 'Bola', 'Chi', 'Dayo', 'Eze', 'Fola', 'Gina', 'Hugo', 'Ivy', 'Joy', 'Kolo'])[i]))
  from generate_series(1, 11) i;
end $fx$;

do $fx$ begin
  perform pg_temp.try_as(pg_temp.u(1), pg_temp.mk('T430 R', true));
  perform pg_temp.try_as(pg_temp.u(7), pg_temp.mk('T430 D', true));
  if (select count(*) from public.exchanges where name in ('T430 R', 'T430 D')) <> 2 then
    raise exception 'T430 fixture: exchanges not created';
  end if;
end $fx$;

do $fx$ begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('test.ex_r', (select id::text from public.exchanges where name = 'T430 R'), true);
  perform set_config('test.ex_d', (select id::text from public.exchanges where name = 'T430 D'), true);
  -- R: Ada, Bola, Chi, Dayo, Eze, Fola, Joy (7 people: room for two leavers, and later a gift-day assignment).
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at)
    select current_setting('test.ex_r')::uuid, pg_temp.u(n), true, now() - interval '1 day' from unnest(array[2, 3, 4, 5, 6, 10]) n;
  -- D: Gina, Hugo, Ivy, Kolo (4 people, two mutual pairs once assignments are seeded directly).
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at)
    select current_setting('test.ex_d')::uuid, pg_temp.u(n), true, now() - interval '1 day' from unnest(array[8, 9, 11]) n;
end $fx$;

-- 1. Shape: the four new public functions are SECURITY DEFINER, empty search_path, closed to anon, open to signed-in.
select ok(
  (select count(*) = 4 and bool_and(p.prosecdef and p.proconfig @> array['search_path=""'])
   from pg_proc p where p.pronamespace = 'public'::regnamespace
     and p.proname in ('get_repair_status', 'fix_pairs', 'redraw_names', 'give_them_someone'))
  and not has_function_privilege('anon', 'public.get_repair_status(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.fix_pairs(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.redraw_names(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.give_them_someone(uuid, boolean)', 'execute')
  and has_function_privilege('authenticated', 'public.get_repair_status(uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.fix_pairs(uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.redraw_names(uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.give_them_someone(uuid, boolean)', 'execute'),
  'the four repair functions are SECURITY DEFINER with an empty search_path, closed to anon, open to signed-in people');

-- 2. Before any draw, get_repair_status is empty for the organiser (kind 'none' is zero rows), and a member is
-- refused outright.
select is(
  pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.get_repair_status(%L))', current_setting('test.ex_r')))
  || '/' || pg_temp.val_as(pg_temp.u(2), format('(select count(*) from public.get_repair_status(%L))', current_setting('test.ex_r'))),
  '0/0', 'before a draw, and for a non-organiser, get_repair_status is empty');

-- 3. Seed R directly with a known 7-person cycle (Ada->Bola->Dayo->Chi->Eze->Fola->Joy->Ada), as D's assignments are
-- seeded below. WHY not the real engine: test 4 needs Bola and Chi to be non-adjacent (neither gives to the other),
-- so leaving both orphans exactly two givers and two receivers; the engine's own seeded shuffle cannot be told to
-- avoid an adjacent or mutual-pair outcome, and a result that is sometimes 1 and sometimes 2 is never acceptable
-- (CLAUDE.md: no retry, no guessing at a repair's shape).
do $fx$ begin
  insert into private.assignments (exchange_id, giver_member_id, receiver_member_id, draw_round, kind) values
    (current_setting('test.ex_r')::uuid, pg_temp.mid(current_setting('test.ex_r'), 'Ada'), pg_temp.mid(current_setting('test.ex_r'), 'Bola'), 1, 'full'),
    (current_setting('test.ex_r')::uuid, pg_temp.mid(current_setting('test.ex_r'), 'Bola'), pg_temp.mid(current_setting('test.ex_r'), 'Dayo'), 1, 'full'),
    (current_setting('test.ex_r')::uuid, pg_temp.mid(current_setting('test.ex_r'), 'Dayo'), pg_temp.mid(current_setting('test.ex_r'), 'Chi'), 1, 'full'),
    (current_setting('test.ex_r')::uuid, pg_temp.mid(current_setting('test.ex_r'), 'Chi'), pg_temp.mid(current_setting('test.ex_r'), 'Eze'), 1, 'full'),
    (current_setting('test.ex_r')::uuid, pg_temp.mid(current_setting('test.ex_r'), 'Eze'), pg_temp.mid(current_setting('test.ex_r'), 'Fola'), 1, 'full'),
    (current_setting('test.ex_r')::uuid, pg_temp.mid(current_setting('test.ex_r'), 'Fola'), pg_temp.mid(current_setting('test.ex_r'), 'Joy'), 1, 'full'),
    (current_setting('test.ex_r')::uuid, pg_temp.mid(current_setting('test.ex_r'), 'Joy'), pg_temp.mid(current_setting('test.ex_r'), 'Ada'), 1, 'full');
  update public.exchanges set draw_round = 1 where id = current_setting('test.ex_r')::uuid;
end $fx$;

-- 4. In R, two people leave: Bola and Chi. A several-leavers rematch is needed (kind rematch, 2 people needing
-- someone, two leaver names, oldest-first by name). A non-organiser gets P0002.
do $fx$ begin
  perform pg_temp.val_as(pg_temp.u(2), format('(select count(*) from public.leave_exchange(%L))', current_setting('test.ex_r')));
  perform pg_temp.val_as(pg_temp.u(3), format('(select count(*) from public.leave_exchange(%L))', current_setting('test.ex_r')));
end $fx$;
select is(
  pg_temp.val_as(pg_temp.u(1), format($q$(select kind || ':' || people_needing::text || ':' || array_to_string(leaver_names, ',')
    from public.get_repair_status(%L))$q$, current_setting('test.ex_r')))
  || '/' || pg_temp.val_as(pg_temp.u(10), format('(select count(*) from public.get_repair_status(%L))', current_setting('test.ex_r'))),
  'rematch:2:Bola,Chi/0', 'two leavers in R need a several-leavers rematch, named for the organiser only');

-- 5. fix_pairs for R: a non-organiser is refused with P0002; the organiser fixes exactly 2 pairs, the other rows
-- keep their ids, and person_changed is true only for the two rematched givers, false for an uninvolved one.
-- WHY the two calls and the row-count read are separate statements: the organiser's real fix_pairs call writes two
-- new rows; a count in the same statement as that call cannot see what it just wrote (the same-statement trap).
do $fx$ begin
  perform set_config('test.rows_before_r', (select coalesce(array_agg(id order by id), '{}'::uuid[])::text
    from private.assignments where exchange_id = current_setting('test.ex_r')::uuid and superseded_at is null), true);
end $fx$;
do $fx$ begin
  perform set_config('test.fix_refused_r', pg_temp.val_as(pg_temp.u(10),
    format('(select count(*) from public.fix_pairs(%L))', current_setting('test.ex_r'))), true);
  perform set_config('test.fix_changed_r', pg_temp.val_as(pg_temp.u(1),
    format('(select people_changed::text from public.fix_pairs(%L))', current_setting('test.ex_r'))), true);
end $fx$;
select is(
  current_setting('test.fix_refused_r')
  || '/' || current_setting('test.fix_changed_r')
  || '/' || (select count(*)::text from private.assignments where exchange_id = current_setting('test.ex_r')::uuid and superseded_at is null)
  || '/' || (select bool_and(a.id::text = any (string_to_array(trim(both '{}' from current_setting('test.rows_before_r')), ',')))
             from private.assignments a
             where a.exchange_id = current_setting('test.ex_r')::uuid and a.superseded_at is null and a.kind = 'full'),
  'err:P0002:/2/5/true', 'fix_pairs refuses a non-organiser; the organiser fixes exactly 2 pairs and the other rows keep their ids');

-- 6. person_changed is true exactly for the two rematched givers, and false for someone whose row was never touched
-- (picked dynamically, since the engine's own seed decides who was originally paired with Bola or Chi).
do $fx$ begin
  perform set_config('test.untouched_r', (
    select g.user_id from public.exchange_members g
     where g.exchange_id = current_setting('test.ex_r')::uuid and g.state = 'active' and g.taking_part
       and g.id <> all (select giver_member_id from private.assignments
                         where exchange_id = current_setting('test.ex_r')::uuid and kind = 'rematch')
     limit 1
  )::text, true);
end $fx$;
select is(
  (select coalesce(bool_and(
     (pg_temp.val_as((select user_id from public.exchange_members where id = a.giver_member_id),
        format('(select person_changed from public.get_my_assignment(%L))', current_setting('test.ex_r'))) = 'true')
   ), false)
   from private.assignments a
   where a.exchange_id = current_setting('test.ex_r')::uuid and a.superseded_at is null and a.kind = 'rematch')
  || '/' || pg_temp.val_as(current_setting('test.untouched_r')::uuid,
       format('(select person_changed from public.get_my_assignment(%L))', current_setting('test.ex_r'))),
  'true/false', 'person_changed is true for both rematched givers, and false for a giver whose row was never touched');

-- 7. A second fix_pairs is 'nothing' (idempotent, no half-fix).
select is(
  pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.fix_pairs(%L))', current_setting('test.ex_r'))),
  'err:22023:nothing', 'a second fix_pairs on an already-fixed exchange refuses with 22023 (nothing)');

-- 8. Seed D directly: Gina<->Hugo and Ivy<->Kolo, two mutual pairs (a valid derangement of 4). Hugo then leaves:
-- Hugo's own row (Hugo->Gina) and the row pointing at him (Gina->Hugo) are both superseded, leaving Gina with
-- neither a giver nor a receiver role -- the GCO-011 "had drawn each other" case -- so the kind is 'redraw', never
-- 'rematch' (Gina can never be matched to herself).
do $fx$ begin
  insert into private.assignments (exchange_id, giver_member_id, receiver_member_id, draw_round, kind) values
    (current_setting('test.ex_d')::uuid, pg_temp.mid(current_setting('test.ex_d'), 'Gina'), pg_temp.mid(current_setting('test.ex_d'), 'Hugo'), 1, 'full'),
    (current_setting('test.ex_d')::uuid, pg_temp.mid(current_setting('test.ex_d'), 'Hugo'), pg_temp.mid(current_setting('test.ex_d'), 'Gina'), 1, 'full'),
    (current_setting('test.ex_d')::uuid, pg_temp.mid(current_setting('test.ex_d'), 'Ivy'), pg_temp.mid(current_setting('test.ex_d'), 'Kolo'), 1, 'full'),
    (current_setting('test.ex_d')::uuid, pg_temp.mid(current_setting('test.ex_d'), 'Kolo'), pg_temp.mid(current_setting('test.ex_d'), 'Ivy'), 1, 'full');
  update public.exchanges set draw_round = 1 where id = current_setting('test.ex_d')::uuid;
  perform pg_temp.val_as(pg_temp.u(8), format('(select count(*) from public.leave_exchange(%L))', current_setting('test.ex_d')));
end $fx$;
select is(
  pg_temp.val_as(pg_temp.u(7), format('(select kind from public.get_repair_status(%L))', current_setting('test.ex_d')))
  || '/' || pg_temp.val_as(pg_temp.u(7), format('(select count(*) from public.fix_pairs(%L))', current_setting('test.ex_d'))),
  'redraw/err:22023:nothing',
  'two people who had drawn each other force a redraw, never a rematch, and fix_pairs refuses it (22023, nothing)');

-- 9. redraw_names: refused for a non-organiser (P0002); the organiser's redraw bumps draw_round and rewrites every
-- current row (4 people, all told since every one of them has a new person after a full re-draw of 4 with 2 fixed
-- 2-cycles broken apart is not guaranteed, so only people_count and told are asserted, not identities).
-- WHY separate statements: the real redraw writes draw_round and every assignment row; a read of either in the same
-- statement as that call cannot see what it just wrote (the same-statement trap). WHY coalesce(...,'none'): kind
-- 'none' is zero rows by design (test 2), so a bare scalar subquery reads as null, not the word "none".
do $fx$ begin
  perform set_config('test.round_before_d', (select draw_round::text from public.exchanges where id = current_setting('test.ex_d')::uuid), true);
end $fx$;
do $fx$ begin
  perform set_config('test.redraw_refused_d', pg_temp.val_as(pg_temp.u(9),
    format('(select count(*) from public.redraw_names(%L))', current_setting('test.ex_d'))), true);
  perform set_config('test.redraw_count_d', pg_temp.val_as(pg_temp.u(7),
    format('(select people_count::text from public.redraw_names(%L))', current_setting('test.ex_d'))), true);
end $fx$;
select is(
  current_setting('test.redraw_refused_d')
  || '/' || current_setting('test.redraw_count_d')
  || '/' || (select (draw_round = (current_setting('test.round_before_d')::int + 1)) from public.exchanges where id = current_setting('test.ex_d')::uuid)::text
  || '/' || pg_temp.val_as(pg_temp.u(7), format('(select coalesce((select kind from public.get_repair_status(%L)), ''none''))', current_setting('test.ex_d'))),
  'err:P0002:/3/true/none', 'redraw_names refuses a non-organiser, bumps draw_round for the remaining 3 people, and leaves no repair pending');

-- 10. redraw_names refuses after the gift day (22023, event); R is still before its gift day, so first push it past
-- (kind would be 'none' there right now, which also answers 'nothing' -- the gift-day check must fire first).
-- WHY join_by_at moves too: exchanges_join_before_gift_day requires join_by_at before gift_day, and R's join_by_at
-- is still in the future (the organiser drew manually, before join_by, in test 3).
do $fx$ begin
  update public.exchanges set join_by_at = now() - interval '10 days', gift_day = current_date - 1
   where id = current_setting('test.ex_r')::uuid;
end $fx$;
select is(
  pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.redraw_names(%L))', current_setting('test.ex_r'))),
  'err:22023:event', 'redraw_names refuses once the gift day has passed (22023, event)');

-- 11. give_them_someone: with R past its gift day, Eze (not the organiser -- the organiser never leaves, GC-017)
-- leaves, orphaning whoever was buying for her. That giver is excluded from one other eligible, active, taking-part
-- member (picked dynamically: the engine's own random seed decides who the orphaned giver is, so the test cannot
-- name them in advance; this is simply some other active person, never the orphaned giver themself), so the pick
-- must land on someone else.
do $fx$ begin
  perform set_config('test.orphan_giver_r', (
    select giver_member_id from private.assignments a
    where a.exchange_id = current_setting('test.ex_r')::uuid and a.superseded_at is null
      and a.receiver_member_id = pg_temp.mid(current_setting('test.ex_r'), 'Eze')
  )::text, true);
  perform pg_temp.val_as(pg_temp.u(5), format('(select count(*) from public.leave_exchange(%L))', current_setting('test.ex_r')));
  perform set_config('test.excluded_other_r', (
    select m.id::text from public.exchange_members m
     where m.exchange_id = current_setting('test.ex_r')::uuid and m.state = 'active' and m.taking_part
       and m.id <> current_setting('test.orphan_giver_r')::uuid
     limit 1
  ), true);
  insert into public.exclusions (exchange_id, first_member_id, second_member_id)
    values (current_setting('test.ex_r')::uuid, current_setting('test.orphan_giver_r')::uuid, current_setting('test.excluded_other_r')::uuid);
end $fx$;
select is(
  pg_temp.val_as(pg_temp.u(10), format('(select count(*) from public.give_them_someone(%L))', current_setting('test.ex_r')))
  || '/' || pg_temp.val_as(pg_temp.u(1), format('(select kind from public.get_repair_status(%L))', current_setting('test.ex_r'))),
  'err:P0002:/assign', 'after the gift day, with an orphaned giver, the kind is assign and a non-organiser is refused');

-- 12. The organiser assigns: never the giver themself, never the excluded pair.
do $fx$ begin
  perform set_config('test.assign', pg_temp.val_as(pg_temp.u(1),
    format('(select people_changed::text from public.give_them_someone(%L))', current_setting('test.ex_r'))), true);
end $fx$;
select is(
  current_setting('test.assign')
  || '/' || (select count(*)::text from private.assignments
             where exchange_id = current_setting('test.ex_r')::uuid and superseded_at is null and kind = 'assignment'
               and giver_member_id = current_setting('test.orphan_giver_r')::uuid
               and (receiver_member_id = current_setting('test.orphan_giver_r')::uuid
                    or receiver_member_id = current_setting('test.excluded_other_r')::uuid))
  || '/' || pg_temp.val_as(pg_temp.u(1), format('(select coalesce((select kind from public.get_repair_status(%L)), ''none''))', current_setting('test.ex_r'))),
  '1/0/none', 'give_them_someone assigns exactly one person, never to themself or the excluded pair, leaving no repair pending');

-- 13. A second give_them_someone on R is now 'nothing' (the kind is none again): refused, writes nothing more.
select is(
  pg_temp.val_as(pg_temp.u(1), format('(select count(*) from public.give_them_someone(%L))', current_setting('test.ex_r')))
  || '/' || (select count(*)::text from private.assignments where exchange_id = current_setting('test.ex_r')::uuid and kind = 'assignment'),
  'err:22023:nothing/1', 'a second give_them_someone once nothing is needed refuses (22023, nothing) and writes nothing more');

-- 14. none_eligible: push D past its gift day too, and remove Kolo's own assignment (still an active member, just as
-- if their row had been superseded by a leave elsewhere); Kolo's old giver is left with no one to give to, and is
-- excluded from every other still-active, taking-part member, so give_them_someone refuses with none_eligible and
-- writes nothing more; the override (p_ignore_exclusions) then succeeds.
do $fx$ begin
  perform set_config('test.kolo_giver_d', (
    select giver_member_id from private.assignments a
    where a.exchange_id = current_setting('test.ex_d')::uuid and a.superseded_at is null
      and a.receiver_member_id = pg_temp.mid(current_setting('test.ex_d'), 'Kolo')
  )::text, true);
  update public.exchanges set join_by_at = now() - interval '10 days', gift_day = current_date - 1
   where id = current_setting('test.ex_d')::uuid;
  perform private.supersede_for_leaver(current_setting('test.ex_d')::uuid, pg_temp.mid(current_setting('test.ex_d'), 'Kolo'));
  insert into public.exclusions (exchange_id, first_member_id, second_member_id)
    select current_setting('test.ex_d')::uuid, current_setting('test.kolo_giver_d')::uuid, m.id
      from public.exchange_members m
     where m.exchange_id = current_setting('test.ex_d')::uuid and m.state = 'active' and m.taking_part
       and m.id <> current_setting('test.kolo_giver_d')::uuid;
end $fx$;
-- WHY the expected count is computed, not hardcoded: superseding Kolo's one row also orphans Kolo themself (they
-- lose both their own giving role and their receiving role in a 3-cycle), so more than one person may need a pick;
-- what matters is that the refusal happens first and writes nothing, and the override then fixes everyone orphaned.
select is(
  pg_temp.val_as(pg_temp.u(7), format('(select count(*) from public.give_them_someone(%L, false))', current_setting('test.ex_d')))
  || '/' || (select count(*)::text from private.assignments where exchange_id = current_setting('test.ex_d')::uuid and kind = 'assignment')
  || '/' || pg_temp.val_as(pg_temp.u(7), format('(select people_changed::text from public.give_them_someone(%L, true))', current_setting('test.ex_d'))),
  'err:22023:none_eligible/0/' || (select cardinality(o.givers)::text from private.orphans(current_setting('test.ex_d')::uuid) o),
  'nobody eligible refuses (22023, none_eligible) and writes nothing; overriding exclusions assigns everyone orphaned');

select * from finish();
rollback;
