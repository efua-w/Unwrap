-- 510_data_export — slice 16 (GC-027 Privacy, "Request a copy of my data"; GC-028 E26; plan docs/tasks/slice-16.md round 2, M2;
-- owner decisions Q3, Q10, Q11, D1; AC-17 to AC-20).
-- Covers:
--   email_outbox_template_known         gains E25 "Your data is ready" and E26 "Account deleted"; the rest still insert, an unknown code does not.
--   public.request_data_export()        42501 signed out; at most 3 requests in 24 hours (the 4th is P0429, hint export_limit, and writes nothing);
--                                       queues one E25 to the caller with a payload that carries no data at all; an anonymised caller queues nothing.
--   public.get_data_export_allowance()  how many requests the caller has left today (3 to 0), so the page can show the limit on load; the window
--                                       resets after a day; one person's count never moves another's; not callable by anon.
--   public.get_data_export(p_outbox)    service_role ONLY, and only for a CLAIMED, unsent, uncancelled E25 row (P0002 otherwise: not claimed, sent,
--                                       another template). Returns the owner of that row's own data: profile, settings, lists (live ones and
--                                       deleted ones still attached to an exchange), their live items, and the exchanges they are in. Key scan:
--                                       NO assignment, recipient, giver, mark, email, address, member or id key anywhere (AC-19); no uuid; no
--                                       other person's name; no "@". Timestamps are ISO 8601 UTC with the person's time zone stated once (Q11).
--   E26 address                         the address it was queued for (the login is gone by the time it sends) is dropped the moment the row is sent
--                                       or cancelled, by any path, and the row is re-keyed to the (anonymised) person so no address survives (D1).
-- Self-contained: creates its own users inside the transaction (needs the migrations through slice 16 M2 applied, not seed.sql).
-- Everything rolls back. Names are prefixed "T510".
-- Written BEFORE the account_emails migration: until it is applied E25 and E26 are refused by the table and the functions do not exist (red).
-- Pass: "ok 1".."ok N", "1..N", no "not ok".
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(49);

create function pg_temp.val_as(p_role text, who uuid, expr text) returns text
language plpgsql as $$
declare
  v text;
  h text;
begin
  execute format('set local role %I', p_role);
  execute format('set local request.jwt.claims = %L', json_build_object('sub', who, 'role', p_role)::text);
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

create function pg_temp.own(stmt text) returns text
language plpgsql as $$
begin
  execute stmt;
  return 'ok';
exception when others then
  return 'err:' || sqlstate;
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

-- u(n): 1 Ada (the person asking), 2 Bola (organises the family exchange), 3 Chi (a co-member), 4 Dayo (nothing of his own),
-- 5 Eze (anonymised).
create function pg_temp.u(n int) returns uuid
language sql immutable as $$
  select ('b0000000-0000-4000-8000-' || lpad('510' || lpad(n::text, 2, '0'), 12, '0'))::uuid
$$;

-- all_keys: every key at every depth of a json value.
create function pg_temp.all_keys(j jsonb) returns text[]
language plpgsql as $$
declare
  r text[] := '{}';
  k text;
  v jsonb;
begin
  if jsonb_typeof(j) = 'object' then
    for k, v in select * from jsonb_each(j) loop
      r := r || k || pg_temp.all_keys(v);
    end loop;
  elsif jsonb_typeof(j) = 'array' then
    for v in select * from jsonb_array_elements(j) loop
      r := r || pg_temp.all_keys(v);
    end loop;
  end if;
  return r;
end $$;

create function pg_temp.mem(p_ex uuid, p_n int, p_taking boolean, p_joined timestamptz) returns uuid
language sql as $$
  insert into public.exchange_members (exchange_id, user_id, taking_part, joined_at) values (p_ex, pg_temp.u(p_n), p_taking, p_joined) returning id
$$;

do $fx$ begin
  perform pg_temp.mk_user(pg_temp.u(i), 'u510-' || i || '@example.test',
    jsonb_build_object('first_name', (array['Ada', 'Bola', 'Chi', 'Dayo', 'Eze'])[i]))
  from generate_series(1, 5) i;
end $fx$;

-- Fixtures.
--   X1 "T510 Family"  organised by Bola (not taking part); Ada, Chi take part; drawn as a ring (Ada, Chi); Chi marked Ada's Kettle as got.
--   X2 "T510 Mine"    organised by Ada, nobody else.
--   Ada's lists: "T510 Birthday" (live; items Kettle live, Old deleted), "T510 Kept" (deleted, one live item, attached to X1),
--   "T510 Gone" (deleted, not attached, one item) and the ideas list "T510 Ideas" for X1.
do $fx$
declare
  v_x1 uuid;
  v_x2 uuid;
  v_ada uuid;
  v_chi uuid;
  v_kettle uuid;
  v_birthday uuid;
  v_kept uuid;
  v_asg uuid;
