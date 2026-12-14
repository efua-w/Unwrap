-- 530_delete_account_no_leak — slice 16 (GC-028; core rule "pair secrecy" and the organiser-visibility rule; plan docs/tasks/slice-16.md
-- round 2, M4; risk R2, R3; AC-23, AC-24, AC-26).
-- Deleting an account must not reveal who gives to whom, to the organiser, the new organiser, the person it was for, or anyone else.
-- Covers:
--   shapes             get_account_deletion_preview returns exactly the agreed columns, none of which names an address, a member, a user, an
--                      assignment, a giver or a recipient; delete_my_account returns nothing. The preview is the caller's own exchanges only.
--   mail payloads      after a drawn exchange loses a giver and an organiser hands over: every E13, E14, E16 and E26 payload holds only the
--                      agreed keys (E14's next_step only draw facts and counts), no address, and not one assignment id, member id or other
--                      member's user id.
--   Activity           the deletion of a giver writes no Activity event in the drawn exchange.
--   the draw           every other pair stands and each remaining giver still reads their own person; the person the leaver was giving to or
--                      receiving from has no pair until the organiser repairs it; the organiser still cannot read assignment rows or
--                      get a person from the draw; no API role gained a grant on the draw or the marks.
--   repairs            the organiser's repair status names the leaver as "Former member".
-- Self-contained: creates its own users inside the transaction (needs the migrations through slice 16 M4 applied, not seed.sql).
-- Everything rolls back. Names are prefixed "T530".
-- Written BEFORE the delete_account migration: until it is applied neither function exists (red).
-- Pass: "ok 1".."ok N", "1..N", no "not ok".
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(26);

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

-- u(n): 1 Gus (a giver), 2 Hari, 3 Ivy, 4 Cal, 5 Omar (organises X, not taking part), 6 Olu (organises Y and Z), 7 Quin (takes Y), 8 Xan (in Z, not taking part),
-- 9 Zoe (outsider).
create function pg_temp.u(n int) returns uuid
language sql immutable as $$
  select ('b0000000-0000-4000-8000-' || lpad('530' || lpad(n::text, 2, '0'), 12, '0'))::uuid
$$;

create function pg_temp.mkx(p_name text, p_org uuid, p_taking boolean) returns uuid
language plpgsql as $$
declare
  v uuid;
begin
  insert into public.exchanges (organiser_id, name, budget_min_kobo, budget_max_kobo, join_by_at, draw_mode, gift_day, organiser_tz, tint, approval_required)
  values (p_org, p_name, 1000000, 2000000, now() + interval '5 days', 'organiser_chooses', current_date + 20, 'Africa/Lagos', 'clay', true)
  returning id into v;
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at) values (v, p_org, p_taking, now() - interval '300 days');
  return v;
end $$;

create function pg_temp.mem(p_ex uuid, p_n int, p_joined timestamptz, p_taking boolean default true) returns uuid
language sql as $$
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at) values (p_ex, pg_temp.u(p_n), p_taking, p_joined) returning id
$$;

create function pg_temp.x(p_key text) returns uuid
language sql stable as $$ select current_setting('test.' || p_key)::uuid $$;

create function pg_temp.mid(p_ex uuid, n int) returns uuid
language sql as $$
  select m.id from public.exchange_members m where m.exchange_id = p_ex and m.user_id = pg_temp.u(n) order by m.joined_at desc limit 1
$$;

create function pg_temp.del(who int, p_handovers jsonb default '[]') returns text
language sql as $$
  select pg_temp.val_as(pg_temp.u(who), format('select count(*) from (select public.delete_my_account(%L::jsonb)) s', p_handovers::text))
$$;

do $fx$ begin
  perform pg_temp.mk_user(pg_temp.u(i), 'u530-' || i || '@example.test',
    jsonb_build_object('first_name', (array['Gus', 'Hari', 'Ivy', 'Cal', 'Omar', 'Olu', 'Quin', 'Xan', 'Zoe'])[i]))
  from generate_series(1, 9) i;
end $fx$;

