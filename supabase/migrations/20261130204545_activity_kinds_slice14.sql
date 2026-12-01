-- activity_kinds_slice14 — slice 14 (GC-007 new Activity kinds for leaving and repairs; owner decision 2026-11-30 Q7).
--
-- WHY its own migration, before anything that uses the values (R8 in docs/tasks/slice-14.md): Postgres will not let a
-- new enum value be used in the same transaction that added it. The functions that write these kinds live in the next
-- migration, which runs afterwards.
--
--   names_drawn_again   a full re-draw after a repair (GCO-011, GCO-012). No subject: it never names a person.
--   person_changed      a giver's person changed by a blind repair (GC-013, GC-014, GCO-012). No subject: the giver who
--                       reads it already knows it is about them; the event never names the old or new person.
--   joining_reopened    the organiser reopened joining after only two were left (GCO-007, GC-013 Edge). No subject: it
--                       carries only the date, through the function that writes it, never a name.
alter type public.activity_kind add value 'names_drawn_again';
alter type public.activity_kind add value 'person_changed';
alter type public.activity_kind add value 'joining_reopened';