begin
  perform set_config('request.jwt.claims', '', true);
  insert into public.exchanges (organiser_id, name, budget_min_kobo, budget_max_kobo, join_by_at, draw_mode, gift_day, organiser_tz, tint, approval_required)
  values (pg_temp.u(2), 'T510 Family', 1000000, 2000000, now() + interval '5 days', 'organiser_chooses', current_date + 20, 'Africa/Lagos', 'clay', true)
  returning id into v_x1;
  insert into public.exchanges (organiser_id, name, budget_min_kobo, budget_max_kobo, join_by_at, draw_mode, gift_day, organiser_tz, tint, approval_required)
  values (pg_temp.u(1), 'T510 Mine', 1000000, 2000000, now() + interval '5 days', 'organiser_chooses', current_date + 20, 'Africa/Lagos', 'clay', true)
  returning id into v_x2;
  perform pg_temp.mem(v_x1, 2, false, now() - interval '300 days');
  v_ada := pg_temp.mem(v_x1, 1, true, now() - interval '30 days');
  v_chi := pg_temp.mem(v_x1, 3, true, now() - interval '29 days');
  perform pg_temp.mem(v_x2, 1, false, now() - interval '300 days');

  insert into public.wishlists (owner_id, name) values (pg_temp.u(1), 'T510 Birthday') returning id into v_birthday;
  insert into public.wishlist_items (wishlist_id, name, priority, price_kobo, note) values (v_birthday, 'T510 Kettle', 'most_wanted', 1500000, 'Red if possible') returning id into v_kettle;
  insert into public.wishlist_items (wishlist_id, name, priority, deleted_at) values (v_birthday, 'T510 Old', 'nice_to_have', now());
  insert into public.wishlists (owner_id, name, deleted_at) values (pg_temp.u(1), 'T510 Kept', now()) returning id into v_kept;
  insert into public.wishlist_items (wishlist_id, name, priority) values (v_kept, 'T510 Scarf', 'nice_to_have');
  insert into public.wishlists (owner_id, name, deleted_at) values (pg_temp.u(1), 'T510 Gone', now());
  insert into public.wishlist_items (wishlist_id, name, priority) values ((select id from public.wishlists where name = 'T510 Gone'), 'T510 Lost', 'nice_to_have');
  insert into public.wishlists (owner_id, name, kind, exchange_id) values (pg_temp.u(1), 'T510 Ideas', 'exchange_ideas', v_x1);
  insert into public.wishlist_items (wishlist_id, name, priority) values ((select id from public.wishlists where name = 'T510 Ideas'), 'T510 Idea', 'nice_to_have');
  update public.exchange_members set attached_wishlist_id = v_kept where id = v_ada;

  insert into private.assignments (exchange_id, giver_member_id, receiver_member_id, draw_round, kind)
  values (v_x1, v_chi, v_ada, 1, 'full'), (v_x1, v_ada, v_chi, 1, 'full');
  update public.exchanges set draw_round = 1 where id = v_x1;
  select a.id into v_asg from private.assignments a where a.giver_member_id = v_chi;
  insert into private.gift_marks (assignment_id, item_id) values (v_asg, v_kettle);

  update public.profiles set display_name = 'Former member', avatar_path = null, anonymised_at = now() where id = pg_temp.u(5);
end $fx$;

-- 1-3. The outbox knows E25 and E26 and still refuses an unknown code.
select is(pg_temp.own(format($q$insert into private.email_outbox (template, recipient_user_id, dedupe_key) values ('E25', %L, 'T510-t25')$q$, pg_temp.u(4))), 'ok', 'E25 is a known template');
select is(pg_temp.own(format($q$insert into private.email_outbox (template, recipient_email, sender_id, dedupe_key) values ('E26', 'nobody-510@example.test', %L, 'T510-t26')$q$, pg_temp.u(5))), 'ok', 'E26 is a known template');
select is(pg_temp.own(format($q$insert into private.email_outbox (template, recipient_user_id, dedupe_key) values ('E99', %L, 'T510-t99')$q$, pg_temp.u(4))), 'err:23514', 'an unknown template is still refused');
delete from private.email_outbox where dedupe_key in ('T510-t25', 'T510-t26');

-- 4-5. Allowance before any request: 3 left; anon cannot ask.
select is(pg_temp.val_as('authenticated', pg_temp.u(1), 'select public.get_data_export_allowance()'), '3', 'a new person has 3 requests left');
select is(pg_temp.val_as('anon', null, 'select public.get_data_export_allowance()'), 'err:42501:', 'anon cannot read the allowance');

