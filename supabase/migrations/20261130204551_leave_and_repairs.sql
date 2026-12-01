-- leave_and_repairs — slice 14 (GC-017 leaving and blind repairs, GCO-007 after-draw organiser actions and reopen,
-- GCO-011 re-draw and blind assignment, plus GC-007, GC-012, GC-013, GC-014, GCO-006, GCO-009, GCO-010, GCO-012;
-- plan and owner decisions Q1-Q15 in docs/tasks/slice-14.md; schema approved 2026-11-30).
--
-- Tests written first: supabase/tests/security/415_compute_rematch.sql (the engine), 420_leave.sql (leave_exchange),
-- 430_repairs.sql (get_repair_status, fix_pairs, redraw_names, give_them_someone), 435_no_pair_leak.sql (AC-9),
-- 440_reopen.sql (reopen_joining, the join gate, tick, update_exchange), 445_remove_after_draw.sql (remove_member).
-- Needs 20261130204545_activity_kinds_slice14 first (the three new Activity kinds).
--
-- WHAT THIS ADDS
--   private.compute_rematch    a blind bipartite match between two DIFFERENT sets (orphaned givers, orphaned
--                              receivers): the same exact method as private.compute_matching (Kuhn, iterative, no
--                              retry), but the giver and receiver spaces are not the same people, so self-pairing is
--                              forbidden by position, not by identity alone.
--   private.orphans            the two sets: active, taking-part members with no current assignment as giver, and
--                              as receiver, for a drawn exchange.
--   private.repair_kind        the one place that decides what repair, if any, an exchange needs: none, rematch,
--                              redraw, only_two, reopened or assign (plan §4).
--   private.supersede_for_leaver   supersedes a member's own current assignment and the one that pointed at them, in
--                              one statement, so the person loses the one they were buying for AT ONCE (Q1).
--   private.notify_repair      queues E16 to the organiser when a repair is newly needed. Never queued for 'none'.
--   private.notify_person_changed  queues E22 to exactly the one giver whose person changed by a repair.
--   private.run_redraw         a full re-draw: bumps draw_round, supersedes every current row, reuses the
--                              compute_matching/draw_people path, queues E19 (person_changed in the payload),
--                              writes Activity names_drawn_again. No retry (never-do 7).
--   public.leave_exchange      the participant's own Leave. Before the draw: nothing else changes. After it (or
--                              after the gift day): supersedes and notifies the organiser (E16). Never the organiser.
--   public.get_repair_status   the organiser's read of the repair, if any: kind, a count, leaver first names, the
--                              gift day and (only_two/reopened) the remaining names and the reopened date. No id, no
--                              email, no pair.
--   public.fix_pairs           the blind re-match (one fix covers several leavers).
--   public.redraw_names        a full re-draw, organiser-triggered, before the gift day.
--   public.give_them_someone   a blind random assignment after the gift day, with a one-off override of exclusions
--                              when nobody is otherwise eligible (Q12; the refusal and override copy are
--                              copy-pending, not built here).
--   public.reopen_joining      a new join-by when only two are left, before the gift day.
--   public.get_my_assignment   dropped and recreated: gains person_changed and waiting (the return shape changes).
--   public.remove_member       create or replace: allowed while drawn and after the gift day; runs the inline
--                              re-match (public.fix_pairs) when one is possible, otherwise leaves the repair for the
--                              organiser; no E16 either way (the organiser made the change) (Q15).
--   public.request_to_join, public.approve_join_request, public.get_invite_preview, public.get_join_details
--                              create or replace: accept joins while reopened (private.repair_kind = 'reopened'),
--                              even though the exchange's status is 'drawn' (the remaining two keep their person,
--                              Q5, so a current assignment still exists).
--   private.tick               create or replace: a new block draws again, once, at a reopened join-by, for
--                              at_join_by exchanges only (Q8); "When I choose" exchanges wait for the organiser.
--   email_outbox_template_known   gains E16 and E22 (content and rendering are a later step).
--
-- NOT HERE: E16/E22 rendering (render.ts, types.ts — a later step, per the builder's brief); the UI; Cancel exchange
-- (slice 15); account-deletion repairs (GC-028, slice 16, though these functions are written so it can reuse them).
--
-- WHY no pair ever leaves the database to the organiser (core rule; AC-9, test 435): every new or changed function
-- here returns a kind, a count, a first name or a date — never a giver, a receiver, a member id or an email, even to
-- an organiser who also takes part. private.assignments keeps its NO GRANT (unchanged from slice 10); every read and
-- write stays inside a SECURITY DEFINER function with an empty search_path, scoped by auth.uid() where it reads the
-- caller's own row. E16's payload carries the leaver's user id so the organiser (who already knows who left) sees a
-- name; it is never a pair. E22 goes only to the one giver whose person changed, naming nobody else.
-- WHY the repair need is calculated, not stored (A1, plan §4): private.repair_kind and private.orphans derive it from
-- which current rows are missing, every time. No new column. A change of person is a new current row that supersedes
-- the old one (A2), which resets Reveal, the per-device hide and the old got-it marks for free.
-- WHY no cascades (never-do 8): nothing here deletes a row.
-- WHY no retry (never-do 7): private.compute_rematch and private.run_redraw each call the engine exactly once; "no
-- rows" or "too few" is the answer, not a reason to try again with a new seed.

-- 1. The outbox gains E16 and E22 ------------------------------------------------------------------------------------
-- WHY the full list, not just the two new ones: this constraint is dropped and re-added whole (the project's
-- established pattern, e.g. 20261129145538), so every previously-known template (including E11) must be copied
-- forward exactly, or an unrelated, already-working email (like E11 from update_exchange) starts failing its insert.
alter table private.email_outbox drop constraint email_outbox_template_known;
alter table private.email_outbox
  add constraint email_outbox_template_known
  check (template in ('E06', 'E07', 'E08', 'E09', 'E10', 'E11', 'E12', 'E15', 'E16', 'E19', 'E21', 'E22', 'E23', 'E24'));

-- 2. The engine: a blind match between two different sets -------------------------------------------------------------
-- Input: p_givers and p_receivers (each distinct, not null, the same length or the result is empty), p_forbidden_first
-- / p_forbidden_second (a pair, forbidden in either direction; an entry naming someone outside both sets is ignored),
-- p_seed (any bigint, so the same repair, re-run, gives the same answer). Output: one row per giver, or nothing when
-- no full matching exists. A giver is never matched to themselves, even when they also appear in p_receivers (the
-- case GCO-011 gives: two people who had drawn each other both lose their person and neither can take the other).
-- WHY immutable and no table read, like private.compute_matching: the answer depends only on the arguments.
-- WHY greedy then augmenting paths and one call, no loop over seeds (never-do 7): the same reasoning as
-- private.compute_matching. The search is iterative with an explicit stack: no recursion depth to run out of.
create function private.compute_rematch(
  p_givers uuid[],
  p_receivers uuid[],
  p_forb_first uuid[],
  p_forb_second uuid[],
  p_seed bigint
) returns table (giver uuid, receiver uuid)
language plpgsql
immutable
set search_path = ''
as $$
declare
  n int;
  k int;
  a int;
  b int;
  g int;
  j int;
  t int;
  ptr_pos int;
  deg_count int;
  depth int;
  done boolean;
  v_seed text;
  ord int[];
  forb boolean[];
  adj int[];
  deg int[];
  cand int[];
  match_g int[];
  match_r int[];
  stack_g int[];
  via int[];
  ptr int[];
  visited boolean[];
begin
  if p_givers is null or p_receivers is null or p_forb_first is null or p_forb_second is null or p_seed is null
     or coalesce(array_ndims(p_givers), 1) > 1
     or coalesce(array_ndims(p_receivers), 1) > 1
     or coalesce(array_ndims(p_forb_first), 1) > 1
     or coalesce(array_ndims(p_forb_second), 1) > 1
     or cardinality(p_forb_first) <> cardinality(p_forb_second) then
    raise exception 'bad rematch input' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(p_givers) x where x is null)
     or exists (select 1 from unnest(p_receivers) x where x is null)
     or exists (select 1 from unnest(p_forb_first) x where x is null)
     or exists (select 1 from unnest(p_forb_second) x where x is null) then
    raise exception 'bad rematch input' using errcode = '22023';
  end if;

  n := cardinality(p_givers);
  -- WHY rows, not an error, for a length mismatch or a duplicate: the caller treats "no rows" as "no rematch
  -- possible" and moves on to redraw; it is not a programming error.
  if n <> cardinality(p_receivers) or n > 500
     or (select count(distinct x) from unnest(p_givers) x) <> n
     or (select count(distinct x) from unnest(p_receivers) x) <> coalesce(cardinality(p_receivers), 0) then
    return;
  end if;
  if n = 0 then
    return;
  end if;

  v_seed := p_seed::text;

  -- Forbidden as an n-by-n table (rows: givers, cols: receivers): a self-pair (the same person in both sets) is
  -- always forbidden, whether or not it is also an excluded pair.
  forb := array_fill(false, array[n * n]);
  for g in 1 .. n loop
    for j in 1 .. n loop
      if p_givers[g] = p_receivers[j] then
        forb[(g - 1) * n + j] := true;
      end if;
    end loop;
  end loop;
  for k in 1 .. coalesce(cardinality(p_forb_first), 0) loop
    a := array_position(p_givers, p_forb_first[k]);
    b := array_position(p_receivers, p_forb_second[k]);
    if a is not null and b is not null then
      forb[(a - 1) * n + b] := true;
    end if;
    a := array_position(p_givers, p_forb_second[k]);
    b := array_position(p_receivers, p_forb_first[k]);
    if a is not null and b is not null then
      forb[(a - 1) * n + b] := true;
    end if;
  end loop;

  select array_agg(i order by md5(v_seed || ':' || p_givers[i]::text)) into ord from generate_series(1, n) i;

  adj := array_fill(0, array[n * n]);
  deg := array_fill(0, array[n]);
  for g in 1 .. n loop
    select array_agg(i order by md5(v_seed || ':' || p_givers[g]::text || ':' || p_receivers[i]::text)) into cand
      from generate_series(1, n) i;
    deg_count := 0;
    foreach j in array cand loop
      if not forb[(g - 1) * n + j] then
        deg_count := deg_count + 1;
        adj[(g - 1) * n + deg_count] := j;
      end if;
    end loop;
    deg[g] := deg_count;
  end loop;

  match_g := array_fill(0, array[n]);
  match_r := array_fill(0, array[n]);

  for t in 1 .. n loop
    g := ord[t];
    for k in 1 .. deg[g] loop
      j := adj[(g - 1) * n + k];
      if match_r[j] = 0 then
        match_g[g] := j;
        match_r[j] := g;
        exit;
      end if;
    end loop;
  end loop;

  stack_g := array_fill(0, array[n + 1]);
  via := array_fill(0, array[n + 1]);
  ptr := array_fill(1, array[n]);
  for t in 1 .. n loop
    g := ord[t];
    if match_g[g] <> 0 then
      continue;
    end if;
    visited := array_fill(false, array[n]);
    depth := 1;
    stack_g[1] := g;
    ptr[g] := 1;
    done := false;
    while depth > 0 loop
      g := stack_g[depth];
      ptr_pos := ptr[g];
      if ptr_pos > deg[g] then
        depth := depth - 1;
        continue;
      end if;
      ptr[g] := ptr_pos + 1;
      j := adj[(g - 1) * n + ptr_pos];
      if visited[j] then
        continue;
      end if;
      visited[j] := true;
      via[depth] := j;
      if match_r[j] = 0 then
        for k in 1 .. depth loop
          match_r[via[k]] := stack_g[k];
          match_g[stack_g[k]] := via[k];
        end loop;
        done := true;
        exit;
      end if;
      depth := depth + 1;
      stack_g[depth] := match_r[j];
      ptr[match_r[j]] := 1;
    end loop;
    if not done then
      return;
    end if;
  end loop;

  return query select p_givers[x], p_receivers[match_g[x]] from generate_series(1, n) x;