-- X: drawn ring Gus -> Hari -> Ivy -> Cal -> Gus, organised by Omar. Y: Olu (takes part) with Quin. Z: Olu with Xan who does not take part.
do $fx$ begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('test.x', pg_temp.mkx('T530 X', pg_temp.u(5), false)::text, true);
  perform set_config('test.y', pg_temp.mkx('T530 Y', pg_temp.u(6), true)::text, true);
  perform set_config('test.z', pg_temp.mkx('T530 Z', pg_temp.u(6), true)::text, true);
  perform pg_temp.mem(pg_temp.x('x'), 1, now() - interval '30 days');
  perform pg_temp.mem(pg_temp.x('x'), 2, now() - interval '29 days');
  perform pg_temp.mem(pg_temp.x('x'), 3, now() - interval '28 days');
  perform pg_temp.mem(pg_temp.x('x'), 4, now() - interval '27 days');
  perform pg_temp.mem(pg_temp.x('y'), 7, now() - interval '30 days');
  perform pg_temp.mem(pg_temp.x('z'), 8, now() - interval '30 days', false);
  insert into private.assignments (exchange_id, giver_member_id, receiver_member_id, draw_round, kind)
  select pg_temp.x('x'), a.id, b.id, 1, 'full'
    from (values (1, 2), (2, 3), (3, 4), (4, 1)) v(g, r)
    join public.exchange_members a on a.exchange_id = pg_temp.x('x') and a.user_id = pg_temp.u(v.g)
    join public.exchange_members b on b.exchange_id = pg_temp.x('x') and b.user_id = pg_temp.u(v.r);
  update public.exchanges set draw_round = 1 where id = pg_temp.x('x');
end $fx$;
select set_config('test.activity0', (select count(*)::text from public.activity_events where exchange_id = pg_temp.x('x')), true);

-- 1-3. Shapes.
select is((select pg_get_function_result(to_regprocedure('public.get_account_deletion_preview()'))),
  'TABLE(exchange_id uuid, exchange_name text, you_organise boolean, drawn boolean, has_candidates boolean, organiser_name text)',
  'the preview returns exactly the agreed columns');
select ok((select pg_get_function_result(to_regprocedure('public.get_account_deletion_preview()')) !~* '(email|address|member|user|assign|giver|recipient|count)'),
  'no preview column names an address, a person id, an assignment, a giver, a recipient or a count');
select is((select pg_get_function_result(to_regprocedure('public.delete_my_account(jsonb)'))), 'void', 'delete_my_account returns nothing');

-- 4-6. The preview is the caller''s own exchanges, and the organiser''s facts are only for the organiser.
select is(pg_temp.val_as(pg_temp.u(9), 'select count(*) from public.get_account_deletion_preview()'), '0', 'an outsider''s preview is empty');
select is(pg_temp.val_as(pg_temp.u(2), 'select string_agg(exchange_name || '':'' || you_organise::text || '':'' || has_candidates::text || '':'' || organiser_name, ''|'') from public.get_account_deletion_preview()'),
  'T530 X:false:false:Omar', 'a member sees only their own exchange, with no candidates and the organiser''s first name');
select is(pg_temp.val_as(pg_temp.u(6), 'select string_agg(exchange_name || '':'' || has_candidates::text, ''|'' order by exchange_name) from public.get_account_deletion_preview()'),
  'T530 Y:true|T530 Z:false', 'the organiser sees which of their exchanges have someone to take over (never who)');

-- 7-8. Gus, a giver, and Olu, an organiser of two exchanges, delete their accounts.
select is(pg_temp.del(1), '1', 'a giver deletes their account');
select is(pg_temp.del(6, jsonb_build_array(jsonb_build_object('exchange', pg_temp.x('y'), 'member', pg_temp.mid(pg_temp.x('y'), 7)))), '1',
  'an organiser deletes their account, handing over Y and cancelling Z');

-- 9-12. Payloads: only the agreed keys, no address, no id of anything in the draw, no other member.
select is((select string_agg(distinct k, ',' order by k) from private.email_outbox o, jsonb_object_keys(o.payload) k
            where o.template = 'E16' and o.exchange_id = pg_temp.x('x')), 'exchange_id,subject_user_id', 'the repair mail carries only the exchange and the leaver');
select is((select count(*) from private.email_outbox o, jsonb_object_keys(o.payload) k
            where o.template in ('E13', 'E14', 'E26') and o.exchange_id in (pg_temp.x('y'), pg_temp.x('z')) and k not in ('exchange_id', 'subject_user_id', 'next_step', 'organiser_left_unwrap')),
  0::bigint, 'E13, E14 and E26 hold only the agreed payload keys');
select is((select count(*) from private.email_outbox o, jsonb_object_keys(o.payload -> 'next_step') k
            where o.template = 'E14' and o.exchange_id = pg_temp.x('y') and k not in ('drawn', 'draw_mode', 'draw_at', 'wishlists_in', 'wishlists_of')),
  0::bigint, 'E14''s next_step holds only draw facts and counts');