-- 6-9. Three requests, then the limit (AC-17): the 4th is P0429 with its own hint and writes nothing.
select is(pg_temp.val_as('anon', null, 'select count(*) from (select public.request_data_export()) s'), 'err:42501:', 'anon cannot request an export');
select is(pg_temp.val_as('authenticated', pg_temp.u(1), 'select count(*) from (select public.request_data_export()) s'), '1', 'the first request works');
select is(pg_temp.val_as('authenticated', pg_temp.u(1), 'select public.get_data_export_allowance()'), '2', 'one request used, 2 left');
select is(
  pg_temp.val_as('authenticated', pg_temp.u(1), 'select count(*) from (select public.request_data_export()) s') || '/'
    || pg_temp.val_as('authenticated', pg_temp.u(1), 'select count(*) from (select public.request_data_export()) s'),
  '1/1', 'the second and third requests work');
select is(pg_temp.val_as('authenticated', pg_temp.u(1), 'select count(*) from (select public.request_data_export()) s'), 'err:P0429:export_limit',
  'the 4th request in a day is refused with the export_limit hint');
select is(
  pg_temp.val_as('authenticated', pg_temp.u(1), 'select public.get_data_export_allowance()') || '/'
    || (select count(*) from private.email_outbox where template = 'E25' and recipient_user_id = pg_temp.u(1))::text,
  '0/3', 'no allowance left, and the refused request queued nothing');

-- 10. The queued mail carries no data: no payload keys at all.
select is((select string_agg(distinct payload::text, ',') from private.email_outbox where template = 'E25' and recipient_user_id = pg_temp.u(1)), '{}',
  'a queued E25 holds no personal data in its payload');

-- 11-12. Another person''s count is independent, and the window resets after a day.
select is(pg_temp.val_as('authenticated', pg_temp.u(4), 'select public.get_data_export_allowance()'), '3', 'another person''s allowance is untouched');
update private.rate_limits set window_start = now() - interval '25 hours' where key like '%' || pg_temp.u(1)::text;
select is(
  pg_temp.val_as('authenticated', pg_temp.u(1), 'select public.get_data_export_allowance()') || '/'
    || pg_temp.val_as('authenticated', pg_temp.u(1), 'select count(*) from (select public.request_data_export()) s'),
  '3/1', 'a day later the person can ask again');

-- 13. An anonymised caller queues nothing.
select is(
  pg_temp.val_as('authenticated', pg_temp.u(5), 'select count(*) from (select public.request_data_export()) s') || '/'
    || (select count(*) from private.email_outbox where template = 'E25' and recipient_user_id = pg_temp.u(5))::text,
  '1/0', 'an anonymised caller gets no email');

-- 14-15. Privileges.
select ok(to_regprocedure('public.request_data_export()') is not null
  and to_regprocedure('public.get_data_export_allowance()') is not null
  and has_function_privilege('authenticated', to_regprocedure('public.request_data_export()'), 'execute')
  and has_function_privilege('authenticated', to_regprocedure('public.get_data_export_allowance()'), 'execute')
  and not has_function_privilege('anon', to_regprocedure('public.request_data_export()'), 'execute')
  and not has_function_privilege('anon', to_regprocedure('public.get_data_export_allowance()'), 'execute'),
  'the two caller-facing functions are authenticated only');
select ok(to_regprocedure('public.get_data_export(uuid)') is not null
  and has_function_privilege('service_role', to_regprocedure('public.get_data_export(uuid)'), 'execute')
  and not has_function_privilege('authenticated', to_regprocedure('public.get_data_export(uuid)'), 'execute')
  and not has_function_privilege('anon', to_regprocedure('public.get_data_export(uuid)'), 'execute'),
  'get_data_export is service_role only (AC-20)');

-- Claim the due rows the way the sender does, then read the export of the claimed rows.
-- WHY the other pending rows are cancelled first: claim_due_emails takes at most 50 rows, and a database that already holds queued mail
-- (a dev stack) could fill the batch before this person's row. The change rolls back with everything else.
update private.email_outbox set cancelled_at = now() where sent_at is null and cancelled_at is null and template <> 'E25';
select set_config('test.ada_row', (select id::text from private.email_outbox where template = 'E25' and recipient_user_id = pg_temp.u(1) order by created_at, id limit 1), true);
select set_config('test.claimed', (select count(*)::text from (select id from public.claim_due_emails(50)) c), true);
select set_config('test.export', coalesce((select public.get_data_export(current_setting('test.ada_row')::uuid)::text), 'null'), true);
select ok(current_setting('test.claimed')::int > 0 and current_setting('test.export') <> 'null', 'the sender claims the row, then reads the export');

