-- 415_compute_rematch — slice 14 (GC-017 "Fix the pairs", GCO-011 engine rules; plan and owner decisions in
-- docs/tasks/slice-14.md). The engine is private.compute_rematch(givers, receivers, forbidden_first, forbidden_second,
-- seed): a pure function that reads no table. Given two sets of member ids of the same size (the orphaned givers and
-- the orphaned receivers) and forbidden pairs (each pair works both ways) it returns either a FULL match (one row per
-- giver: giver, receiver, every giver and every receiver appearing exactly once, nobody paired with themself even if
-- they appear in both sets, nothing forbidden) or ZERO rows when no such match exists. It is a maximum bipartite
-- matching between two DIFFERENT node spaces (unlike private.compute_matching, which matches one set to itself), so
-- "no rows" is proof of impossibility, not a failed try: there is no retry loop (never-do 7).
-- Written BEFORE the leave_and_repairs migration: until it is applied the first statement that names the engine
-- fails. That is the expected "red".
-- Pass: "ok 1".."ok 14", "1..14", no "not ok".
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(14);

-- Helpers live in pg_temp so nothing is left in `public` (it would break the allowlist test 030).
create function pg_temp.id(i int) returns uuid
language sql immutable as $$
  select ('d0000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid
$$;

create function pg_temp.ids(lo int, hi int) returns uuid[]
language sql as $$
  select coalesce(array_agg(pg_temp.id(i) order by i), '{}'::uuid[]) from generate_series(lo, hi) i
$$;

-- run: 0 = no rows; 1 = a valid full match; -1 = rows that are not a valid full match (a bug).
-- Valid: n rows, every giver once, every receiver once, only the people given, nobody on themself (even across the
-- two sets), no forbidden pair in either direction.
create function pg_temp.run(g uuid[], r uuid[], ff uuid[], fs uuid[], seed bigint) returns int
language sql as $$
  with m as (select * from private.compute_rematch(g, r, ff, fs, seed))
  select case
    when (select count(*) from m) = 0 then 0
    when (select count(*) = cardinality(g)
                 and count(distinct giver) = cardinality(g)
                 and count(distinct receiver) = cardinality(r)
                 and count(*) filter (where giver = receiver) = 0
                 and count(*) filter (where giver <> all(g) or receiver <> all(r)) = 0
                 and count(*) filter (where exists (
                       select 1 from unnest(ff, fs) f(x, y) where (x = giver and y = receiver) or (x = receiver and y = giver))) = 0
          from m) then 1
    else -1
  end
$$;

create function pg_temp.sig(g uuid[], r uuid[], ff uuid[], fs uuid[], seed bigint) returns text
language sql as $$
  select coalesce(string_agg(giver || '>' || receiver, ',' order by giver), '')
  from private.compute_rematch(g, r, ff, fs, seed)
$$;

create function pg_temp.owner_try(stmt text) returns text
language plpgsql as $$
begin
  execute stmt;
  return 'ok';
exception when others then
  return sqlstate;
end $$;

-- 1. Shape: pure (immutable, no table read), empty search_path, closed to both API roles.
select ok(
  (select p.provolatile = 'i' and p.proconfig @> array['search_path=""'] and p.prosrc !~* '(public|private|auth)\.[a-z_]+'
   from pg_proc p where p.oid = 'private.compute_rematch(uuid[], uuid[], uuid[], uuid[], bigint)'::regprocedure)
  and pg_get_function_result('private.compute_rematch(uuid[], uuid[], uuid[], uuid[], bigint)'::regprocedure) = 'TABLE(giver uuid, receiver uuid)'
  and not has_function_privilege('anon', 'private.compute_rematch(uuid[], uuid[], uuid[], uuid[], bigint)', 'execute')
  and not has_function_privilege('authenticated', 'private.compute_rematch(uuid[], uuid[], uuid[], uuid[], bigint)', 'execute'),
  'compute_rematch is immutable, reads no table, has an empty search_path, returns (giver, receiver), and is closed to API roles');

-- 2. Two disjoint pairs, no exclusions: a full match (2 givers, 2 receivers), deterministic for one seed.
select is(
  pg_temp.run(pg_temp.ids(1, 2), pg_temp.ids(11, 12), '{}', '{}', 1)::text
  || '/' || (pg_temp.sig(pg_temp.ids(1, 2), pg_temp.ids(11, 12), '{}', '{}', 1)
             = pg_temp.sig(pg_temp.ids(1, 2), pg_temp.ids(11, 12), '{}', '{}', 1))::text,
  '1/true', 'two disjoint orphaned pairs match fully, and the same seed repeats the same match');

-- 3. Different lengths give zero rows, not an error (private.repair_kind relies on this to mean "no rematch").
select is(
  (select count(*) from private.compute_rematch(pg_temp.ids(1, 2), pg_temp.ids(11, 11), '{}', '{}', 1))::text,
  '0', 'different-length sets give zero rows, not an error');

-- 4. The self-pair rule: a person who appears in BOTH sets (they lost their own giver and their own receiver, e.g.
-- two people who had drawn each other) can never be matched to themself, even with no exclusions. With just that one
-- person in both sets, no match exists. GCO-011's own example: "Emeka and their giver had drawn each other."
select is(
  pg_temp.run(array[pg_temp.id(1)], array[pg_temp.id(1)], '{}', '{}', 1)::text,
  '0', 'a lone person who appears as both the orphaned giver and the orphaned receiver cannot match themself');

-- 5. With a third, unrelated pair added, the shared person matches the OTHER side and the match is still full.
select ok(
  pg_temp.run(pg_temp.ids(1, 2), array[pg_temp.id(1), pg_temp.id(12)]::uuid[], '{}', '{}', 1) = 1
  and not exists (
    select 1 from private.compute_rematch(pg_temp.ids(1, 2), array[pg_temp.id(1), pg_temp.id(12)]::uuid[], '{}', '{}', 1)
    where giver = pg_temp.id(1) and receiver = pg_temp.id(1)
  ),
  'a shared person is never matched to themself, but still gets matched to someone else when one exists');

-- 6. A pair works both ways, and the order it is written does not matter.
select is(
  (select count(*) filter (where pg_temp.run(pg_temp.ids(1, 3), pg_temp.ids(11, 13), array[pg_temp.id(1)], array[pg_temp.id(11)], s) <> 1
                              or pg_temp.run(pg_temp.ids(1, 3), pg_temp.ids(11, 13), array[pg_temp.id(11)], array[pg_temp.id(1)], s) <> 1
                              or exists (
                                   select 1 from private.compute_rematch(pg_temp.ids(1, 3), pg_temp.ids(11, 13), array[pg_temp.id(1)], array[pg_temp.id(11)], s)
                                   where giver = pg_temp.id(1) and receiver = pg_temp.id(11))
                              or exists (
                                   select 1 from private.compute_rematch(pg_temp.ids(1, 3), pg_temp.ids(11, 13), array[pg_temp.id(11)], array[pg_temp.id(1)], s)
                                   where giver = pg_temp.id(1) and receiver = pg_temp.id(11)))
   from generate_series(1, 20) s)::int,
  0, 'a forbidden pair is forbidden both ways round (20 seeds), and giver 1 never ends up with receiver 11');

-- 7. A person excluded from the one eligible receiver blocks the whole match; without that exclusion it works.
select is(
  pg_temp.run(array[pg_temp.id(1)], array[pg_temp.id(11)], array[pg_temp.id(1)], array[pg_temp.id(11)], 1)::text
  || '/' || pg_temp.run(array[pg_temp.id(1)], array[pg_temp.id(11)], '{}', '{}', 1)::text,
  '0/1', 'excluding the only eligible receiver blocks the match; without the exclusion it is found');

-- 8. Several-leavers shape (Q3 board): three orphaned givers and three orphaned receivers, one overlapping person,
-- no exclusions: always a full match, whatever the seed (50 seeds).
select is(
  (select count(*) filter (where pg_temp.run(
      pg_temp.ids(1, 3), array[pg_temp.id(1), pg_temp.id(12), pg_temp.id(13)]::uuid[], '{}', '{}', s) <> 1)
   from generate_series(1, 50) s)::int,
  0, 'three orphaned givers and three orphaned receivers with one shared person always match (50 seeds)');

-- 9. Determinism: the same sets, pairs and seed always give the same match.
select is(
  pg_temp.sig(pg_temp.ids(1, 5), pg_temp.ids(11, 15), '{}', '{}', 42),
  pg_temp.sig(pg_temp.ids(1, 5), pg_temp.ids(11, 15), '{}', '{}', 42),
  'the same seed gives the same match');

-- 10. Variety: different seeds give different matches for a larger, unconstrained case.
select ok(
  (select count(distinct pg_temp.sig(pg_temp.ids(1, 8), pg_temp.ids(11, 18), '{}', '{}', s)) from generate_series(1, 20) s) >= 8,
  'different seeds give different matches (at least 8 of 20)');

-- 11. Entries that cannot matter are ignored: a duplicated pair, a pair naming a stranger, a pair naming someone not
-- in the sets at all, give exactly the matching of the clean input.
select is(
  pg_temp.sig(pg_temp.ids(1, 4), pg_temp.ids(11, 14),
    array[pg_temp.id(1), pg_temp.id(1), pg_temp.id(99)],
    array[pg_temp.id(11), pg_temp.id(11), pg_temp.id(1)], 7),
  pg_temp.sig(pg_temp.ids(1, 4), pg_temp.ids(11, 14), array[pg_temp.id(1)], array[pg_temp.id(11)], 7),
  'a duplicated pair and a pair naming a stranger are ignored');

-- 12. A reasonably large group (20 orphaned givers and receivers, dense forbidden pairs under Hall's condition):
-- always a full match.
select is(
  (select count(*) filter (where pg_temp.run(
      pg_temp.ids(1, 20), pg_temp.ids(101, 120),
      (select array_agg(pg_temp.id(a)) from generate_series(1, 20) a, generate_series(1, 20) b
        where mod(abs(hashtext('ff:' || s || ':' || a || ':' || b)::bigint), 100) < 40),
      (select array_agg(pg_temp.id(b + 100)) from generate_series(1, 20) a, generate_series(1, 20) b
        where mod(abs(hashtext('ff:' || s || ':' || a || ':' || b)::bigint), 100) < 40),
      s) <> 1)
   from generate_series(1, 10) s
   -- WHY this density: each giver keeps at least 12 of 20 receivers eligible (>= half), so Hall's condition holds.
  )::int,
  0, 'a match is found for 20-by-20 sets under dense but feasible forbidden pairs (10 seeds)');

-- 13. Bad input is refused (22023): null arrays, mismatched forbidden-pair lengths, a null inside an array, a null
-- seed. A length mismatch BETWEEN givers and receivers is not an error (assertion 3); these are shape errors.
select is(
  pg_temp.owner_try('select * from private.compute_rematch(null, ''{}'', ''{}'', ''{}'', 1)')
  || '/' || pg_temp.owner_try('select * from private.compute_rematch(''{}'', null, ''{}'', ''{}'', 1)')
  || '/' || pg_temp.owner_try(format('select * from private.compute_rematch(%L, %L, array[%L]::uuid[], ''{}'', 1)', pg_temp.ids(1, 2), pg_temp.ids(11, 12), pg_temp.id(1)))
  || '/' || pg_temp.owner_try(format('select * from private.compute_rematch(array[%L, null]::uuid[], %L, ''{}'', ''{}'', 1)', pg_temp.id(1), pg_temp.ids(11, 11)))
  || '/' || pg_temp.owner_try(format('select * from private.compute_rematch(%L, %L, ''{}'', ''{}'', null)', pg_temp.ids(1, 2), pg_temp.ids(11, 12))),
  '22023/22023/22023/22023/22023', 'bad input (null arrays, mismatched pair lengths, a null entry, a null seed) is refused with 22023');

-- 14. No-retry rule (never-do 7): the engine has no loop that tries again with another seed; its source does not call
-- itself and reads no clock or random source.
select ok(
  (select p.prosrc !~* '(random\(\)|clock_timestamp|now\(\)|compute_rematch\()' from pg_proc p
   where p.oid = 'private.compute_rematch(uuid[], uuid[], uuid[], uuid[], bigint)'::regprocedure),
  'the engine uses no random source or clock and does not call itself, so it cannot be a retry loop');

select * from finish();
rollback;
