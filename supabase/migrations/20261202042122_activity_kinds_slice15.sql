-- activity_kinds_slice15 — slice 15 (GC-007 new Activity kinds for handing over organising; GCO-014; owner decision Q1/Q6
-- 2026-12-02 in docs/tasks/slice-15.md; plan round 2, M0).
--
-- WHY its own migration, before anything that uses the values (the same enum trap as 20261130204545_activity_kinds_slice14): Postgres
-- will not let a new enum value be used in the transaction that added it. The function that writes these kinds is in the
-- hand-over migration (a later file), which runs afterwards. Nothing else is in this file.
--
--   became_organiser   read by the NEW organiser: "You're now the organiser." (GCO-014 board copy "{name} is now the organiser"
--                      is for everyone else). No subject: the reader is the person it is about.
--   organiser_changed  read by everyone else in the exchange, the old organiser included: "{name} is now the organiser."
--                      Its subject is the NEW organiser (the one person it names, so the feed can show the name). It never
--                      names who gives to whom. The check that ties a subject to a kind is replaced in the hand-over migration.
alter type public.activity_kind add value 'became_organiser';
alter type public.activity_kind add value 'organiser_changed';