-- 17-18. Authenticated and anon are refused outright.
select is(pg_temp.val_as('authenticated', pg_temp.u(1), format('select public.get_data_export(%L)', current_setting('test.ada_row'))), 'err:42501:', 'authenticated cannot read an export');
select is(pg_temp.val_as('anon', null, format('select public.get_data_export(%L)', current_setting('test.ada_row'))), 'err:42501:', 'anon cannot read an export');

-- 19-21. The shape: exactly these top-level keys, stated zone, ISO UTC stamp.
select is((select string_agg(k, ',' order by k) from jsonb_object_keys(current_setting('test.export')::jsonb) k),
  'exchanges,generated_at,profile,settings,time_zone,wishlists', 'the export has exactly the agreed top-level keys');
select is(current_setting('test.export')::jsonb ->> 'time_zone', 'Africa/Lagos', 'the person''s time zone is stated once');
select ok((current_setting('test.export')::jsonb ->> 'generated_at') ~ '^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$', 'timestamps are ISO 8601 UTC');

-- 22-25. Their own content: live and kept lists, live items; the exchanges they are in.
select is((select string_agg(w ->> 'name', '|' order by w ->> 'name') from jsonb_array_elements(current_setting('test.export')::jsonb -> 'wishlists') w),
  'T510 Birthday|T510 Ideas|T510 Kept', 'live lists, ideas lists and kept (deleted but attached) lists; a deleted detached list is not included');
select is((select string_agg(i ->> 'name', '|' order by i ->> 'name')
             from jsonb_array_elements(current_setting('test.export')::jsonb -> 'wishlists') w,
                  jsonb_array_elements(w -> 'items') i where w ->> 'name' = 'T510 Birthday'),
  'T510 Kettle', 'only live items are included');
select is((select string_agg(x ->> 'name' || ':' || (x ->> 'you_organise'), '|' order by x ->> 'name') from jsonb_array_elements(current_setting('test.export')::jsonb -> 'exchanges') x),
  'T510 Family:false|T510 Mine:true', 'their exchanges, and whether they organise them');