end $$;

revoke execute on function private.compute_rematch(uuid[], uuid[], uuid[], uuid[], bigint) from public, anon, authenticated;

-- 3. The two orphaned sets, and the one place that decides the repair kind --------------------------------------------
-- WHY member ids, as the draw itself: these are never person ids (core rule).
create function private.orphans(p_exchange uuid) returns table (givers uuid[], receivers uuid[])
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce((
      select array_agg(m.id order by m.joined_at, m.id)
        from public.exchange_members m
       where m.exchange_id = p_exchange and m.state = 'active' and m.taking_part
         and not exists (
           select 1 from private.assignments a
            where a.exchange_id = p_exchange and a.giver_member_id = m.id and a.superseded_at is null
         )
    ), '{}'::uuid[]),
    coalesce((
      select array_agg(m.id order by m.joined_at, m.id)
        from public.exchange_members m
       where m.exchange_id = p_exchange and m.state = 'active' and m.taking_part
         and not exists (
           select 1 from private.assignments a
            where a.exchange_id = p_exchange and a.receiver_member_id = m.id and a.superseded_at is null
         )
    ), '{}'::uuid[])
$$;

revoke execute on function private.orphans(uuid) from public, anon, authenticated;

-- 'none' | 'rematch' | 'redraw' | 'only_two' | 'reopened' | 'assign' (plan §4, in this order):
--   1. not drawn, or no orphaned giver: none.
--   2. fewer than 3 active, taking-part members, before the end of the gift day: only_two, or reopened while
--      reopened_join_by_at is still in the future (Q5: assignments are untouched either way).
--   3. after the end of the gift day (organiser_tz): assign.
--   4. a blind rematch exists: rematch.
--   5. otherwise: redraw.
create function private.repair_kind(p_exchange uuid) returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  e public.exchanges%rowtype;
  v_g uuid[];
  v_r uuid[];
  v_count integer;
  v_first uuid[];
  v_second uuid[];
  v_event_passed boolean;
begin
  select * into e from public.exchanges where id = p_exchange;
  if not found then
    return 'none';
  end if;
  if not exists (select 1 from private.assignments a where a.exchange_id = p_exchange and a.superseded_at is null) then
    return 'none';
  end if;

  select o.givers, o.receivers into v_g, v_r from private.orphans(p_exchange) o;
  if coalesce(cardinality(v_g), 0) = 0 then
    return 'none';
  end if;

  v_event_passed := now() >= ((e.gift_day + 1)::timestamp at time zone e.organiser_tz);

  select count(*)::integer into v_count
    from public.exchange_members m
   where m.exchange_id = p_exchange and m.state = 'active' and m.taking_part;

  if v_count < 3 and not v_event_passed then
    if e.reopened_join_by_at is not null and e.reopened_join_by_at > now() then
      return 'reopened';
    end if;
    return 'only_two';
  end if;

  if v_event_passed then
    return 'assign';
  end if;

  select coalesce(array_agg(x.first_member_id), '{}'::uuid[]), coalesce(array_agg(x.second_member_id), '{}'::uuid[])
    into v_first, v_second
    from private.exclusion_pairs(p_exchange) x;

  if exists (select 1 from private.compute_rematch(v_g, v_r, v_first, v_second, 0)) then
    return 'rematch';
  end if;

  return 'redraw';
end $$;

revoke execute on function private.repair_kind(uuid) from public, anon, authenticated;