select is((select count(*) from private.email_outbox o
            where o.exchange_id in (pg_temp.x('x'), pg_temp.x('y'), pg_temp.x('z')) and o.payload::text like '%@%'), 0::bigint, 'no payload holds an address');

-- 13-14. Nothing in any payload points into the draw or at another member of X.
select is((select count(*) from private.email_outbox o
             join private.assignments a on a.exchange_id = pg_temp.x('x')
            where o.payload::text like '%' || a.id::text || '%' or o.payload::text like '%' || a.giver_member_id::text || '%'
               or o.payload::text like '%' || a.receiver_member_id::text || '%'), 0::bigint, 'no payload holds an assignment id or a member id from the draw');
select is((select count(*) from private.email_outbox o
            where o.exchange_id = pg_temp.x('x')
              and (o.payload::text like '%' || pg_temp.u(2)::text || '%' or o.payload::text like '%' || pg_temp.u(3)::text || '%' or o.payload::text like '%' || pg_temp.u(4)::text || '%')),
  0::bigint, 'no payload names the other givers and receivers');

-- 15. No Activity event in the drawn exchange came from the deletion.
select is((select count(*)::text from public.activity_events where exchange_id = pg_temp.x('x')), current_setting('test.activity0'), 'the deletion of a giver wrote no Activity event in the drawn exchange');

-- 16-19. The draw: every other pair stands; each remaining giver still reads their own person; the leaver''s two neighbours are unpaired for now.
select is(pg_temp.val_as(pg_temp.u(2), format('select display_name from public.get_my_recipient(%L)', pg_temp.x('x'))), 'Ivy', 'Hari still gives to Ivy');
select is(pg_temp.val_as(pg_temp.u(3), format('select display_name from public.get_my_recipient(%L)', pg_temp.x('x'))), 'Cal', 'Ivy still gives to Cal');
select is(pg_temp.val_as(pg_temp.u(4), format('select count(*) from public.get_my_recipient(%L)', pg_temp.x('x'))), '0', 'Cal, who was giving to Gus, has no one until the organiser repairs it');
select is(pg_temp.val_as(pg_temp.u(5), format('select count(*) from public.get_my_recipient(%L)', pg_temp.x('x'))), '0', 'the organiser is not handed a person');

-- 20-21. The organiser still cannot read assignment rows, and no API role gained a grant.
select is(pg_temp.val_as(pg_temp.u(5), 'select count(*) from private.assignments'), 'err:42501:', 'the organiser still cannot read assignment rows');
select ok(not has_table_privilege('anon', 'private.assignments', 'select, insert, update, delete')
  and not has_table_privilege('authenticated', 'private.assignments', 'select, insert, update, delete')
  and not has_table_privilege('service_role', 'private.assignments', 'select, insert, update, delete')
  and not has_table_privilege('authenticated', 'private.gift_marks', 'select, insert, update, delete')
  and not has_table_privilege('service_role', 'private.gift_marks', 'select, insert, update, delete'),
  'no API role has a grant on the draw or the marks');

-- 22. The repair status names the leaver as "Former member".
select is(pg_temp.val_as(pg_temp.u(5), format('select leaver_names::text from public.get_repair_status(%L)', pg_temp.x('x'))), '{"Former member"}',
  'the organiser''s repair status names the leaver as Former member');

-- 23-24. Superseded, never deleted or rewritten: all four draw rows still exist, two of them superseded.
select is((select count(*)::text || '/' || (count(*) filter (where superseded_at is not null))::text from private.assignments where exchange_id = pg_temp.x('x')), '4/2',
  'the draw rows are kept, the leaver''s two superseded');
select is((select count(*) from private.assignments a
             join public.exchange_members g on g.id = a.giver_member_id join public.exchange_members r on r.id = a.receiver_member_id
            where a.exchange_id = pg_temp.x('x') and a.superseded_at is null
              and ((g.user_id = pg_temp.u(2) and r.user_id = pg_temp.u(3)) or (g.user_id = pg_temp.u(3) and r.user_id = pg_temp.u(4)))), 2::bigint,
  'the two other pairs are unchanged');

-- 25-26. E26: the address only, no exchange, no pair.
select is((select count(*) from private.email_outbox where template = 'E26' and sender_id in (pg_temp.u(1), pg_temp.u(6)) and exchange_id is null and payload = '{}'::jsonb), 2::bigint,
  'each E26 carries no exchange and no payload');
select is((select count(*) from private.email_outbox where template = 'E26' and recipient_user_id is not null), 0::bigint, 'an unsent E26 is addressed by address only');

select * from finish();
rollback;