select is(current_setting('test.export')::jsonb #>> '{profile,display_name}', 'Ada', 'the profile carries their name');

-- 26-31. What must NOT be in it (AC-19): the key scan, ids, other people, addresses, marks.
-- BC6 (owner 2026-12-06): the export now carries the person's OWN account email as profile.email, because E25 promises it. Nothing else
-- about addresses changed: the scan below allows that one key and still refuses every other address-like key.
select is((select count(*) from unnest(pg_temp.all_keys(current_setting('test.export')::jsonb)) k
            where k ~* '(assign|recipient|giver|mark|address|member|reserv|got_it)' or (k ~* 'email' and k <> 'email')), 0::bigint,
  'no key names an assignment, recipient, giver, mark, address or member, and the only email key is the plain one');
select is((select count(*) from jsonb_path_query(current_setting('test.export')::jsonb, '$.**.email')), 1::bigint,
  'the key email appears exactly once in the whole export');
select is(current_setting('test.export')::jsonb #>> '{profile,email}', 'u510-1@example.test', 'the account email is present and is the caller''s own (BC6)');
select is((select count(*) from unnest(pg_temp.all_keys(current_setting('test.export')::jsonb)) k where k = 'id' or k like '%\_id'), 0::bigint, 'no id key');
select is(current_setting('test.export') ~ '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}', false, 'no uuid appears anywhere in the export');
select is((select count(*) from regexp_matches(current_setting('test.export'), '@', 'g')), 1::bigint, 'exactly one address appears in the export: the caller''s own');
select is(current_setting('test.export') ~ '(Bola|Chi|Dayo|Eze)', false, 'no other person''s name appears in the export');
select is(current_setting('test.export') ~* '(got it|got_it|marked)', false, 'no got-it mark appears in the export');

-- 32-35. get_data_export refuses any row that is not a claimed, unsent E25 (P0002), and reads only that row's own person.
insert into private.email_outbox (template, recipient_user_id, dedupe_key, claimed_until) values ('E25', pg_temp.u(4), 'T510-dayo-claimed', now() + interval '10 minutes');
insert into private.email_outbox (template, recipient_user_id, dedupe_key) values ('E25', pg_temp.u(4), 'T510-dayo-unclaimed');
insert into private.email_outbox (template, recipient_user_id, dedupe_key, claimed_until, sent_at) values ('E25', pg_temp.u(4), 'T510-dayo-sent', now() + interval '10 minutes', now());
insert into private.email_outbox (template, recipient_user_id, dedupe_key, claimed_until) values ('E09', pg_temp.u(4), 'T510-dayo-e09', now() + interval '10 minutes');
select is(pg_temp.val_as('service_role', null, format($q$select jsonb_array_length(public.get_data_export(%L) -> 'wishlists')$q$,
  (select id from private.email_outbox where dedupe_key = 'T510-dayo-claimed'))), '0', 'the export is of the row''s own person: Dayo has no lists');
select is(pg_temp.val_as('service_role', null, format($q$select public.get_data_export(%L) #>> '{profile,email}'$q$,
  (select id from private.email_outbox where dedupe_key = 'T510-dayo-claimed'))), 'u510-4@example.test', 'and the account email in it is Dayo''s, not Ada''s (BC6)');
select is(pg_temp.val_as('service_role', null, format('select public.get_data_export(%L)', (select id from private.email_outbox where dedupe_key = 'T510-dayo-unclaimed'))),
  'err:P0002:', 'an unclaimed row is refused');
select is(pg_temp.val_as('service_role', null, format('select public.get_data_export(%L)', (select id from private.email_outbox where dedupe_key = 'T510-dayo-sent'))),
  'err:P0002:', 'a sent row is refused');
select is(pg_temp.val_as('service_role', null, format('select public.get_data_export(%L)', (select id from private.email_outbox where dedupe_key = 'T510-dayo-e09'))),
  'err:P0002:', 'another template is refused');

-- 36-40. E26 holds the address only until it is sent or cancelled (D1): then it is dropped and the row points at the anonymised person.
insert into private.email_outbox (template, recipient_email, sender_id, dedupe_key) values ('E26', 'gone-510-a@example.test', pg_temp.u(5), 'T510-e26-a');
insert into private.email_outbox (template, recipient_email, sender_id, dedupe_key) values ('E26', 'gone-510-b@example.test', pg_temp.u(5), 'T510-e26-b');
insert into private.email_outbox (template, recipient_email, sender_id, dedupe_key) values ('E26', 'gone-510-c@example.test', pg_temp.u(5), 'T510-e26-c');
select is((select recipient_email from private.email_outbox where dedupe_key = 'T510-e26-a'), 'gone-510-a@example.test', 'an unsent E26 keeps the address it will be sent to');
select is(pg_temp.val_as('service_role', null, format('select count(*) from (select public.mark_email_result(%L)) s', (select id from private.email_outbox where dedupe_key = 'T510-e26-a'))),
  '1', 'the sender reports the E26 as sent');
select is((select (recipient_email is null)::text || '/' || (recipient_user_id = pg_temp.u(5))::text || '/' || (sent_at is not null)::text
             from private.email_outbox where dedupe_key = 'T510-e26-a'),
  'true/true/true', 'a sent E26 drops the address and points at the anonymised person');
update private.email_outbox set cancelled_at = now() where dedupe_key = 'T510-e26-b';
select is((select (recipient_email is null)::text || '/' || (recipient_user_id = pg_temp.u(5))::text from private.email_outbox where dedupe_key = 'T510-e26-b'),
  'true/true', 'a cancelled E26 (any path) drops the address too');
select is((select recipient_email from private.email_outbox where dedupe_key = 'T510-e26-c'), 'gone-510-c@example.test', 'an E26 still waiting to be sent is untouched');

-- 41. The rule is for E26 only: another template sent to an address keeps its recipient.
insert into private.email_outbox (template, recipient_email, dedupe_key) values ('E06', 'invitee-510@example.test', 'T510-e06');
update private.email_outbox set sent_at = now() where dedupe_key = 'T510-e06';
select is((select recipient_email from private.email_outbox where dedupe_key = 'T510-e06'), 'invitee-510@example.test', 'only E26 drops its address on sending');

-- 42-44. Pair secrecy: the draw and the marks are still closed to every API role, and still hold the rows the export refused to show.
select ok(not has_table_privilege('authenticated', 'private.assignments', 'select') and not has_table_privilege('service_role', 'private.assignments', 'select')
  and not has_table_privilege('authenticated', 'private.gift_marks', 'select') and not has_table_privilege('service_role', 'private.gift_marks', 'select'),
  'the draw and the marks are still closed to API roles');
select is((select count(*) from private.assignments a join public.exchanges e on e.id = a.exchange_id where e.name = 'T510 Family'), 2::bigint,
  'the export left the draw as it was');
select is((select count(*) from private.gift_marks), 1::bigint, 'and the marks as they were');

select * from finish();
rollback;