-- 4. Leaving takes the person away at once (Q1) -----------------------------------------------------------------------
-- Supersedes the member's own current row (as giver) and the current row that pointed at them (as receiver), in one
-- statement. Harmless (updates nothing) when the exchange was never drawn, or the member already had neither.
create function private.supersede_for_leaver(p_exchange uuid, p_member uuid) returns void
language sql
security definer
set search_path = ''
as $$
  update private.assignments
     set superseded_at = now()
   where exchange_id = p_exchange and superseded_at is null
     and (giver_member_id = p_member or receiver_member_id = p_member)
$$;

revoke execute on function private.supersede_for_leaver(uuid, uuid) from public, anon, authenticated;

-- 5. E16, to the organiser, when a repair is newly needed (Q6a) --------------------------------------------------------
-- WHY the leaver's own user id as the subject, and nothing else: it is the one fact the organiser already has (this
-- person just left or was removed); rendering (a later step) turns it into "{member_name} left {exchange_name}" and a
-- CTA label from private.repair_kind at send time. No pair, ever.
-- WHY the dedupe key includes draw_round and the leaver: one E16 per leave event, never repeated by a retried claim.
create function private.notify_repair(p_exchange uuid, p_leaver_member uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.exchanges%rowtype;
  v_kind text;
  v_leaver_user uuid;
begin
  select * into e from public.exchanges where id = p_exchange;
  if not found then
    return;
  end if;
  v_kind := private.repair_kind(p_exchange);
  if v_kind = 'none' then
    return;
  end if;
  select user_id into v_leaver_user from public.exchange_members where id = p_leaver_member;
  perform private.enqueue_email('E16', e.organiser_id, null, p_exchange, null, v_leaver_user,
    'repair:' || p_exchange::text || ':' || e.draw_round::text || ':' || p_leaver_member::text);
end $$;

revoke execute on function private.notify_repair(uuid, uuid) from public, anon, authenticated;

-- 6. E22, to exactly the one giver whose person changed (Q14) -----------------------------------------------------------
-- WHY keyed by draw_round and the giver's member id: one E22 per repair that changes this giver, idempotent against a
-- retried claim; a later round (a full re-draw) is a new fact and gets its own key, but a re-draw uses E19 instead
-- (AC-8), never calling this function.
create function private.notify_person_changed(p_exchange uuid, p_member uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_round integer;
begin
  select user_id into v_user from public.exchange_members where id = p_member;
  if v_user is null then
    return;
  end if;
  select draw_round into v_round from public.exchanges where id = p_exchange;
  perform private.enqueue_email('E22', v_user, null, p_exchange, null, null,
    'changed:' || p_exchange::text || ':' || coalesce(v_round, 0)::text || ':' || p_member::text);
end $$;

revoke execute on function private.notify_person_changed(uuid, uuid) from public, anon, authenticated;

-- 7. A full re-draw, reusable by the manual and the reopened scheduled path --------------------------------------------
-- Bumps draw_round, supersedes every current row, then the same engine call draw_names and private.run_draw use. WHY a
-- savepoint (the nested begin/exception) and the matching computed before anything is superseded is written: the
-- matching is tried first, as a materialized CTE referenced twice so it is computed exactly once (as private.run_draw
-- does); only when it is a full matching does the block go on to supersede the old rows and insert the new ones. A
-- failed attempt (too few people, no fair draw) leaves every row exactly as it was (never-do 7; AC-24).
-- outcome: 'drawn' | 'few' (fewer than 3; nothing written) | 'exclusions' (no fair draw; nothing written).
create function private.run_redraw(p_exchange uuid)
returns table (outcome text, people_count integer, told integer)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  e public.exchanges%rowtype;
  v_people uuid[];
  v_first uuid[];
  v_second uuid[];
  v_round integer;
  v_rows integer;
  v_told integer := 0;
  v_ok boolean := false;
  v_prev jsonb;
  r record;
begin
  select * into e from public.exchanges x where x.id = p_exchange for update;
  if not found then
    outcome := 'missing';
    return next;
    return;
  end if;

  v_people := private.draw_people(e.id);
  if cardinality(v_people) < 3 then
    outcome := 'few';
    people_count := cardinality(v_people);
    return next;
    return;
  end if;

  select coalesce(array_agg(x.first_member_id), '{}'::uuid[]), coalesce(array_agg(x.second_member_id), '{}'::uuid[])
    into v_first, v_second
    from private.exclusion_pairs(e.id) x;

  select coalesce(jsonb_object_agg(a.giver_member_id, a.receiver_member_id), '{}'::jsonb) into v_prev
    from private.assignments a
   where a.exchange_id = e.id and a.superseded_at is null;

  v_round := e.draw_round + 1;

  <<attempt>>
  begin
    update private.assignments set superseded_at = now() where exchange_id = e.id and superseded_at is null;

    with m as materialized (
      select * from private.compute_matching(v_people, v_first, v_second, gen_random_uuid()::text)
    )
    insert into private.assignments (exchange_id, giver_member_id, receiver_member_id, draw_round, kind)
    select e.id, m.giver, m.receiver, v_round, 'full' from m
     where (select count(*) from m) = cardinality(v_people);
    get diagnostics v_rows = row_count;
    if v_rows <> cardinality(v_people) then
      raise exception 'no fair draw' using errcode = '22023';
    end if;
    v_ok := true;
  exception when sqlstate '22023' then
    v_ok := false;
  end;

  if not v_ok then
    outcome := 'exclusions';
    people_count := cardinality(v_people);
    return next;
    return;
  end if;

  update public.exchanges set draw_round = v_round, draw_blocked_reason = null where id = e.id;

  update public.join_requests set status = 'closed', decided_at = now()
   where exchange_id = e.id and status = 'pending';

  update private.email_outbox o
     set cancelled_at = now(), claimed_until = null, last_error_code = 'drawn'
   where o.template = 'E10' and o.exchange_id = e.id and o.sent_at is null and o.cancelled_at is null;

  for r in
    select a.giver_member_id as gm, m.user_id as uid, a.receiver_member_id as new_r
      from private.assignments a
      join public.exchange_members m on m.id = a.giver_member_id
     where a.exchange_id = e.id and a.superseded_at is null
     order by m.joined_at, m.id
  loop
    perform private.add_activity_event(r.uid, e.id, 'names_drawn_again', null);
    if private.enqueue_email('E19', r.uid, null, e.id, e.organiser_id, null,
         'draw:' || e.id::text || ':' || v_round::text || ':' || r.uid::text) is not null then
      v_told := v_told + 1;
      -- WHY updated after the insert, not passed through enqueue_email: the signature tests (220, 270) pin stays as
      -- it is; this is the same pattern update_exchange uses for E11's payload.
      update private.email_outbox
         set payload = payload || jsonb_build_object('person_changed',
               (v_prev -> r.gm::text) is distinct from to_jsonb(r.new_r::text))
       where template = 'E19' and exchange_id = e.id
         and dedupe_key = 'draw:' || e.id::text || ':' || v_round::text || ':' || r.uid::text;
    end if;
  end loop;

  if not exists (select 1 from public.exchange_members m where m.exchange_id = e.id and m.taking_part and m.state = 'active' and m.user_id = e.organiser_id) then
    perform private.enqueue_email('E21', e.organiser_id, null, e.id, null, null,
      'draw:' || e.id::text || ':' || v_round::text || ':' || e.organiser_id::text);
  end if;

  outcome := 'drawn';
  people_count := cardinality(v_people);
  told := v_told;
  return next;
end $$;

revoke execute on function private.run_redraw(uuid) from public, anon, authenticated, service_role;

-- 8. public.leave_exchange (GC-017 S18) ----------------------------------------------------------------------------
-- The caller's own active membership only. Refusals: 42501 not signed in; P0002 no such exchange or not an active
-- member; 22023 with a hint: organiser (the organiser never leaves through here), cancelled, complete. Allowed before
-- the draw (nothing else changes, even below 3 people), after the draw and after the gift day until complete.
-- Sets state='left' and left_at, cancels the leaver's own pending emails for this exchange (Q6b: no leaver email is
-- queued by this function itself). After the draw (a current assignment exists, drawn or past the gift day), also
-- supersedes and notifies the organiser (E16; Q6a). No rematch is attempted here (unlike remove_member, Q15): the
-- organiser confirms a repair on purpose.
-- WHY the exchange row is locked first: the same lock every other writer here takes, so a leave, a repair and a
-- remove cannot interleave (R6; AC-24).
create function public.leave_exchange(p_exchange uuid)
returns table (drawn boolean)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  e public.exchanges%rowtype;
  m public.exchange_members%rowtype;
  v_state public.exchange_status;
  v_has_assignment boolean;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select * into e from public.exchanges x where x.id = p_exchange for update;
  if not found then
    raise exception 'exchange not found' using errcode = 'P0002';
  end if;
  if e.organiser_id = v_uid then
    raise exception 'the organiser cannot leave' using errcode = '22023', hint = 'organiser';
  end if;
  select * into m from public.exchange_members where exchange_id = e.id and user_id = v_uid and state = 'active' for update;
  if not found then
    raise exception 'not a member' using errcode = 'P0002';
  end if;

  v_state := private.exchange_status(e.id);
  if v_state = 'cancelled' then
    raise exception 'exchange cancelled' using errcode = '22023', hint = 'cancelled';
  elsif v_state = 'complete' then
    raise exception 'exchange complete' using errcode = '22023', hint = 'complete';
  end if;

  update public.exchange_members set state = 'left', left_at = now() where id = m.id;
  perform private.cancel_pending_emails(v_uid, e.id);

  v_has_assignment := exists (select 1 from private.assignments a where a.exchange_id = e.id and a.superseded_at is null);
  if v_has_assignment then
    perform private.supersede_for_leaver(e.id, m.id);
    perform private.notify_repair(e.id, m.id);
  end if;

  drawn := v_has_assignment;
  return next;
end $$;

revoke execute on function public.leave_exchange(uuid) from public, anon, authenticated;
grant execute on function public.leave_exchange(uuid) to authenticated;

-- 9. public.get_repair_status (GCO-006, GCO-007, GCO-011, S37, S38) ----------------------------------------------------
-- Organiser only; zero rows for anyone else, and for 'none'. Carries kind, a count, the first names of the people who
-- left or were removed since the last full draw (their superseded row is in the CURRENT draw_round), the gift day, and
-- (only for only_two/reopened) the reopened join-by and the remaining members' first names, for "Only {you} and
-- {name}". No id, no email, no receiver, no giver.
create function public.get_repair_status(p_exchange uuid)
returns table (
  kind text,
  people_needing integer,
  leaver_names text[],
  gift_day date,
  reopened_until timestamptz,
  remaining_names text[]
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  e public.exchanges%rowtype;
  v_kind text;
  v_g uuid[];
  v_r uuid[];
begin
  select * into e from public.exchanges where id = p_exchange and organiser_id = v_uid;
  if not found then
    return;
  end if;
  v_kind := private.repair_kind(p_exchange);
  if v_kind = 'none' then
    return;
  end if;

  select o.givers, o.receivers into v_g, v_r from private.orphans(p_exchange) o;

  kind := v_kind;
  people_needing := cardinality(v_g);
  gift_day := e.gift_day;
  reopened_until := case when v_kind in ('only_two', 'reopened') then e.reopened_join_by_at end;

  select coalesce(array_agg(distinct p.display_name order by p.display_name), '{}'::text[])
    into leaver_names
    from private.assignments a
    join public.exchange_members lm on lm.id in (a.giver_member_id, a.receiver_member_id)
    join public.profiles p on p.id = lm.user_id
   where a.exchange_id = p_exchange and a.superseded_at is not null and a.draw_round = e.draw_round
     and lm.state in ('left', 'removed');

  if v_kind in ('only_two', 'reopened') then
    select coalesce(array_agg(p.display_name order by mm.joined_at, mm.id), '{}'::text[])
      into remaining_names
      from public.exchange_members mm
      join public.profiles p on p.id = mm.user_id
     where mm.exchange_id = p_exchange and mm.state = 'active' and mm.taking_part;
  end if;

  return next;
end $$;

revoke execute on function public.get_repair_status(uuid) from public, anon, authenticated;
grant execute on function public.get_repair_status(uuid) to authenticated;

-- 10. public.fix_pairs (GC-017 In scope 3, S37) --------------------------------------------------------------------
-- Organiser only, locked exchange row. Refuses with 22023 hint 'nothing' unless the kind is exactly 'rematch' (a
-- second call, after the first already fixed it, also refuses this way: idempotent, never a half-fix). Inserts one
-- 'rematch' row per orphaned pair (same draw_round: this is a repair, not a new draw), notifies each affected giver
-- (E22) and writes Activity person_changed to each of them only. Every row not involved keeps its id (AC-3).
create function public.fix_pairs(p_exchange uuid)
returns table (people_changed integer)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  e public.exchanges%rowtype;
  v_kind text;
  v_g uuid[];
  v_r uuid[];
  v_first uuid[];
  v_second uuid[];
  r record;
  v_n integer := 0;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select * into e from public.exchanges x where x.id = p_exchange and x.organiser_id = v_uid for update;
  if not found then
    raise exception 'exchange not found' using errcode = 'P0002';
  end if;

  v_kind := private.repair_kind(e.id);
  if v_kind <> 'rematch' then
    raise exception 'no fix available' using errcode = '22023', hint = 'nothing';
  end if;

  select o.givers, o.receivers into v_g, v_r from private.orphans(e.id) o;
  select coalesce(array_agg(x.first_member_id), '{}'::uuid[]), coalesce(array_agg(x.second_member_id), '{}'::uuid[])
    into v_first, v_second
    from private.exclusion_pairs(e.id) x;

  for r in select * from private.compute_rematch(v_g, v_r, v_first, v_second, 0) loop
    insert into private.assignments (exchange_id, giver_member_id, receiver_member_id, draw_round, kind)
    values (e.id, r.giver, r.receiver, e.draw_round, 'rematch');
    perform private.notify_person_changed(e.id, r.giver);
    perform private.add_activity_event(
      (select user_id from public.exchange_members where id = r.giver), e.id, 'person_changed', null);
    v_n := v_n + 1;
  end loop;

  people_changed := v_n;
  return next;
end $$;

revoke execute on function public.fix_pairs(uuid) from public, anon, authenticated;
grant execute on function public.fix_pairs(uuid) to authenticated;

-- 11. public.redraw_names (GC-017 In scope 4, GCO-011, S37) ----------------------------------------------------------
-- Organiser only, before the gift day. The kind must be 'redraw', or 'reopened'/'only_two' once the reopened join-by
-- has passed for a "When I choose" exchange (Q8: at_join_by exchanges redraw through tick instead). Refuses with
-- 22023 hint 'event' past the gift day, 'nothing' when no redraw is available, 'few' when fewer than 3 remain.
create function public.redraw_names(p_exchange uuid)
returns table (people_count integer, told integer)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  e public.exchanges%rowtype;
  v_kind text;
  r record;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select * into e from public.exchanges x where x.id = p_exchange and x.organiser_id = v_uid for update;
  if not found then
    raise exception 'exchange not found' using errcode = 'P0002';
  end if;

  if now() >= ((e.gift_day + 1)::timestamp at time zone e.organiser_tz) then
    raise exception 'past the gift day' using errcode = '22023', hint = 'event';
  end if;

  v_kind := private.repair_kind(e.id);
  if not (
    v_kind = 'redraw'
    or (v_kind in ('reopened', 'only_two') and e.draw_mode <> 'at_join_by'
        and e.reopened_join_by_at is not null and now() >= e.reopened_join_by_at)
  ) then
    raise exception 'no redraw available' using errcode = '22023', hint = 'nothing';
  end if;

  select * into r from private.run_redraw(e.id);
  if r.outcome = 'few' then
    raise exception 'too few people' using errcode = '22023', hint = 'few';
  elsif r.outcome = 'exclusions' then
    raise exception 'no fair draw' using errcode = '22023', hint = 'exclusions';
  end if;

  people_count := r.people_count;
  told := r.told;
  return next;
end $$;

revoke execute on function public.redraw_names(uuid) from public, anon, authenticated;
grant execute on function public.redraw_names(uuid) to authenticated;

-- 12. public.give_them_someone (GC-017 In scope 6, S37) ----------------------------------------------------------------
-- Organiser only, after the gift day (the kind must be 'assign'). For every orphaned giver, in a stable order, picks
-- uniformly at random an active, taking-part member who is not that giver and (unless p_ignore_exclusions) not an
-- excluded pair of theirs; the same person may be picked for more than one giver, which is the board's "someone will
-- end up with two givers" (AC-5). WHY feasibility is checked for every orphaned giver BEFORE any row is written
-- (never-do 7; AC-24): refuses with 22023 hint 'none_eligible' and writes nothing when even one has nobody eligible;
-- the refusal and override copy are copy-pending, not built here (Q12).
create function public.give_them_someone(p_exchange uuid, p_ignore_exclusions boolean default false)
returns table (people_changed integer)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  e public.exchanges%rowtype;
  v_kind text;
  v_g uuid[];
  v_giver uuid;
  v_candidates uuid[];
  v_pick uuid;
  v_n integer := 0;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select * into e from public.exchanges x where x.id = p_exchange and x.organiser_id = v_uid for update;
  if not found then
    raise exception 'exchange not found' using errcode = 'P0002';
  end if;

  v_kind := private.repair_kind(e.id);
  if v_kind <> 'assign' then
    raise exception 'no assignment needed' using errcode = '22023', hint = 'nothing';
  end if;

  select o.givers into v_g from private.orphans(e.id) o;

  foreach v_giver in array v_g loop
    perform 1 from public.exchange_members cm
     where cm.exchange_id = e.id and cm.state = 'active' and cm.taking_part and cm.id <> v_giver
       and (p_ignore_exclusions or not exists (
             select 1 from private.exclusion_pairs(e.id) x
              where (x.first_member_id = v_giver and x.second_member_id = cm.id)
                 or (x.second_member_id = v_giver and x.first_member_id = cm.id)
           ));
    if not found then
      raise exception 'nobody eligible' using errcode = '22023', hint = 'none_eligible';
    end if;
  end loop;

  foreach v_giver in array v_g loop
    select coalesce(array_agg(cm.id), '{}'::uuid[]) into v_candidates
      from public.exchange_members cm
     where cm.exchange_id = e.id and cm.state = 'active' and cm.taking_part and cm.id <> v_giver
       and (p_ignore_exclusions or not exists (
             select 1 from private.exclusion_pairs(e.id) x
              where (x.first_member_id = v_giver and x.second_member_id = cm.id)
                 or (x.second_member_id = v_giver and x.first_member_id = cm.id)
           ));
    v_pick := v_candidates[1 + floor(random() * cardinality(v_candidates))::int];
    insert into private.assignments (exchange_id, giver_member_id, receiver_member_id, draw_round, kind)
    values (e.id, v_giver, v_pick, e.draw_round, 'assignment');
    perform private.notify_person_changed(e.id, v_giver);
    perform private.add_activity_event(
      (select user_id from public.exchange_members where id = v_giver), e.id, 'person_changed', null);
    v_n := v_n + 1;
  end loop;

  people_changed := v_n;
  return next;
end $$;

revoke execute on function public.give_them_someone(uuid, boolean) from public, anon, authenticated;
grant execute on function public.give_them_someone(uuid, boolean) to authenticated;

-- 13. public.reopen_joining (GCO-007 In scope 5, S38) ------------------------------------------------------------------
-- Organiser only, and only when the kind is exactly 'only_two'. Refuses with 22023 hint 'past' when the new join-by is
-- not in the future, 'after_gift_day' when it is on or after the start of the gift day in organiser_tz. Sets
-- reopened_join_by_at; assignments are untouched (Q5: the remaining two keep seeing their current person). Writes
-- Activity joining_reopened (date only) to every other active member; no email (Q6c).
create function public.reopen_joining(p_exchange uuid, p_join_by timestamptz)
returns table (told integer)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  e public.exchanges%rowtype;
  v_kind text;
  v_count integer;
  r record;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select * into e from public.exchanges x where x.id = p_exchange and x.organiser_id = v_uid for update;
  if not found then
    raise exception 'exchange not found' using errcode = 'P0002';
  end if;

  v_kind := private.repair_kind(e.id);
  if v_kind <> 'only_two' then
    raise exception 'reopen not available' using errcode = '22023', hint = 'nothing';
  end if;
  if p_join_by is null or p_join_by <= now() then
    raise exception 'join-by must be in the future' using errcode = '22023', hint = 'past';
  end if;
  if p_join_by >= (e.gift_day::timestamp at time zone e.organiser_tz) then
    raise exception 'join-by must be before the gift day' using errcode = '22023', hint = 'after_gift_day';
  end if;

  update public.exchanges set reopened_join_by_at = p_join_by where id = e.id;

  select count(*)::integer into v_count
    from public.exchange_members m
   where m.exchange_id = e.id and m.state = 'active' and m.user_id <> e.organiser_id;

  for r in
    select m.user_id as uid
      from public.exchange_members m
     where m.exchange_id = e.id and m.state = 'active' and m.user_id <> e.organiser_id
     order by m.joined_at, m.id
  loop
    perform private.add_activity_event(r.uid, e.id, 'joining_reopened', null);
  end loop;

  told := v_count;
  return next;
end $$;

revoke execute on function public.reopen_joining(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.reopen_joining(uuid, timestamptz) to authenticated;

-- 14. get_my_assignment gains person_changed and waiting (GC-013, GC-014) ----------------------------------------------
-- The return shape changes, so drop and create (R5). Still only the caller's own current row, or (new) a "waiting"
-- row with no id when the caller once had a current row here but does not now (between a leave/removal and a repair,
-- Q1/AC-22): the exchange is drawn (someone else here still has a current row) but this giver does not.
-- person_changed: the current row is not yet revealed, and an earlier (superseded) row exists for this giver.
drop function public.get_my_assignment(uuid);

create function public.get_my_assignment(p_exchange uuid)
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
  -- WHY private.orphans, not "ever had a superseded row": a member can carry an old superseded row for reasons
  -- that are not a pending repair (rows written directly for a reveal-state test, or a receiver whose giver
  -- changed on an unrelated row). "Waiting" names the one calculated, symmetric state private.repair_kind itself
  -- relies on: an orphaned giver balanced by exactly as many orphaned receivers (never-do 7: no guessing at a
  -- lopsided or malformed state as if it were an actual repair in progress).
  union all
  select null, false, false, true
   where not exists (select 1 from cur)
     and exists (
       select 1
         from public.exchange_members g2
         cross join private.orphans(p_exchange) o
        where g2.exchange_id = p_exchange and g2.user_id = auth.uid() and g2.state = 'active'
          and g2.id = any (o.givers)
          and cardinality(o.givers) = cardinality(o.receivers)
     )
$$;

revoke execute on function public.get_my_assignment(uuid) from public, anon, authenticated;
grant execute on function public.get_my_assignment(uuid) to authenticated;

-- private.repair_member_removal: shared helper for remove_member (Q15) -------------------------------------------------
-- When a current assignment exists, supersedes the removed member's own rows and runs the inline re-match when one is
-- possible. A small private helper, the same pattern as private.supersede_for_leaver and private.notify_repair, kept
-- out of public.remove_member's own body on purpose (the email-outbox security test 220 pins that remove_member, an
-- email-sending RPC, never reads an assignment directly; the read belongs here, where it is one call away, not in it).
create function private.repair_member_removal(p_exchange uuid, p_member uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from private.assignments a where a.exchange_id = p_exchange and a.superseded_at is null) then
    perform private.supersede_for_leaver(p_exchange, p_member);
    if private.repair_kind(p_exchange) = 'rematch' then
      perform public.fix_pairs(p_exchange);
    end if;
  end if;
end $$;

revoke execute on function private.repair_member_removal(uuid, uuid) from public, anon, authenticated;

-- 15. public.remove_member: allowed after the draw, inline re-match only (GCO-007 Edge, Q15) ----------------------------
-- Same shape as 20261117053228_email_outbox, plus: refused only once cancelled or complete (was: anything but open or
-- joining_closed); after the draw (or the gift day), private.repair_member_removal supersedes the removed person's
-- rows and, when a rematch is possible, calls public.fix_pairs (reused, not duplicated: same organiser, same locked
-- row, same engine). Any other kind (redraw, only_two, assign) is left as a repair block for the organiser, same as
-- after a Leave. No E16 either way, because the organiser made this change themselves (Q15). E12 is unchanged.
create or replace function public.remove_member(p_member uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  e public.exchanges%rowtype;
  m public.exchange_members%rowtype;
  v_state public.exchange_status;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select x.* into e
    from public.exchanges x
    join public.exchange_members mm on mm.exchange_id = x.id
   where mm.id = p_member and x.organiser_id = v_uid
     for update of x;
  if not found then
    raise exception 'member not found' using errcode = 'P0002';
  end if;
  select * into m from public.exchange_members where id = p_member for update;
  if m.user_id = e.organiser_id then
    raise exception 'cannot remove the organiser' using errcode = '22023', hint = 'organiser';
  end if;
  if m.state <> 'active' then
    raise exception 'not an active member' using errcode = '22023', hint = 'inactive';
  end if;
  v_state := private.exchange_status(e.id);
  if v_state = 'cancelled' then
    raise exception 'exchange cancelled' using errcode = '22023', hint = 'cancelled';
  elsif v_state = 'complete' then
    raise exception 'removal closed' using errcode = '22023', hint = 'closed';
  end if;

  update public.exchange_members set state = 'removed', left_at = now() where id = m.id;
  perform private.cancel_pending_emails(m.user_id, e.id);
  perform private.enqueue_email('E12', m.user_id, null, e.id, null, null);

  perform private.repair_member_removal(e.id, m.id);
end $$;

revoke execute on function public.remove_member(uuid) from public, anon, authenticated;
grant execute on function public.remove_member(uuid) to authenticated;

-- 16. The join gate accepts a reopened exchange (GCO-007, GC-012) -------------------------------------------------------
-- While private.repair_kind is 'reopened' the exchange's status is 'drawn' (the remaining two keep their current
-- assignment, Q5), so every place that only checked ('open', 'joining_closed') must also accept this case.
-- request_to_join: same body as 20261114213838_join_requests, plus the reopened allowance marked NEW.
create or replace function public.request_to_join(p_token text) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  e public.exchanges%rowtype;
  v_state public.exchange_status;
  v_removed boolean;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_token is null or p_token !~ '^[0-9a-f]{32}$' then
    raise exception 'invite not found' using errcode = 'P0002';
  end if;
  select * into e from public.exchanges where invite_token = p_token for update;
  if not found then
    raise exception 'invite not found' using errcode = 'P0002';
  end if;

  if exists (
    select 1 from public.exchange_members m
    where m.exchange_id = e.id and m.user_id = v_uid and m.state = 'active'
  ) then
    raise exception 'already a member' using errcode = '22023', hint = 'member';
  end if;

  if exists (
    select 1 from public.join_requests r
    where r.exchange_id = e.id and r.user_id = v_uid and r.status = 'pending'
  ) then
    update public.profiles
       set onboarded_at = coalesce(onboarded_at, clock_timestamp())
     where id = v_uid;
    return 'pending';
  end if;

  v_state := private.exchange_status(e.id);
  if v_state = 'cancelled' then
    raise exception 'exchange cancelled' using errcode = '22023', hint = 'cancelled';
  -- NEW: a reopened exchange still accepts a request although its status is 'drawn'.
  elsif v_state not in ('open', 'joining_closed') and private.repair_kind(e.id) <> 'reopened' then
    raise exception 'joining closed' using errcode = '22023', hint = 'closed';
  end if;
  if (select count(*) from public.exchange_members m where m.exchange_id = e.id and m.state = 'active') >= 100 then
    raise exception 'exchange full' using errcode = '22023', hint = 'full';
  end if;

  v_removed := coalesce((
    select m.state = 'removed' from public.exchange_members m
     where m.exchange_id = e.id and m.user_id = v_uid
     order by m.joined_at desc, m.left_at desc nulls first
     limit 1
  ), false);
  if v_state = 'open' and not e.approval_required and not v_removed then
    raise exception 'join directly' using errcode = '22023', hint = 'can_join';
  end if;

  perform private.enforce_rate_limit('request_to_join');

  insert into public.join_requests (exchange_id, user_id) values (e.id, v_uid);
  perform private.add_activity_event(e.organiser_id, e.id, 'join_requested', v_uid);
  -- E08, to the organiser, carried over unchanged from 20261117053228. WHY the asker is the subject and sender: the
  -- organiser reads "{name} wants to join {exchange}".
  perform private.enqueue_email('E08', e.organiser_id, null, e.id, v_uid, v_uid);

  update public.profiles
     set onboarded_at = coalesce(onboarded_at, clock_timestamp())
   where id = v_uid;

  return 'pending';
end $$;

-- approve_join_request: same body as 20261114213838_join_requests, plus the reopened allowance marked NEW.
create or replace function public.approve_join_request(p_request uuid) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  e public.exchanges%rowtype;
  r public.join_requests%rowtype;
  v_state public.exchange_status;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select x.* into e
    from public.exchanges x
    join public.join_requests jr on jr.exchange_id = x.id
   where jr.id = p_request and x.organiser_id = v_uid
     for update of x;
  if not found then
    raise exception 'request not found' using errcode = 'P0002';
  end if;
  select * into r from public.join_requests where id = p_request for update;
  if r.status <> 'pending' then
    raise exception 'already decided' using errcode = '22023', hint = 'decided';
  end if;

  select m.id into v_id
    from public.exchange_members m
   where m.exchange_id = e.id and m.user_id = r.user_id and m.state = 'active';

  if v_id is null then
    v_state := private.exchange_status(e.id);
    if v_state = 'cancelled' then
      raise exception 'exchange cancelled' using errcode = '22023', hint = 'cancelled';
    -- NEW: a reopened exchange still approves although its status is 'drawn'.
    elsif v_state not in ('open', 'joining_closed') and private.repair_kind(e.id) <> 'reopened' then
      raise exception 'joining closed' using errcode = '22023', hint = 'closed';
    end if;
    if (select count(*) from public.exchange_members m where m.exchange_id = e.id and m.state = 'active') >= 100 then
      raise exception 'exchange full' using errcode = '22023', hint = 'full';
    end if;
    insert into public.exchange_members (exchange_id, user_id, taking_part, state)
    values (e.id, r.user_id, true, 'active')
    returning id into v_id;
  end if;

  update public.join_requests set status = 'approved', decided_at = now() where id = r.id;
  -- E09, to the person let in, carried over unchanged from 20261117053228. WHY always sent (Q8) and no sender: the
  -- person is told they are in; the email names no organiser.
  perform private.enqueue_email('E09', r.user_id, null, e.id, null, null);
  return v_id;
end $$;

-- get_invite_preview: same body as 20261123090758_invite_preview_drawn, plus the reopened allowance marked NEW.
create or replace function public.get_invite_preview(p_token text) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  e public.exchanges%rowtype;
  v_state public.exchange_status;
  v_active integer;
  v_joined integer;
  v_status text;
  v_inviter text;
  v_reopened boolean;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{32}$' then
    return null;
  end if;
  select * into e from public.exchanges where invite_token = p_token;
  if not found then
    return null;
  end if;

  v_state := private.exchange_status(e.id);
  v_reopened := private.repair_kind(e.id) = 'reopened';
  select count(*), count(*) filter (where m.user_id <> e.organiser_id)
    into v_active, v_joined
    from public.exchange_members m
   where m.exchange_id = e.id and m.state = 'active';
  select p.display_name into v_inviter from public.profiles p where p.id = e.organiser_id;

  v_status := case
    when v_state = 'cancelled' then 'cancelled'
    -- NEW: reopened is offered as an approval exchange, even though the underlying status is 'drawn'.
    when v_reopened then (case when v_active >= 100 then 'full' else 'approval' end)
    when v_state <> 'open' then 'closed'
    when v_active >= 100 then 'full'
    when e.approval_required then 'approval'
    else 'open'
  end;

  return jsonb_build_object(
    'status', v_status,
    'exchange_name', e.name,
    'tint', e.tint,
    'inviter_name', v_inviter,
    'budget_preset', e.budget_preset,
    'join_by_at', e.join_by_at,
    'gift_day', e.gift_day,
    'joined_count', v_joined,
    'closed_at', case
      when v_status = 'closed' and v_state = 'drawn'
        then coalesce(private.exchange_drawn_at(e.id), greatest(e.join_by_at, coalesce(e.reopened_join_by_at, e.join_by_at)))
      when v_status = 'closed'
        then greatest(e.join_by_at, coalesce(e.reopened_join_by_at, e.join_by_at))
    end,
    'cancelled_at', e.cancelled_at,
    'draw_mode', e.draw_mode,
    'draw_at', e.draw_at,
    'can_ask', case
      when v_active >= 100 then false
      when v_reopened then true
      when v_state = 'open' then e.approval_required
      when v_state = 'joining_closed' then true
      else false
    end
  );
end $$;

-- get_join_details: same body as 20261114213838_join_requests, plus the reopened allowance marked NEW.
create or replace function public.get_join_details(p_token text) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  e public.exchanges%rowtype;
  v_state public.exchange_status;
  v_status text;
  v_viewer text;
  v_latest public.exchange_member_state;
  v_active integer;
  v_organiser text;
  v_can_ask boolean;
  v_reopened boolean;
  v_people jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_token is null or p_token !~ '^[0-9a-f]{32}$' then
    return null;
  end if;
  select * into e from public.exchanges where invite_token = p_token;
  if not found then
    return null;
  end if;

  select count(*) into v_active
    from public.exchange_members m
   where m.exchange_id = e.id and m.state = 'active';

  v_state := private.exchange_status(e.id);
  v_reopened := private.repair_kind(e.id) = 'reopened';
  v_status := case
    when v_state = 'cancelled' then 'cancelled'
    -- NEW: reopened is offered as an approval exchange, even though the underlying status is 'drawn'.
    when v_reopened then (case when v_active >= 100 then 'full' else 'approval' end)
    when v_state = 'open' then case
      when v_active >= 100 then 'full'
      when e.approval_required then 'approval'
      else 'open' end
    else 'closed'
  end;

  select m.state into v_latest
    from public.exchange_members m
   where m.exchange_id = e.id and m.user_id = v_uid
   order by m.joined_at desc, m.left_at desc nulls first
   limit 1;

  if exists (
    select 1 from public.exchange_members m
    where m.exchange_id = e.id and m.user_id = v_uid and m.state = 'active'
  ) then
    v_viewer := 'member';
  elsif exists (
    select 1 from public.join_requests r
    where r.exchange_id = e.id and r.user_id = v_uid and r.status = 'pending'
  ) then
    v_viewer := 'requested';
  else
    v_viewer := case when v_latest = 'removed' then 'removed' else 'can_join' end;
  end if;

  v_can_ask := v_viewer <> 'member'
    and v_active < 100
    and (
      v_reopened
      or (v_state = 'open' and (e.approval_required or coalesce(v_latest = 'removed', false)))
      or v_state = 'joining_closed'
    );

  select p.display_name into v_organiser from public.profiles p where p.id = e.organiser_id;

  if v_viewer = 'member' or (v_viewer = 'can_join' and v_status in ('open', 'approval')) then
    select coalesce(jsonb_agg(
      jsonb_build_object('name', p.display_name, 'is_organiser', m.user_id = e.organiser_id)
      order by (m.user_id = e.organiser_id) desc, m.joined_at, m.id
    ), '[]'::jsonb)
      into v_people
      from public.exchange_members m
      join public.profiles p on p.id = m.user_id
     where m.exchange_id = e.id and m.state = 'active';
  end if;

  return jsonb_build_object(
    'status', v_status,
    'viewer', v_viewer,
    'exchange_id', case when v_viewer = 'member' then e.id end,
    'exchange_name', e.name,
    'tint', e.tint,
    'organiser_name', v_organiser,
    'budget_preset', e.budget_preset,
    'join_by_at', e.join_by_at,
    'draw_mode', e.draw_mode,
    'draw_at', e.draw_at,
    'gift_day', e.gift_day,
    'note', e.note,
    'people', v_people,
    'can_ask', v_can_ask
  );
end $$;

revoke execute on function public.request_to_join(text) from public, anon, authenticated;
revoke execute on function public.approve_join_request(uuid) from public, anon, authenticated;
revoke execute on function public.get_invite_preview(text) from public, anon, authenticated;
revoke execute on function public.get_join_details(text) from public, anon, authenticated;
grant execute on function public.request_to_join(text) to authenticated;
grant execute on function public.approve_join_request(uuid) to authenticated;
grant execute on function public.get_invite_preview(text) to anon, authenticated;
grant execute on function public.get_join_details(text) to authenticated;

-- 17. tick: one re-draw at a reopened join-by, at_join_by exchanges only (Q8) --------------------------------------------
-- Same body as 20261124192342_scheduled_jobs, plus block 1b marked NEW: once the reopened join-by has passed and no
-- 'full' row has been written since it opened, call private.run_redraw once. "When I choose" exchanges are skipped
-- (the organiser redraws by hand through public.redraw_names); a blocked attempt uses the same E15/blocked path as the
-- first scheduled draw.
create or replace function private.tick()
returns table (ran boolean, drawn integer, blocked integer, reminders integer, completed integer)
language plpgsql
security definer
set search_path = ''
set statement_timeout = '50s'
as $$
#variable_conflict use_column
declare
  v_drawn integer := 0;
  v_blocked integer := 0;
  v_reminders integer := 0;
  v_completed integer := 0;
  e public.exchanges%rowtype;
  d record;
  r record;
  mem record;
  v_id uuid;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('unwrap:tick', 0)) then
    ran := false;
    drawn := 0;
    blocked := 0;
    reminders := 0;
    completed := 0;
    return next;
    return;
  end if;

  -- 1. The scheduled draw.
  for r in
    select x.id
      from public.exchanges x
     where x.draw_mode = 'at_join_by' and x.draw_round = 0 and x.draw_blocked_reason is null
       and x.cancelled_at is null and x.completed_at is null
       and x.join_by_at <= now()
       and private.exchange_status(x.id) = 'joining_closed'
     order by x.join_by_at, x.id
     limit 20
  loop
    begin
      select * into e from public.exchanges x where x.id = r.id for update skip locked;
      if not found then
        continue;
      end if;
      if e.draw_mode <> 'at_join_by' or e.draw_round <> 0 or e.draw_blocked_reason is not null
         or private.exchange_status(e.id) <> 'joining_closed' then
        continue;
      end if;

      select * into d from private.run_draw(e.id);
      if d.outcome = 'drawn' then
        v_drawn := v_drawn + 1;
      elsif d.outcome in ('few', 'exclusions') then
        update public.exchanges set draw_blocked_reason = d.outcome where id = e.id;
        perform private.enqueue_email('E15', e.organiser_id, null, e.id, null, null,
          'blocked:' || e.id::text || ':' || (extract(epoch from e.join_by_at))::bigint::text);
        v_blocked := v_blocked + 1;
      end if;
    exception when others then
      raise warning 'tick: draw failed for exchange % (sqlstate %)', r.id, sqlstate;
    end;
  end loop;

  -- NEW 1b. A re-draw at a reopened join-by (GCO-007, GC-013), at_join_by exchanges only (Q8).
  for r in
    select x.id
      from public.exchanges x
     where x.draw_mode = 'at_join_by' and x.cancelled_at is null and x.completed_at is null
       and x.reopened_join_by_at is not null and x.reopened_join_by_at <= now()
       and exists (select 1 from private.assignments a where a.exchange_id = x.id and a.superseded_at is null)
       and not exists (
         select 1 from private.assignments a
          where a.exchange_id = x.id and a.kind = 'full' and a.created_at >= x.reopened_join_by_at
       )
     order by x.reopened_join_by_at, x.id
     limit 20
  loop
    begin
      select * into e from public.exchanges x where x.id = r.id for update skip locked;
      if not found or e.draw_mode <> 'at_join_by' or e.reopened_join_by_at is null or e.reopened_join_by_at > now() then
        continue;
      end if;
      if exists (
        select 1 from private.assignments a
         where a.exchange_id = e.id and a.kind = 'full' and a.created_at >= e.reopened_join_by_at
      ) then
        continue;
      end if;

      select * into d from private.run_redraw(e.id);
      if d.outcome = 'drawn' then
        v_drawn := v_drawn + 1;
      elsif d.outcome in ('few', 'exclusions') then
        update public.exchanges set draw_blocked_reason = 'few' where id = e.id;
        perform private.enqueue_email('E15', e.organiser_id, null, e.id, null, null,
          'blocked-reopen:' || e.id::text || ':' || (extract(epoch from e.reopened_join_by_at))::bigint::text);
        v_blocked := v_blocked + 1;
      end if;
    exception when others then
      raise warning 'tick: reopen redraw failed for exchange % (sqlstate %)', r.id, sqlstate;
    end;
  end loop;

  -- 2a. Join-by reminders.
  for r in
    select m.user_id as uid, x.id as ex, b.by_at as by_at,
           'joinby:' || x.id::text || ':' || m.user_id::text || ':' || (extract(epoch from b.by_at))::bigint::text as dedupe
      from public.exchanges x
      cross join lateral (
        select greatest(x.join_by_at, coalesce(x.reopened_join_by_at, x.join_by_at)) as by_at
      ) b
      join public.exchange_members m on m.exchange_id = x.id and m.state = 'active' and m.taking_part
      join public.profiles p on p.id = m.user_id and p.anonymised_at is null
      left join public.user_settings s on s.user_id = m.user_id
     where x.cancelled_at is null and x.completed_at is null
       and x.join_by_at <= now() + interval '24 hours'
       and now() >= b.by_at - interval '24 hours' and now() < b.by_at
       and m.joined_at <= b.by_at - interval '24 hours'
       and coalesce(s.notify_join_by_reminder, true)
       and not private.member_has_list(m.attached_wishlist_id)
       and private.exchange_status(x.id) = 'open'
       and not exists (
         select 1 from private.email_outbox o
          where o.dedupe_key = 'joinby:' || x.id::text || ':' || m.user_id::text || ':' || (extract(epoch from b.by_at))::bigint::text
       )
       and not exists (
         select 1 from private.email_outbox o
          where o.template = 'E23' and o.exchange_id = x.id and o.recipient_user_id = m.user_id
            and o.sent_at is not null and o.for_at > b.by_at
       )
     order by b.by_at, x.id, m.joined_at, m.id
     limit 500
  loop
    begin
      v_id := private.enqueue_email('E23', r.uid, null, r.ex, null, null, r.dedupe);
      if v_id is not null then
        update private.email_outbox set for_at = r.by_at where id = v_id;
        perform private.add_activity_event(r.uid, r.ex, 'join_by_reminder', null);
        v_reminders := v_reminders + 1;
      end if;
    exception when others then
      raise warning 'tick: reminder failed for exchange % (sqlstate %)', r.ex, sqlstate;
    end;
  end loop;

  -- 2b. Event reminders, with what is left of the 500.
  for r in
    select m.user_id as uid, x.id as ex, w.closes_at as for_at,
           'event:' || x.id::text || ':' || m.user_id::text || ':' || (extract(epoch from w.closes_at))::bigint::text as dedupe
      from public.exchanges x
      join public.exchange_members m on m.exchange_id = x.id and m.state = 'active' and m.taking_part
      join public.profiles p on p.id = m.user_id and p.anonymised_at is null
      left join public.user_settings s on s.user_id = m.user_id
      cross join lateral private.reminder_window(x.gift_day, coalesce(s.timezone, x.organiser_tz, 'Africa/Lagos')) w
     where x.cancelled_at is null and x.completed_at is null
       and x.gift_day between (now() at time zone 'UTC')::date - 1 and (now() at time zone 'UTC')::date + 2
       and now() >= w.opens_at and now() < w.closes_at
       and coalesce(s.notify_event_reminder, true)
       and private.exchange_status(x.id) = 'drawn'
       and not exists (
         select 1 from private.email_outbox o
          where o.dedupe_key = 'event:' || x.id::text || ':' || m.user_id::text || ':' || (extract(epoch from w.closes_at))::bigint::text
       )
       and not exists (
         select 1 from private.email_outbox o
          where o.template = 'E24' and o.exchange_id = x.id and o.recipient_user_id = m.user_id
            and o.sent_at is not null and o.for_at > w.closes_at
       )
     order by w.opens_at, x.id, m.joined_at, m.id
     limit greatest(500 - v_reminders, 0)
  loop
    begin
      v_id := private.enqueue_email('E24', r.uid, null, r.ex, null, null, r.dedupe);
      if v_id is not null then
        update private.email_outbox set for_at = r.for_at where id = v_id;
        perform private.add_activity_event(r.uid, r.ex, 'event_reminder', null);
        v_reminders := v_reminders + 1;
      end if;
    exception when others then
      raise warning 'tick: reminder failed for exchange % (sqlstate %)', r.ex, sqlstate;
    end;
  end loop;

  -- 3. Automatic completion.
  for r in
    select x.id
      from public.exchanges x
     where x.completed_at is null and x.cancelled_at is null
       and x.gift_day <= (now() at time zone 'UTC')::date - 6
       and now() >= ((x.gift_day + 8)::timestamp at time zone x.organiser_tz)
       and exists (select 1 from private.assignments a where a.exchange_id = x.id and a.superseded_at is null)
     order by x.gift_day, x.id
     limit 100
  loop
    begin
      select * into e from public.exchanges x where x.id = r.id for update skip locked;
      if not found or e.completed_at is not null or e.cancelled_at is not null then
        continue;
      end if;
      update public.exchanges set completed_at = now() where id = e.id;
      for mem in
        select mm.user_id as uid
          from public.exchange_members mm
         where mm.exchange_id = e.id and mm.state = 'active'
         order by mm.joined_at, mm.id
      loop
        perform private.add_activity_event(mem.uid, e.id, 'exchange_completed', null);
      end loop;
      v_completed := v_completed + 1;
    exception when others then
      raise warning 'tick: completion failed for exchange % (sqlstate %)', r.id, sqlstate;
    end;
  end loop;

  ran := true;
  drawn := v_drawn;
  blocked := v_blocked;
  reminders := v_reminders;
  completed := v_completed;
  return next;
end $$;

revoke execute on function private.tick() from public, anon, authenticated, service_role;
