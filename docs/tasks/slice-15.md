## Planner — round 1 — 2026-12-01
- Task: slice-15 — Cancel exchange, hand over organising, complete exchange (GCO-013, GCO-014, GCO-015)
- Requirements: GCO-013, GCO-014, GCO-015; touched: GC-013, GC-017, GC-007, GC-026, GC-029, GC-008, GCO-006/007, GCO-012, GC-015, GC-028 (dependency only)
- Work completed: draft scope and approach (SECURITY DEFINER RPCs `cancel_exchange`, `hand_over_organiser`, `complete_exchange`; shared `private.complete_exchange` called by both `tick()` and the RPC; `private.assert_exchange_writable` guard on every mutating RPC), 20 draft acceptance criteria, test plan, risks R1–R7
- Outstanding issues: ran against a stale checkout without slice 14; needs a round 2 on current main
- Next action: owner answers (done, below); planner round 2

---

## Owner answers — 2026-12-02 (decided by Tobechukwu Olih)

Q1 **approved**: four migrations (writable guard, shared completion + `tick()` replacement, cancel, hand over), new activity kinds, two outbox templates. No new tables or columns.
Q2 **yes**: Cancel is wired everywhere it appears on the boards, and the only-2-left body's ", or cancel the exchange." is restored.
Q3 **drop** "You bought for {name}" from the complete page. Keeps the 2026-11-23 decision that `get_my_recipient` refuses once complete. NOTE: both complete boards show the line, so this is a deliberate deviation — log it in copy-pending. (Reversible later with a narrow giver-only, complete-only read; it would not breach pair secrecy, since a giver may always see their own person.)
Q4 **yes**: hand-over moves participants' emails, exclusions and join requests to the new organiser; the old organiser loses them.
Q5 **Past, "Cancelled by {name}."** The board's second sentence ("Not enough people joined before the join-by date.") is a *reason* we do not store — dropped. Do not add a reason field.
Q6 **per board** (below); the old organiser does get the "{name} is now the organiser" row.
Q7 **no** Activity event on cancel. Members get the always-sent email, and the exchange is no longer available to them.
Q8/Q9 **per boards** (below). The Always-sent line already names both emails.
Q10 **per boards**: an organiser who is taking part stays on the exchange page; one who only organised lands on Exchanges with a toast.
Q11 **yes**: "Start another exchange" is a plain secondary button to the start flow.
Q12 **per board** `Acc-NA-cancelled`: names the exchange in the heading and the canceller's first name in the body.
Q13 **yes**, include the never-drawn-after-the-event state. No board exists for it (see Open conflicts).
Q14 **yes**: restore E15's "or cancel the exchange" line.

---

## Board copy — read 2026-12-02 (exact)

Canvas 1 = "Unwrap" (VAgJERFNKxRU1Y96njz8Ue), canvas 2 = "Unwrap • Part 2" (9pHtZC2Z3ctDbsbghVkCKG).

### Cancel (canvas 2: `Org-Cancel-default|after|alone|just|busy|error|offline|done`, `-m`/`-d`)
- Entry on every organiser state: a `destructive-text` button **"Cancel exchange…"** below the Organiser tools list (seen on `Exchange-Detail-obefore`, `-odrawn`, `-ojust`, `-ofailed`, `-ocomplete`, `Org-Cancel-alone`).
- Sheet `kind="destructive"`, title **"Cancel {exchange}?"**
  - before the draw: "Everyone is told by email. Wishlists stay with their owners. This can't be undone."
  - after the draw: "Names are already drawn. The pairs stay unreadable, so nobody will ever see them. Everyone is told by email, and wishlists stay with their owners. This can't be undone."
  - nobody else joined (`alone`): "Nobody else has joined, so there's nobody to tell. This can't be undone."
  - buttons: cta **"Cancel exchange"**, alt **"Hand over organising instead"**, cancel **"Keep exchange"**. The `alone` variant has an empty `alt` — confirms the alt only shows when someone else is taking part (AC-2).
- After cancelling (`Org-Cancel-done`): lands on **Exchanges, Active tab**, the exchange gone from Active, toast **"{exchange} is cancelled. Everyone was told."**
- Member opening a cancelled exchange (`Acc-NA-cancelled`): h1 **"{exchange} was cancelled"**, body **"{First} cancelled it, and everyone in it was told. Your wishlist is still yours to use."**, button "Back to Home".
- Invite link to a cancelled exchange (canvas 1 `Joining-Unavailable-cancelled`): h1 "This invite can't be used", body "{First} cancelled {exchange} on {day}.", button "Go to Unwrap".
- Exchanges Past row (canvas 1 `Exchanges-past`): "Cancelled by {First}." (board's reason sentence dropped, Q5).

### Hand over (canvas 2: `Org-Hand-pick|picked|confirm|done|book|bookconfirm|bookdone|busy|error|offline`)
- Entry: Organiser tools row **"Hand over organising…"** / sub **"Make someone else the organiser."**
- Picker `kind="picker"`: title **"Who takes over?"**, body **"They take over straight away and can pass it on. Your approval setting, exclusions and dates carry over."**, options label **"Taking part in {exchange}"**, privacy line **"They won't see who got whom either."**, cta **"Choose someone"** (disabled until one is selected), cancel "Cancel".
  - ⚠ The board's options render **"{Name}|{email}"**. See Open conflicts.
- Confirm, organiser taking part (`Org-Hand-confirm`), `kind="view"`: title **"Make {First} the organiser of {exchange}?"**, body **"It happens straight away. {First} can't decline, but can pass it on. You stay in the exchange and keep your person."**, privacy **"{First} gets no access to the draw. Nobody can see who got whom."**, cta **"Make {First} the organiser"**, cancel "Back".
- Confirm, organiser only organising (`Org-Hand-bookconfirm`): body **"You're not taking part, so you'll leave {exchange}. {First} will be the organiser straight away and can pass it on."** Same privacy line, cta and cancel.
- After, taking part (`Org-Hand-done`): stays on the exchange page, now "Organised by {Name}", the note section retitled **"From {First}"**, a "Leave exchange…" button appears, toast **"{First} is now the organiser. Everyone was told."**
- After, only organising (`Org-Hand-bookdone`): lands on Exchanges, toast **"{First} is now the organiser of {exchange}. You've left it."**

### Complete (canvas 2 `Org-Complete-*`; canvas 1 `Exchange-Detail-ocomplete`, `-complete`, `-passed`)
- Organiser, event passed, not yet complete — "Needs you now" card: headline **"Gifts were exchanged on {day}"**, body **"Mark it as complete to wrap things up. If you don't, it closes by itself on {day+7}."**, action **"Mark as complete…"**
- Confirm `kind="confirm"`: title **"Mark {exchange} as complete?"**, body **"After this, nothing can be edited, cancelled, left or fixed, and got-it marks freeze. If you don't, it closes by itself on {day+7}."**, cta **"Mark as complete"**, cancel **"Not yet"**.
- After completing (`Org-Complete-done`): section **"Finished"** / **"Everyone was told it's complete. It's now under Past, and nothing here can change."**, toast **"{exchange} is complete."** ("told" = the existing `exchange_completed` Activity event from slice 12; there is no completion email, confirmed by the Always-sent line below.)
- Member's complete page (`Exchange-Detail-complete`): header line "Complete. Gifts were exchanged on {day}.", section **"Finished"** / **"There's nothing left to do here. Your wishlist is still yours to use."**, Your part (list row, not a link; person row dropped per Q3), Dates (Names drawn + Gifts exchanged only, no Join by), People (no "See all"), no tools, no Leave, secondary button **"Start another exchange"**.
- Member, event passed, before completion (`Exchange-Detail-passed`): **"Gifts were exchanged on {day}"** / **"This exchange closes on {day+7}. Until then you can still open their wishlist."** Leave is still offered.
- Organiser tools after the draw: "Edit details" / "After the draw, only the budget and gift day can change."; "Hand over organising…"; then "Cancel exchange…".

### Notifications (canvas 2 `Acc-Notif-default`) — answers Q9
- Always sent: **"You can't turn these off: an exchange you're in is cancelled, you were removed from one, you're now the organiser, and sign-in codes."** (already lists both new emails; no completion email.)
- The "Names are drawn" toggle already reads "Find out who you're buying for. Also sent if names are drawn again or your person changes." (covers slice 14.)

---

## Open conflicts for the owner (do not guess)

**C1 — the hand-over picker shows email addresses.** `Org-Hand-pick` renders each option as "{Name}|{email}". CLAUDE.md's product rule says the organiser sees addresses **on Participants only** (owner decision 2026-11-15) and that no other screen carries one. Board and rule disagree.
*Recommendation:* follow CLAUDE.md — names only in the picker — and log the deviation in copy-pending. Needs the owner's word before the builder starts.

**C2 — no board for "event passed, names never drawn".** GCO-015 Edge 2 describes an organiser block ("Set a new event date" + Cancel) and a member line ("Waiting for {organiser} to set new dates."). The nearest board, `Exchange-Detail-ofailed`, is the *before the event* blocked-draw state and its action is "Change join-by date". Copy for the post-event state has no board and would go to copy-pending.

**C3 — E-codes for the two new emails are unassigned.** Canvas 1 has `Email-E13`, `E14`, `E17`, `E18`, `E20`, `E25`, `E26` unmapped in this session; `Email-Inventory.dc.html` holds the index. Planner round 2 should read it and name the cancellation and new-organiser templates rather than invent codes.

---

## Planner — round 2 — 2026-12-02
- Task: slice-15 — Cancel, hand over, complete (GCO-013, GCO-014, GCO-015)
- Requirements: GCO-013/014/015 in full; touches GC-007, GC-008, GC-012, GC-013, GC-017, GC-026, GC-029, GCO-011, GCO-012. Bound by owner answers Q1–Q14 and the Board copy section above. Acceptance criteria AC-1 to AC-34.
- Work completed: read the task log, CLAUDE.md, docs/tasks/slice-14.md, GCO-013/014/015 and both decision tables, progress.md (items 57, 126, 130, 135–139), copy-pending.md; migrations exchanges, invite_and_join, join_requests, email_outbox, readiness_and_nudges, exclusions, draw_and_reveal, recipient_list_and_marks, scheduled_jobs, update_exchange + 4 follow-ups, activity_kinds_slice14, leave_and_repairs; app code exchanges/[id]/page.tsx, exchanges/page.tsx, features/exchanges/queries.ts.
- Outstanding issues: owner checks OC-1 to OC-6 (below) and C1/C3 above. Each gates only the steps named.
- Next action: owner answers OC-1 to OC-6 and C1/C3; builder may start steps 0–9 now.

### Status: READY FOR BUILD, with gated steps

### Owner checks found this round (each has a proposed default; do not build the gated part without an answer)
- **OC-1. Pending join requests when an exchange is cancelled.** The only "closed" copy says "Names were drawn before {X} could let you in.", which would be false here. *Proposed:* set them to `declined`, disappearing silently as slice 6 Q8 decided, with no email. Gates step 6.
- **OC-2. The old organiser's unsent organiser-only emails (E08, E15, E16) at hand-over.** *Proposed:* cancel them; the new organiser sees the live state. Nothing re-queued. Gates step 8.
- **OC-3. What the organiser sees opening their own cancelled exchange from Past.** `Acc-NA-cancelled` is the member's board and "{First} cancelled it" would name them to themselves. *Proposed:* show the same page. Needs a board or approved copy. Gates step 15.
- **OC-4. Marking complete while a repair is still pending** (someone past the gift day still needs a person). The automatic close does not check. *Proposed:* allow it, same as the automatic close. Gates the `complete_exchange` rule in step 4.
- **OC-5. Copy for the never-drawn-after-the-event state (C2).** Organiser: "The event date has passed and names were never drawn." (story Content, exact) with "Set a new event date" and "Cancel exchange…". Member: "Waiting for {organiser} to set new dates." Card titles beyond these have no source — log as pending. Also: `update_exchange` must accept a new gift day (and join-by) while `event_passed` and never drawn; the builder checks this in step 0 and **stops and reports** if it is refused, since changing it alters a frozen function body.
- **OC-6. The E15 cancel line (Q14).** The board line is "To fix it: Invite at least one more person and move the join-by date, or cancel the exchange. Once you do, we'll try again at the new draw time." *Proposed:* restore only ", or cancel the exchange" unless the owner confirms the retry promise is true since slice 13.

### Findings that shape the plan (verified by reading)
- **F1.** `fix_pairs`, `redraw_names`, `give_them_someone`, `reopen_joining` and `get_repair_status` have **no cancelled/complete check**; `private.repair_kind` returns a kind for any exchange with current assignments. As built, an organiser could "Fix the pairs" on a cancelled exchange. Real; gets the guard.
- **F2.** `mark_assignment_revealed` has no status check.
- **F3.** `get_exchange_invite_token` does not refuse a cancelled exchange (progress item 57).
- **F4.** Most other writers already refuse via a status allowlist. Do **not** re-copy their bodies; prove the refusal with tests only (avoids the slice 14 copy-old-body bugs).
- **F5.** `activity_events_subject_matches_kind` ties a subject to `member_joined`/`join_requested` only. "{name} is now the organiser" needs a subject, so the constraint must be replaced.
- **F6.** Latest bodies: `tick()` in 20261130204551; `claim_due_emails` in 20261124192342; `update_exchange` in 20261130204554.
- **F7.** The latest `claim_due_emails` already passes cancelled exchanges, so T-cancel will send; `other_name` must gain the new template via `create or replace` with the same return type.
- **F8.** `tick` block 3 already completes only drawn exchanges, so a never-drawn exchange never auto-completes.
- **F9.** `profiles` is readable only by its owner; the canceller's first name needs a definer read.
- **Deviation from Q1's "four migrations":** the two new enum values need their own earlier migration (Postgres cannot use a new enum value in the transaction that added it). Five files, same reason as slice 14 R8.

### Migrations (all new; no applied file edited)
- **M0 `<ts>_activity_kinds_slice15.sql`** — `alter type public.activity_kind add value 'became_organiser'` (reader is the new organiser, no subject) and `'organiser_changed'` (subject = the new organiser). Nothing else in this file.
- **M1 `<ts>_exchange_writable_guard.sql`** — `private.assert_exchange_writable(uuid)` raising 22023 hint `cancelled`/`complete`, P0002 when missing, execute revoked from every role. `create or replace` with the same signatures, copied from 20261130204551 plus one guard call right after the row lock: `fix_pairs`, `redraw_names`, `give_them_someone`, `reopen_joining`. `private.repair_kind` returns `'none'` first when cancelled/complete. `get_repair_status` returns zero rows. `mark_assignment_revealed` (from 20261122215259) plus the guard, keeping P0002 for "no assignment". `get_exchange_invite_token` (from 20261109104934) refuses cancelled/complete (item 57) — check what `getOrganiserExchange` expects.
- **M2 `<ts>_complete_exchange.sql`** — `private.complete_exchange(uuid) returns boolean` (caller holds the lock; false when already complete, cancelled or never drawn; else sets `completed_at`, writes one `exchange_completed` per active member using tick block 3's loop, cancels every unsent outbox row; execute revoked). `public.complete_exchange(uuid)`: 42501 signed out, P0002 not organiser/missing, lock then guard, 22023 `not_passed` unless `event_passed`, 22023 `not_drawn` checked via `private.drawn_people_count`/`exchange_drawn_at` **not** a literal assignments read (test 220 #41 scans for the literal), then calls the private function; granted to `authenticated` only; OC-4 decides the pending-repair rule. `private.tick()` `create or replace` with the body **copied from 20261130204551**, changing only block 3's inner update and loop to `perform private.complete_exchange(e.id)`.
- **M3 `<ts>_cancel_exchange.sql`** (waits on C3) — template constraint dropped and re-added with the **full current list** (E06–E12, E15, E16, E19, E21, E22, E23, E24) copied from 20261130204551 line 72, plus the T-cancel code. `public.cancel_exchange(uuid) returns table(told integer)`: 42501/P0002, lock then guard, allowed in every other state before or after the draw, sets `cancelled_at`, cancels every unsent outbox row, queues T-cancel to each active member except the organiser (sender = organiser, dedupe `cancel:<exchange>:<user>`, always sent — check `enqueue_email`'s toggle branch), pending requests per OC-1, no Activity event, assignments untouched, `told` = number queued. `public.get_cancelled_exchange(uuid) returns table(exchange_name text, cancelled_by_first text, cancelled_at timestamptz)` — one row only for an active member or the organiser of a cancelled exchange, zero otherwise, no id and no email; prefer a set-returning sibling `get_my_cancelled_exchanges()` for the Past list to avoid N calls. `claim_due_emails` `create or replace` from 20261124192342, same return type, `other_name` gains T-cancel.
- **M4 `<ts>_hand_over.sql`** (waits on C3) — template constraint = M3's list plus T-organiser. Replace `activity_events_subject_matches_kind` with `check ((kind in ('member_joined','join_requested','organiser_changed')) = (subject_user_id is not null))`. `public.get_hand_over_candidates(uuid) returns table(member_id uuid, display_name text)` — organiser only, writable only, active and taking part and not the caller, excludes requesters and people who left, **no email (C1)**, nothing about assignments. `public.hand_over_organiser(uuid, uuid) returns table(left_exchange boolean)` — 42501/P0002, lock then guard, 22023 `not_eligible` when the target is not an active taking-part member or is the caller, sets `organiser_id`, leaves `organiser_tz`/approval/exclusions/dates untouched, sets the old organiser's row to `left` with `left_at` and runs `private.cancel_pending_emails` when they were not taking part, writes `became_organiser` to the new organiser and `organiser_changed` (subject = new organiser) to every other active member **and** the old organiser, queues T-organiser, OC-2 decides the old organiser's pending organiser-only emails, granted to `authenticated` only; `p_member` is a target only, authorisation is `auth.uid() = organiser_id`.

### Writable-guard audit
| RPC (latest file) | Refuses cancelled/complete today? | Action |
|---|---|---|
| `fix_pairs`, `redraw_names`, `give_them_someone`, `reopen_joining` (204551) | **No** (F1) | Add guard (M1) |
| `get_repair_status` (204551, read) | **No** | Zero rows (M1) |
| `private.repair_kind` | **No** | Return `none` (M1) |
| `mark_assignment_revealed` (215259) | **No** (F2) | Add guard (M1) |
| `get_exchange_invite_token` (104934, read) | **No** (F3, item 57) | Refuse (M1) |
| `leave_exchange`, `remove_member` (204551) | Yes | Test only |
| `request_to_join`, `approve_join_request`, `join_exchange` | Yes | Test only |
| `update_exchange` (204554) | Yes (`closed`) | Test only |
| `save_exclusions` (110555), `draw_names` (192342) | Yes | Test only |
| `send_email_invite` (053228), `send_nudge` (232507), `reset_invite_token` (151444) | Yes | Test only |
| `set_gift_mark`, `attach_wishlist`, `use_exchange_ideas`, `detach_wishlist`, `open_recipient_list` (190018) | Yes (status allowlist) | Test only |
| `decline_join_request` | No, but harmless once requests settle at cancel (OC-1) | Test only after OC-1 |
| `undo_nudge`, `dismiss_join_request`, `mark_all_activity_read`, wishlist RPCs | Not exchange-writes / only cancel things | Exempt (state so in the test file) |
| new: `cancel_exchange`, `hand_over_organiser`, `complete_exchange` | n/a | Guard built in |

### pgTAP (written first)
- `450_writable_guard.sql` — every row of the audit, for cancelled and complete, errors checked by code and hint; `get_repair_status` zero rows; invite token refused.
- `460_complete.sql` — organiser only; `not_passed` before the end of the gift day in a non-Lagos `organiser_tz`; `not_drawn`; one `exchange_completed` per active member and none for people who left; unsent emails cancelled; a second call returns `complete`; `tick` still completes at gift_day+8 00:00 `organiser_tz` and skips never-drawn; `get_my_recipient` refused once complete.
- `470_cancel.sql` — 42501 signed out, P0002 member/outsider; before the draw, after the draw, alone (told = 0); T-cancel to active non-organisers only; unsent E10/E23/E24/E16 cancelled; no `activity_events` row; assignments unchanged and unreadable; invite preview reports cancelled; `get_cancelled_exchange` gives name and first name to a member and the organiser, zero rows to someone who left, an outsider, or a live exchange; a second cancel returns `cancelled`.
- `480_hand_over.sql` — organiser only; not eligible for a requester, someone who left, self, someone not taking part; taking-part organiser stays active, just-organising organiser becomes `left`; the new organiser passes `get_participants`/`get_join_requests`/`get_exclusions`/`get_repair_status`/`get_exchange_invite_token` and the old organiser fails each; the new organiser's `get_my_assignment` is still their own row only; the new organiser cannot leave (hint `organiser`); the old organiser (taking part) can; Activity rows as specified with the subject only on `organiser_changed`; T-organiser queued once; refused when cancelled or complete, allowed while `event_passed`; pass it on again A→B→A.
- `485_no_pair_leak_slice15.sql` — the return shapes of the new RPCs carry no giver, receiver or email column; T-cancel and T-organiser payloads carry no pair and no address; a just-organising organiser who hands over gets zero rows from `get_my_assignment`; a direct select on `private.assignments` is still refused.
- Shape pins to update intentionally (tell the reviewer): `200_activity_events.sql` enum list and, if pinned, the subject constraint; any test pinning the template list. `030`/`040` scan themselves — confirm on the run. Must stay green: `400`, `370`, `380`, `390`, `420`–`445`, `220` (#41).

### Steps
0. **Read before writing** — the bodies of `enqueue_email` (toggle branch), `cancel_pending_emails`, `get_participants`, `get_join_requests`, `get_exclusions`, `get_draw_blocked_reason`, the latest `update_exchange` (event_passed with no draw, OC-5), `render.ts`, `process.ts`, and the toast redirect pattern; grep for any stored copy of an organiser id. *Expected:* a log note confirming F1–F9 and Q4's "moves automatically". **Stop and report** if anything stores the organiser id, or if `update_exchange` refuses the never-drawn gift-day change.
1. Write `450_writable_guard.sql`. *Expected:* F1–F3 rows FAIL, every "test only" row passes.
2. Write M1. *Expected:* 450 passes, 420–445 stay green.
3. Write `460_complete.sql`. *Expected:* FAIL.
4. Write M2, `tick` body copied from 20261130204551 and diffed against the source before saving (only block 3 may differ). *Expected:* 460, 400, 370 pass.
5. Write M0 and `470_cancel.sql`. *Expected:* FAIL.
6. Write M3 (needs C3, OC-1). *Expected:* 470 passes, 220 stays green.
7. Write `480_hand_over.sql`. *Expected:* FAIL.
8. Write M4 (needs C3, OC-2). *Expected:* 480 passes, the 200 shape pin updated.
9. Write `485_no_pair_leak_slice15.sql`, then the full `npx supabase db reset && npx supabase test db`. *Expected:* Result: PASS, 0 failed. The slice stays "Built — waiting on security tests" until this runs.
10. **Main session, with owner approval:** apply M0–M4, run `db:drift --strict`, regenerate the types.
11. Activity parsing and copy for the two kinds, plus unit tests.
12. Email templates, routing and tests (C3, OC-6).
13. Types, queries and actions.
14. Cancel UI: the sheet's three variants and every entry point; restore the only-2-left body; the Reopen alt.
15. Cancelled page and Past row (OC-3).
16. Hand-over UI: picker, both confirms, both done states.
17. Complete card, sheet, Finished sections, member passed page, complete page, never-drawn block (OC-5).
18. Notifications line, copy-pending entries, progress, stories.
19. Full checks and a signed-in click-through.

### Files
- **New components** (`features/exchanges/components/`): `CancelExchangeSheet.tsx`, `HandOverSheet.tsx` (picker then confirm, two variants), `CompleteCard.tsx`, `FinishedSection.tsx`, `ExchangeComplete.tsx`, `ExchangeCancelled.tsx`, `NeverDrawnBlock.tsx`.
- **Changed:** `OrganiserTools.tsx` (hand-over row; Cancel as a `destructive-text` button below the list, not a row in it), `ExchangeDrawn.tsx`, `ExchangeJustStarted.tsx`, `DrawBlockedCard.tsx`, `RepairBlock.tsx`, `ReopenJoiningSheet.tsx`, `repair-copy.ts`, `copy.ts`, `features/exchanges/types.ts` (`HandOverCandidate { memberId; name }` with no email field, encoding C1 in the type; `CancelledExchangeView`), `queries.ts` (stop returning null for `complete`; members also get `event_passed`; remove the slice-15 WHY comments at lines 93–94, 103–105, 161–162; add `getCancelledExchange`, `getHandOverCandidates`; `listMyExchanges` gains `cancelledByFirst`), `actions.ts` (`cancelExchange`, `handOverOrganiser`, `completeExchange`), `app/(app)/exchanges/[id]/page.tsx`, `app/(app)/exchanges/page.tsx` (`rowSub`), `features/activity/{types,parse,group,copy}.ts`, `features/account/notifications-copy.ts`, the email shared files and `process.ts`. No new routes. `lib/supabase/database.types.ts` is regenerated by the main session, never hand-edited.

### Risks
- **R1 pair secrecy (Critical).** Cancel and hand-over must not read or return assignments; the new organiser gains no draw access; the new emails name no pair. AC-26, AC-27, tests 480 and 485.
- **R2 organiser visibility.** Names only in the picker (C1); after hand-over addresses are visible to the new organiser on Participants only; the new organiser's own row shows no address — check `get_participants` keys off the live `organiser_id`. AC-21, AC-22.
- **R3 time zones.** "Mark as complete" only after the end of the gift day in `organiser_tz`; `{day}`/`{day+7}` shown as stored; the automatic close is at (gift_day+8) 00:00 `organiser_tz` and the copy must say that day. AC-29 to AC-31.
- **R4 auth.** Every RPC takes the user from `auth.uid()`; `p_member` is a target only; anon gets 42501. AC-33.
- **R5 copying old bodies** (slice 14 findings 11, 12). Latest-file map in F6; diff each copied body against its source.
- **R6 concurrency.** All writers lock the exchange row; a double tap gets a `cancelled`/`complete` refusal.
- **R7 regressions.** The `tick` replacement (400, 380, 390, 440); the 220 #41 literal scan; the 200 enum pin; `getOrganiserExchange` currently returns null for complete, so opening it changes every caller — the edit, exclusions and participants pages must keep refusing complete. Items 130/135: `send-emails` must be redeployed before the new templates can send.
- **R8.** The enum values and subject constraint (M0, M4) are schema changes approved under Q1; confirm the reviewer agrees.

### Assumptions (none change behaviour)
- **A1.** "Cancelled by {First}" is `organiser_id` at cancel time — exact, because hand-over refuses a cancelled exchange.
- **A2.** Q4 needs no data move; the step 0 grep verifies it.
- **A3.** The new reads fall under the Q1-approved migrations; flag for the reviewer.
- **A4.** Toasts reuse the existing redirect-toast mechanism from the "You left" flow.
- **A5.** Five migration files, not four (the enum trap, R8).

---

## Owner answers, round 2 — 2026-12-02 (decided by Tobechukwu Olih)

**OC-1 to OC-6: all defaults accepted.**
- OC-1: pending join requests are set to `declined` at cancel, silently, no email. (Confirmed independently by the email inventory: "Join request declined: no email. The request just leaves the organiser's list.")
- OC-2: the old organiser's unsent organiser-only emails (E08, E15, E16) are cancelled at hand-over. Nothing re-queued.
- OC-3: the organiser opening their own cancelled exchange sees the same page as a member. The "{First} cancelled it" line naming them to themselves goes to copy-pending for approval.
- OC-4: marking complete is allowed while a repair is pending, the same as the automatic close.
- OC-5: the never-drawn-after-the-event copy is the story's own strings. The builder must still verify in step 0 that `update_exchange` accepts a new gift day in that state, and **stop and report** if it does not.
- OC-6: restore only ", or cancel the exchange" to E15. The "we'll try again at the new draw time" promise stays out.

**C1 (hand-over picker):** names only, per CLAUDE.md. Logged as a board deviation in copy-pending.

**C3 resolved — the two templates are E13 and E14**, both already specified on canvas 1 and both already in the Notifications "Always sent" line. Do not invent codes.

### E13 · Exchange cancelled (canvas 1 `Email-E13`)
- Subject: **"{exchange_name} has been cancelled"**
- Preview: **"Your wishlist is still yours to use."**
- Heading: **"{exchange_name} is cancelled"**
- Greeting: "Hi {first_name},"
- Body: **"{organiser_name} has cancelled {exchange_name}."** then **"There's nothing you need to do, and you won't get any more emails about it. Your wishlist is still yours to use."**
- Sign-off: "All the best,\nThe Unwrap team"
- Footer: "You're getting this because you were in {exchange_name}.\nUnwrap · Secret Santa, without the spreadsheet"
- **No CTA.** Mandatory, no unsubscribe link.
- Recipient: everyone else in the exchange. Variables: `exchange_name, first_name, organiser_name, organiser_left_unwrap`.
- Board note: "Unsent nudges and scheduled reminders for this exchange stop." — matches the plan.
- **Slice 15 builds the organiser-cancelled variant only.** `organiser_left_unwrap` is the GC-028 account-deletion variant (slice 16): leave the flag unused or always false, and do not build that wording.

### E14 · You're now the organiser (canvas 1 `Email-E14`)
- Subject: **"You're now the organiser of {exchange_name}"**
- Preview: **"You can invite people, edit dates and draw names."**
- Heading: **"You're the organiser now"**
- Greeting: "Hi {first_name},"
- Body: **"{organiser_name} has made you the organiser of {exchange_name}."** then **"You can now invite people, approve requests, edit the dates and draw names. You still can't see who got whom. Nobody can."**
- A "What's next" row: label "What's next", value **"Names are drawn on {day} at {time} {ZONE}. {n} of {m} wishlists are in."**
- Then: **"Rather not organise it? You can hand it to someone else who's taking part, from the exchange page."**
- CTA: **"View exchange"** → `action_url`, with the usual "Button not working?" fallback link.
- Sign-off: "Happy gifting,\nThe Unwrap team"
- Footer: "You're getting this because you're now organising {exchange_name}.\nUnwrap · Secret Santa, without the spreadsheet"
- Mandatory, no unsubscribe link. Recipient: the new organiser. Variables: `first_name, exchange_name, organiser_name, next_step, organiser_left_unwrap, action_url`.
- Board note: "The hand-over is instant and can't be declined, so the email says how to pass it on."

**⚠ Payload warning for E14 (the slice 14 item-136 trap again).** The "What's next" line needs the draw moment **and** the readiness counts (`{n} of {m} wishlists are in`). The outbox payload does not carry these today, and slice 14 already hit this with E16/E22 (open item 136). Plan for M4 to put `next_step` in the payload at enqueue time, computed inside the migration where the data is already to hand, rather than leaving the Edge function to fetch it per email. If that proves awkward, degrade the line out entirely rather than ship a wrong count — and say so.

### E17 · Gift day passed, names never drawn — NOT in slice 15 unless the owner says otherwise
The board exists and is specified, but it is tagged **"Recommendation"** and **P2**, not "In stories"/P0 like E13 and E14. The never-drawn *screen* is in scope (Q13); this *email* is a recommendation nobody has approved. Leave it out and log it as a candidate. Its spec, if it is later approved: subject "{exchange_name} still needs names drawn", preview "The gift day has passed. Set a new date or cancel.", heading "The gift day passed without a draw", body "{exchange_name} was set for {event_date}, but names were never drawn." then "Set a new gift day so the draw can run, or cancel the exchange if it's no longer happening. Everyone in it is waiting to hear from you.", CTA "Set a new date", mandatory.

---

## Builder — round 1 (progress note, steps 0-6) — 2026-12-02
- Step 0 audit: F1-F9 confirmed by reading. Q4 "moves automatically" confirmed: the organiser id is stored only in `exchanges.organiser_id` (every organiser read keys off it live; exclusions, join requests, members hang off the exchange). Only unsent `email_outbox.recipient_user_id` rows (E08/E15/E16) name the old organiser: OC-2 cancels them in M4. `update_exchange` accepts a new gift day while event_passed and never drawn (verified by a rolled-back run; join-by must be sent unchanged). No stop condition hit.
- Steps 1-6 done on the local stack (runner: `docker exec ... psql`, plus `supabase migration up`): 450 (55), 460 (28), 470 (38) all pass; 200 enum pin updated; 220, 370, 400, 435, 440, 445 stay green. Migrations: 20261202041628_exchange_writable_guard, 20261202042011_complete_exchange, 20261202042122_activity_kinds_slice15, 20261202075636_cancel_exchange.
- Steps 7-9 files written: 480_hand_over (40 tests) and 485_no_pair_leak_slice15 (18) pass via docker psql; migrations 20261202080454_hand_over added. Full `supabase db reset` + `supabase test db` run follows (see final handoff below).

---

## Builder — round 1 — 2026-12-02
- Task: slice-15 — database layer only (plan steps 0-9): security tests and migrations M0-M4 for cancel, hand over, complete
- Requirements: GCO-013, GCO-014, GCO-015 (database part); owner answers Q1-Q14, OC-1 to OC-6, C1, E13/E14 specs
- Files/components: branch `slice-15-cancel-handover-complete` (uncommitted). Migrations: `20261202041628_exchange_writable_guard`, `20261202042011_complete_exchange`, `20261202042122_activity_kinds_slice15`, `20261202075636_cancel_exchange`, `20261202080454_hand_over`. Tests: `450_writable_guard` (55), `460_complete` (28), `470_cancel` (38), `480_hand_over` (40), `485_no_pair_leak_slice15` (18); edited `200_activity_events` (enum pin).
- Work completed: official `npx supabase db reset` then `npx supabase test db`: Files=53, Tests=1373, Result: PASS. Nothing applied to any hosted project; types not regenerated.
- Outstanding issues: see "Deviations" below; steps 10+ (apply to dev, drift check, types, UI, email render/process, copy-pending entries) not started.
- Next action: main session applies M0-M4 to dev with owner approval, runs db:drift --strict, regenerates types; then UI/email rounds.

### Deviations from the plan (all small)
1. M0 (enum) has a later timestamp than M1/M2 (created in plan step 5); it only needs to precede M4, which it does. The 200 enum pin was updated in step 5, not step 8.
2. `get_repair_status` was NOT re-copied: it already returns no rows once `private.repair_kind` returns `none` for cancelled/complete (tested in 450 with real orphaned givers).
3. `claim_due_emails` is `create or replace`d twice (M3 adds E13, M4 adds E14 to the `other_name` sender lookup), same return type, one-line change each, diffed against source. E14 needs it so the email can name who handed over.
4. `public.complete_exchange` returns void; `tick` block 3 now calls `private.complete_exchange` (the unused `mem` variable was dropped with its loop; diffed, nothing else changed). Completion (button and tick) now also cancels the exchange's unsent emails (`last_error_code = 'completed'`) — this is new behaviour for the automatic close.
5. `get_exchange_invite_token` now refuses cancelled AND complete (22023, hint). The app's `getOrganiserExchange` must not call it for a cancelled/complete exchange (organiser opening their own Past exchange).
6. `get_cancelled_exchange`/`get_my_cancelled_exchanges` return `split_part(display_name,' ',1)` as `cancelled_by_first` (matches the app's `firstName`).
7. E14 payload: `next_step` = {drawn, draw_mode, draw_at (at-join-by only), wishlists_in, wishlists_of}; the sender (Edge function) must read it through `get_outbox_payload`, as for E11/E16/E19. OC-2 also stamps `last_error_code = 'handed_over'`.
8. Test-order lesson: a statement cannot see its own writes, so 480 reads state in a separate statement after the leaves.

### Findings for the next rounds
- F1 was real: before M1, `fix_pairs` ran on a cancelled exchange with an orphaned giver (450 shows `rematch/1`, then the guard fixed it). F2 and F3 confirmed red before M1.
- `send_email_invite` is revoked from `authenticated` (owner decision 2026-11-17), so 450 pins 42501 for it; a re-enable must add its own guard.
- Runner: all intermediate runs via `docker exec -i supabase_db_unwrap psql`; the final PASS above is the official `supabase test db`. A first stray `db reset` launched by a mis-backgrounded command overlapped the second one; the final reset completed cleanly (exit 0).

## Builder — round 2 (progress notes) — 2026-12-02
- Step 11 done: activity kinds became_organiser/organiser_changed in types/parse/group/copy + unit tests.
- Step 12 done: E13/E14 rendered (render.ts, types.ts, dates.ts formatMomentAt), routed (process.ts parseNextStep, index.ts reads next_step via get_outbox_payload), E15 cancel clause restored, 90 email tests pass. NOTE: default vitest forks pool fails in this shell with 'Cannot read properties of undefined (reading config)' (started mid-session, also on untouched files); --pool=vmThreads works.
- Steps 13-17 in progress: finish-copy.ts, types/queries/actions, Cancel/HandOver/Complete sheets, OrganiserTools, ExchangeDrawn/JustStarted/Complete/Cancelled components written; page wiring + Past row next.

- Steps 13-18 done (app layer, docs). Step 19: tsc, lint, tokens:check, vitest (vmThreads pool), build pass; slice 15 e2e 18/18 at 390/768/1440. Found and fixed a slice 14 parser bug on the way (docs/progress.md item 146). Full handoff below.

---

## Builder — round 2 — 2026-12-02
- Task: slice-15 — app layer (plan steps 11-19): Activity kinds, E13/E14 emails, types/queries/actions, Cancel, cancelled page and Past row, Hand over, Complete, never-drawn block, docs, checks
- Requirements: GCO-013, GCO-014, GCO-015; owner answers Q1-Q14, OC-1 to OC-6, C1, E13/E14 specs; Board copy section of this log
- Files/components: see "Changes" in the report returned to the main session (new: `features/exchanges/{finish-copy,closes}.ts`, `components/{CancelExchangeSheet,HandOverSheet,CompleteCard,FinishedSection,ExchangeComplete,ExchangeCancelled,NeverDrawnBlock}.tsx`, `tests/unit/finish.test.ts`, `tests/e2e/finish-signed-in.spec.ts`; changed: exchange page, Exchanges list, OrganiserTools, ExchangeDrawn, ExchangeJustStarted, ExchangeMemberView, RepairBlock, ReopenJoiningSheet, queries/types/actions, repair parser, activity feature, email shared files and `send-emails`)
- Work completed: all of steps 11-19 except the signed-in click-through by a person and the visual comparison against the design canvases (neither could be done by this agent). Slice 15 e2e (18 tests, 3 widths, includes the opt-in draw-then-complete flow) passes on the local stack.
- Outstanding issues: migrations M0-M4 not yet applied to the hosted dev project; `send-emails` not yet redeployed; docs/progress.md items 140-146; copy-pending rows for the owner.
- Next action: tester round 1, then reviewer; main session applies the migrations with the owner.
- Checks (builder round 2): `npx tsc --noEmit` pass; `npm run lint` pass; `npm run tokens:check` pass; `npx vitest run --pool=vmThreads` 23 files / 576 tests pass (the default pool fails in this shell with a Vitest worker error on every file, even untouched ones, so the plain command was not usable); `npm run build` pass (first run stops on the Next.js upgrade notice, the retry passes); `tests/e2e/finish-signed-in.spec.ts` 18/18 at 390/768/1440 on the local stack (opt-in draw-then-complete included); `tests/e2e/leave-repairs-signed-in.spec.ts` 3/3 draw-and-repair at three widths after the parser fix. Wider signed-in run (exchanges, invite-join, edit, approval-participants, activity): 96 of 114 passed first time; 9 more were stale assertions about Cancel and Leave, fixed and re-run green; 9 still fail for reasons outside slice 15 (see report).

---

## Tester — round 1 — 2026-12-02
- Task: slice-15 — tester verdict on the database and app layers
- Verdict: PASS. No Critical or High findings.
- Findings: T1-1 (Medium): a member of a drawn exchange past the gift day who is waiting for a repair was shown the never-drawn block ("Waiting for {organiser} to set new dates."). Wrong information, no data leak. Root cause confirmed as progress item 146. T1-2 (Low): E14 body was one paragraph where the board has two.
- Checks: e2e 18/18 finish and 9/9 leave-repairs, after a first-run failure caused by the environment. The picker shows names only, and all owner decisions were verified in code.
- Next action: builder fixes T1-1 and T1-2.

---

## Builder — round 3 — 2026-12-02
- Task: slice-15 — fix tester round 1: T1-1 (waiting needs a draw) and T1-2 (E14 two paragraphs)
- Requirements: GC-017 waiting state, GCO-014 E14 board copy
- Files/components: `supabase/migrations/20261202120000_waiting_needs_a_draw.sql` (new), `supabase/tests/security/490_waiting_needs_a_draw.sql` (new), `app/(app)/exchanges/[id]/page.tsx`, `supabase/functions/_shared/emails/render.ts`, `tests/unit/emails.test.ts`, `tests/e2e/finish-signed-in.spec.ts`, `docs/progress.md` (item 146)
- Work completed: T1-1 fixed at the root: `get_my_assignment` (create or replace, same shape and grants, so `database.types.ts` does not change) returns the waiting row only when `private.exchange_drawn_at(p_exchange) is not null`. pgTAP 490 written first and seen red on the never-drawn case before the migration. The page workaround is now `member.state === "drawn" || (event_passed && (assignment !== null || waiting))`, in both places it appeared (the same flaw was also in the `drawn` flag around line 118). T1-2: E14 is two paragraphs, test updated.
- Outstanding issues: migration 20261202120000 is a sixth, unapplied migration; the main session applies it with the rest. No type regeneration needed.
- Next action: tester re-test T1-1 and T1-2, then reviewer.
- Checks: `npx supabase db reset` then `npx supabase test db` Files=54, Tests=1376, PASS. tsc, lint, tokens:check pass. `npx vitest run --pool=vmThreads` 23 files, 577 tests pass. e2e with E2E_ALLOW_DRAW=1 on port 3000: finish + leave-repairs 26 passed, 4 failed in the first run (3 were the new test, whose first version counted a waiting row that only renders with a list attached, a test bug; 1 was a desktop Cancel test that failed once and passed on re-run, not reproduced, cause not identified). After correcting the new test, the new test and the Cancel test pass at 390/768/1440 (6/6). I did not re-run the whole two files after that edit.
- Test 490 location: new file, because 310 and 460 each own a different feature, and 420 already covers the orphan positive but not the never-drawn negative; 490 holds both sides in one place.

---

## Reviewer — round 1 — 2026-12-02
- Task: slice-15 review (GCO-013, GCO-014, GCO-015)
- Verdict: **APPROVED.** No Critical, High or Medium findings. Migrations 1-5 need no amendment before they are applied.
- Work completed: full read of the task log and CLAUDE.md; full diff against origin/main; the writable-guard audit rebuilt independently from every `create function public.*` in supabase/migrations, plus a check for direct-table write policies; targeted reads of get_participants, the recipient/mark allowlists, update_exchange, get_draw_summary, private.orphans, exchanges_visible, ListRow, Sheet, Button. Did not re-run the suites.
- Pair secrecy: verified clean end to end. No new function reads private.assignments for content; drawn-ness is read only through private.exchange_drawn_at (a moment), satisfying test 220 #41. No return shape, email payload or Activity row carries a giver, receiver or address. C1 holds in the SQL, the type and the component. The new organiser gains nothing: every organiser read keys off exchanges.organiser_id live, and the only draw read stays the per-giver get_my_assignment. Error mapping leaks nothing, and the organiser check precedes the writable guard everywhere, so a member or outsider still learns no state.
- Writable guard: confirmed exhaustive. There are **no** insert/update/delete RLS policies on exchanges, exchange_members, assignments, join_requests or activity_events, so every exchange write goes through an RPC and the RPC-level audit is complete. Wishlist write policies are owner-scoped and deliberately survive, which is what the Cancel copy promises.
- Findings, all Low: R1-1 (member "never drawn" still inferred from the viewer's own assignment; latent, no reachable case found) -> open item 148. R1-2 (caret on a non-interactive ListRow) -> **fixed in this slice**. R1-3 (edit sub-line paraphrased from the board) -> **fixed in this slice**, COMPLETE_COPY.editSub added. R1-4 (getHandOverCandidates catch hides a read failure) -> item 149. R1-5 (completion does not settle pending join requests) -> item 150. R1-6 (organiser_tz does not follow the organiser) -> item 151. R1-7 (every false from private.complete_exchange reported as hint `complete`) -> item 152.
- Tester findings: T1-1 resolved at the root in migration 20261202120000 with pgTAP 490 written first; T1-2 resolved. The two things the tester could not do are the two the slice still owes (item 144).

## Main session — 2026-12-02
- Verified independently, not taken on report: `npx supabase test db` -> Files=54, Tests=1376, Result: PASS. Full e2e re-run of both specs with E2E_ALLOW_DRAW=1 at 390/768/1440 -> **30 passed**, clearing the one flaky Cancel test the builder saw. typecheck, lint, tokens:check pass; 577 unit tests pass (`--pool=vmThreads`; plain `npx vitest run` is broken in this shell on every file, untouched ones included, and no test config was changed - environment fault, to be confirmed in CI).
- Fixed the reviewer's R1-2 and R1-3 directly; logged R1-1 and R1-4 to R1-7 as open items 148-152.
- Corrected a branch error: the branch had been cut from a stale local main and was missing merged PR #33, so the builder independently re-fixed the same slice 14 parser bug. origin/main merged in and the duplicate resolved to the already-merged version.
- Still owed before "Done": the six migrations applied to the hosted project (owner approval), `send-emails` redeployed (item 141), the owner's signed-in click-through and the design-canvas comparison (item 144).
