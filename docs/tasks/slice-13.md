# Slice 13 — Edit exchange

Story: GCO-010. Plan: §13. Boards: S34.

---

## Planner — round 1 — 2026-11-29
- Task: slice-13 — Edit exchange (GCO-010)
- Requirements: GCO-010; GC-026 (reminders follow date edits); GC-007 ("Dates changed" event); GCO-011 (date edit clears the blocked state); GCO-007 (reopened join-by, slice 14); Decisions table rows "Gift day (2026-11-09)", "Budget ranges", "Draw, names drawn and reveal (2026-11-22)"; plan §3, §5, §6, §13; AC-1 to AC-24 below
- Files/components: `features/exchanges/components/StartExchangeFlow.tsx`, `features/exchanges/actions.ts`, `features/exchanges/queries.ts`, `features/exchanges/types.ts`, `features/exchanges/copy.ts`, `features/exchanges/components/OrganiserTools.tsx`, `features/exchanges/components/JoiningClosedCard.tsx`, `features/exchanges/components/DrawBlockedCard.tsx`, `app/(app)/exchanges/[id]/page.tsx`, new `app/(app)/exchanges/[id]/edit/page.tsx`, `components/ui/DateField.tsx`, new migration and security test, `supabase/functions/_shared/emails/{types,render}.ts`
- Work completed: Plan written
- Outstanding issues: Q1 to Q10 in section I
- Next action: Owner reviews plan and answers open questions; then builder

### Sources read (verified)
- CLAUDE.md.
- `docs/user-stories.md`:
  - the Decisions table and the v1.1 table
  - GCO-010 (lines 1593–1623)
  - GC-007 event types (lines 353–365)
  - GC-026 (lines 1061–1100)
  - GCO-007 reopen (lines 1504, 1513)
- `docs/implementation-plan.md` §3 (line 46, route `/exchanges/[id]/edit`), §5 (exchanges columns), §6 (invariants), the slice table (13 = GCO-010, S34, "locked-field rules, 'Tell everyone' email"; 14 = "reopen").
- `docs/progress.md`: items 62, 82, 127 and 128, and the rows for slices 12 and 13.
- `docs/copy-pending.md` line 85: the "Edit exchange" button and "To let more people in, change the join-by date." were held back until editing exists.
- `docs/tasks/slice-12-boards.md` (oclosed note, blocked card, email inventory).
- Migrations:
  - `create_exchange` in `20261113105806_rate_limits.sql`
  - the exchanges select policy
  - the outbox template check in `20261124192342_scheduled_jobs.sql`
  - the function list from all migrations
- Code: `OrganiserTools.tsx`, `StartExchangeFlow.tsx` (step structure), `DateField.tsx` (the min logic).

**Boards I could not inspect:** S34 Org-Edit-default and Org-Edit-afterdraw, the E11 email board (assumed to be "details changed"), Exchange-Detail-oclosed (I only have the text recorded in slice-12-boards.md), and any edit error, busy, offline or success states.

### A. Locked-field rules
- **Verified (GCO-010):** the editable fields are "the same fields as the Basics and Budget & dates steps":
  - name (40 characters) and note (280)
  - budget preset, from the 4 presets in the Decisions table
  - join-by date
  - draw mode and draw time
  - gift day (a date only)

  Before the draw, all of these are editable.
- **Verified:** after the draw, only the budget and the gift day can change. The content line is "After names are drawn, only the budget and gift day can change." It is to be confirmed against board Org-Edit-afterdraw.
- **Verified:** while joining is reopened (GCO-007), the join-by date can change too. Reopening is built in slice 14 (plan table), so it cannot happen yet (assumed; nothing writes `reopened_join_by_at` today).
- **Verified (edge cases):**
  - dates out of order are refused: the join-by day must be before the gift day, in both modes (Decisions table)
  - a gift day before today in the organiser's zone is refused
- **Verified:** in `create_exchange`, the draw time is the join-by time in `at_join_by` mode. It is not a separate column value; `draw_at = join_by_at`.
- **Not stated** (Q1 to Q4): whether the "rules" step fields (taking part, approval) are editable; editing after joining closes; editing after the gift day passes; and whether the gift day may move before a join-by that has already passed after an early draw.
- **Verified (invariant 12):** completed exchanges are read-only. Cancelled ones are assumed read-only too.

### B. Edit flow
- **Route:** `/exchanges/[id]/edit`, organiser-only (verified, plan §3). Non-organisers get the existing NotAvailable state (assumed: same pattern as `/exclusions`).
- **Entry points:**
  - an "Edit details" row in Organiser tools (verified in the slice-12-boards text: "Exclusions and Edit details rows present")
  - the "Edit exchange" action on the joining-closed card (Exchange-Detail-oclosed, item 82)
  - the "Change join-by date" action on the blocked card (spec text in slice-12-boards line 99), assumed to link to the same page
- **Form:** I assume a single page, because the board name is "Org-Edit-default" and not a stepper; the S34 layout is not verified. It reuses the field blocks of steps 1 and 2. After the draw, the locked fields are shown read-only or left out, depending on what the board shows (Q10). Below the fields sits a "Tell everyone what changed" checkbox, ticked by default (verified).
- **After a successful save:** I assume it goes back to `/exchanges/[id]` with a toast. The toast copy has no source and goes to copy-pending.
- **Change detection:** with nothing changed, nothing is written and no email is sent (assumed; copy goes to copy-pending).

### C. "Tell everyone" email
- **Verified (GCO-010):** it goes to "every other member", lists what changed, and is ticked by default.
- **Code:** no template exists in `render.ts` or `types.ts`, and E11 is not in the outbox check. My best guess is E11. The inventory lists "T12 E11" among the P0 emails and mentions "fold into E11" for reminders. However, progress.md (2026-11-03) says "No E10 or E11 email designs, intentionally". That is a conflict, so it is Q5.
- **Work needed:**
  - a new outbox template code: the check constraint is replaced by a migration
  - `enqueue_email` handling
  - `claim_due_emails` columns, carrying the changed fields: old and new values of budget, join-by, draw time and gift day, never a person
  - `EmailTemplate` and the payload type
  - a render function
- **Recipients:** active members except the organiser (assumed meaning of "every other member"). People with pending requests are not included (assumed).
- **Opt-out (Q6):** GC-026 lists only 4 toggles and an always-sent list, and neither includes this email.
- **Content:** dates are formatted in the recipient's zone. The gift day is shown as stored.
- **Pair secrecy:** the payload carries no assignment data.

### D. Database
- **Verified:** there is no `update_exchange` or `edit_exchange` function, and `public.exchanges` has a select policy only, with no update grant. A new definer RPC is needed: `public.update_exchange(p_exchange uuid, p_name, p_note, p_budget, p_join_by_date, p_draw_mode, p_draw_time, p_gift_day, p_notify boolean)`. It needs owner approval (CLAUDE.md "ask before adding").
- **What the RPC does:**
  - checks `organiser_id = auth.uid()`
  - locks the exchange row (`for update`)
  - derives the state with `private.exchange_status`
  - refuses changed locked fields with errcode 22023 and a hint that names the field
  - validates the same way as `create_exchange`, using the stored `organiser_tz` (Q7)
  - refuses complete or cancelled exchanges
  - writes the change
  - if join-by, draw time or draw mode changed, clears `draw_blocked_reason` (verified intent: scheduled_jobs.sql line 38, "the date edit in slice 13 clears the reason")
  - if a date changed, cancels or moves pending E23/E24 outbox rows: the claim already cancels reminders that are no longer needed, and the tick's "resend only if later" dedupe stays as it is (GC-026)
  - if `p_notify`, enqueues the email per recipient
  - if dates changed, adds a "Dates changed" activity event (Q8: new activity kind = schema change)
  - After a join-by or draw-time edit, resets `draw_blocked_reason` to null so the next tick retries
- **Security test (written first):** new `supabase/tests/security/410_update_exchange.sql`. It must prove:
  - anon cannot execute the function
  - an outsider, a member and a removed member get `42501`
  - another exchange's organiser is refused
  - the organiser succeeds before the draw
  - after the draw, a name, join-by or draw-mode change is refused, while budget and gift day succeed
  - a complete or cancelled exchange is refused
  - a past gift day and dates out of order are refused
  - no assignment row is read or changed, and the assignment count is the same before and after
  - the activity event and outbox payload contain no giver or receiver fields
  - the outbox has no email for the organiser
  - after the edit, `draw_blocked_reason` is null
  - the function is added to allowlist test 210 for authenticated only, and 220 is updated for the new template
  - no direct `update` on `public.exchanges` is possible (insufficient_privilege)

### E. Reuse
- **Unchanged:**
  - DateField and TimeField12
  - RadioGroup and Checkbox
  - Field, Button and Header (with back)
  - Toast, Alert (including the offline banner) and LoadError
  - `summary.ts` (the dates summary sentence)
  - the budget map
  - `lib/dates`
- **Needs new props or extraction:**
  - Extract the Basics fields and `DatesStep` out of `StartExchangeFlow.tsx` into shared field components. Each takes a `locked` prop or omits fields. Behaviour for creating stays the same.
  - `OrganiserTools` gets an `editHref` row. After the draw, owner Q8 of slice 10 says "only Exclusions" remains, so the Edit row after the draw conflicts with that decision. GCO-010 allows editing after the draw, so this is Q9.
  - `JoiningClosedCard` gets the "Edit exchange" action and the board sentence back (copy-pending line 85).
  - `DrawBlockedCard` gets "Change join-by date", if the owner confirms it.
- Server Action pattern: copy the `createExchange` action in `features/exchanges/actions.ts` (parse, call the RPC, map hints to field errors).

### F. Open items
- **62:** editing lands here, so item 62 can close once the slice ships (verified the item asks for this).
- **82:** yes. The "Edit exchange" action on oclosed and the held-back sentence "To let more people in, change the join-by date." are restored, if Q2 is yes. Then close 82.
- **127:** this slice does not add reopening (slice 14). It is safe to leave 127 open and retarget it to slice 14. Optional: the edit RPC may already read `greatest(join_by_at, reopened_join_by_at)`.
- **128:** I recommend fixing it in this slice as its own commit (CLAUDE.md "fix root causes in the shared place"). Edit is the first form where the DateField starts with an existing value, so the bug becomes visible. Root cause still to find: `isMonthBeforeMin` and `previous` at lines 106–112. Owner OK needed, because it is outside GCO-010.

### G. Acceptance criteria
- **AC-1:** Only the organiser can open `/exchanges/[id]/edit`. Anyone else sees Not available, and the RPC refuses them in the database. (GCO-010, invariant 10)
- **AC-2:** Before the draw, name, note, budget, join-by, draw mode, draw time and gift day are editable. (GCO-010 In scope 1)
- **AC-3:** After the draw, only budget and gift day are editable, and the page shows "After names are drawn, only the budget and gift day can change." (exact text pending the board). (GCO-010 In scope 2, Content)
- **AC-4:** The database refuses a locked field changed after the draw, even with a forged request. (GCO-010 edge case)
- **AC-5:** A join-by day that is not before the gift day is refused, with a field error. (Decisions Gift day; GCO-010 edge case)
- **AC-6:** A gift day before today in the organiser's zone is refused. (GCO-010 "Event moved earlier than now")
- **AC-7:** A join-by in the past is refused before the draw. (create rules, assumed to apply here too)
- **AC-8:** Budget shows only the 4 presets, as Naira ranges and never `$`. (Decisions Budget ranges)
- **AC-9:** "Tell everyone what changed" is ticked by default. When ticked, each other active member gets one email listing what changed. The organiser gets none. When unticked, no email is sent. (GCO-010 In scope 4)
- **AC-10:** The email and the activity event never name a giver or recipient, and never carry an email address. (Pair secrecy; core rule)
- **AC-11:** Dates in the email show in each recipient's zone. The gift day is shown as stored. Join-by and draw times show in each viewer's zone on the page. (Decisions Gift day; global time-zone rule)
- **AC-12:** Reminders follow the new dates. A pending E23/E24 for an old date is not sent. A reminder already sent is resent only if the new date is later. (GC-026 edge case)
- **AC-13:** A date edit on a blocked exchange clears the blocked reason, and the next tick tries once. (GCO-011, scheduled_jobs note)
- **AC-14:** A complete or cancelled exchange cannot be edited. (invariant 12)
- **AC-15:** Saving with no changes writes nothing and sends nothing. (assumed; confirm)
- **AC-16:** After saving, the page returns to the exchange page, and the exchange page shows the new values.
- **AC-17:** Organiser tools has an Edit details row in the states the owner approves. (Q9)
- **AC-18:** The joining-closed card shows "Edit exchange" and the restored sentence. (item 82, if Q2 is yes)
- **AC-19:** A "Dates changed" Activity event goes to everyone but the organiser when a date changes. (GC-007, if Q8 is approved)
- **AC-20:** The page has loading, error (load and save), offline (save disabled, banner) and busy states. The keyboard does not cover Save on mobile.
- **AC-21:** The fields are keyboard-reachable and labelled. Errors are linked to their fields. Focus goes to the first error.
- **AC-22:** The page works at 390, 768 and 1440, using design tokens only.
- **AC-23:** On the new-exchange flow, behaviour is unchanged after the field extraction (regression).
- **AC-24:** "Previous month" is disabled in the month of `min` (item 128, if accepted).

### H. Files (approximate)

New:
- `supabase/tests/security/410_update_exchange.sql`
- `supabase/migrations/<ts>_update_exchange.sql`
- `app/(app)/exchanges/[id]/edit/page.tsx`
- `features/exchanges/components/EditExchangeForm.tsx`
- shared field components extracted from StartExchangeFlow (e.g. `features/exchanges/components/ExchangeFields.tsx`)
- E2E spec `tests/e2e/edit-exchange-signed-in.spec.ts`
- unit tests for the change-detection and diff helper

Modified:
- `features/exchanges/components/StartExchangeFlow.tsx`
- `features/exchanges/actions.ts`, `queries.ts`, `types.ts` (an edit view type with no draw-blocked or assignment fields) and `copy.ts`
- `OrganiserTools.tsx`, `JoiningClosedCard.tsx` and `DrawBlockedCard.tsx`
- `app/(app)/exchanges/[id]/page.tsx`
- `supabase/functions/_shared/emails/types.ts` and `render.ts`
- security tests 200 (if a new activity kind), 210 and 220
- `components/ui/DateField.tsx` (item 128)
- `lib/supabase/database.types.ts`, regenerated and never hand-edited
- `docs/copy-pending.md`, `docs/progress.md` and `docs/user-stories.md` (GCO-010 Updated note)

### Steps
1. The owner answers Q1 to Q10 and approves the RPC, the template code and the activity kind.
2. Extract the step 1 and 2 fields from StartExchangeFlow into shared components. Result: the create flow's unit and e2e tests still pass. (Can start now.)
3. Write 410 and edit 200, 210 and 220. Result: they fail with no function.
4. Write the migration (RPC, template check, enqueue, claim columns, activity kind if approved). The main session applies it with owner approval, runs the drift check and regenerates the types. Result: 410 passes in CI.
5. Add the template to `types.ts` and `render.ts`, with a unit test. Result: snapshot or fixture tests pass.
6. Add the query that loads the edit view and the Server Action. Result: unit tests for hint-to-field mapping.
7. Build the edit page and form, with the locked variant and all states.
8. Add the entry points (tools row, oclosed card, blocked card).
9. Write the e2e at 3 widths.
10. Fix DateField (item 128) as a separate commit.
11. Update the docs and copy-pending.
12. Run typecheck, lint, tokens:check, tests, build and e2e.
13. Do the signed-in click-through as organiser (taking part and just organising), member, outsider and visitor.

## Owner decisions — 2026-11-29

### Q1–Q10 answers

| Q | Answer | Effect on plan |
|---|---|---|
| Q1 | Only the step-1/2 fields are editable. "Taking part" and "join approval" are NOT. | No step-3 fields in the edit form. |
| Q2 | Yes — moving join-by to a future date reopens joining and allows draw-mode change. | Edit page allows this before the draw; slice 14 handles the full "reopen" flow. |
| Q3 | Yes — editing allowed in event-passed state. | No block on editing when gift day has passed. |
| Q4 | Still after — new gift day must still be after join-by, even after an early draw. | The RPC validates: gift day > join-by always. |
| Q5 | E11 is confirmed as "Tell everyone what changed". Board: `project/Email-E11.dc.html`. | E11 email to implement. |
| Q6 | Give the email its own toggle ("Tell everyone what changed"), ticked by default. | New toggle only, not in GC-026's four. No unsubscribe link (mandatory). |
| Q7 | Update `organiser_tz` to current zone on edit. | RPC accepts the current zone from the client and stores it. |
| Q8 | Yes — add a `details_changed` activity_kind value. New Activity row for every member (not organiser). | New enum value; migration; security test update. |
| Q9 | Yes — "Edit details" row in Organiser tools after the draw. Blocked card "Change join-by date" links to the edit page. | OrganiserTools and DrawBlockedCard updated. |
| Q10 | Single page. After the draw, locked fields are shown **read-only**. | Locked fields render as read-only text, not hidden. |

### Approved copy

**Edit page (S34)**

| Element | Copy |
|---|---|
| Page heading | `Edit exchange` |
| Primary CTA | `Save changes` |
| Secondary | `Cancel` |
| Notify toggle | `Tell everyone what changed` |
| Toggle default | Ticked |
| After-draw locked notice | `After names are drawn, only the budget and gift day can change.` |
| Save disabled | When nothing has changed (no toast needed) |
| Success toast | `Changes saved.` |
| Save error | `We couldn't save your changes. Nothing has changed, so you can try again.` |

**E11 email** (from board `project/Email-E11.dc.html`)

| Field | Copy |
|---|---|
| Subject | `{{exchange_name}} has changed` |
| Preview text | `{{organiser_name}} updated the details. Here's what's different.` |
| Heading | `Some details have changed` |
| Intro | `{{organiser_name}} updated {{exchange_name}}. Here's what's different:` |
| Changed field label (gift day) | `Gift day` |
| Was line | `Was {formatted_date}` |
| Now line | `Now {formatted_date}` |
| Changed field label (budget) | `Budget` |
| Was line | `Was ₦X to ₦Y` |
| Now line | `Now ₦X to ₦Y` |
| Reminders note | `Any reminders we send will follow the new dates.` |
| CTA button | `View exchange` |
| Fallback | `Button not working? Paste this link into your browser:` |
| Sign-off | `Happy gifting, The Unwrap team` |
| Footer | `You're getting this because you're in {{exchange_name}}.` |

Variables: `first_name, organiser_name, exchange_name, changes (array of {field, was, now}), action_url`

**Activity row**

| Element | Copy |
|---|---|
| Row text | `{organiser_name} updated the exchange — {changed fields listed}.` |
| Example | `Amaka updated the exchange — gift day and budget.` |
| `activity_kind` | `details_changed` |

### I. Open questions for the owner
1. Are "taking part" and "join approval" (step 3 of create) editable? GCO-010 names only the Basics and Budget & dates steps.
2. Before the draw, after joining has closed (or the draw is blocked), can the organiser move join-by to a future date, which reopens the invite link? The canvas note says yes ("where the join-by date can be moved later"). Please confirm that this reopens joining and that the draw mode can still change then.
3. After the gift day passes (event passed, awaiting completion), is editing allowed at all?
4. After an early draw (draw happened before join-by), must the new gift day still be after the old join-by, or only not in the past?
5. Which email code and board is "Tell everyone what changed"? progress.md says there is "no E11 design, intentionally", while the inventory lists E11 as P0. Please supply or confirm the board's subject, preview, body and CTA.
6. Is that email always sent (like E15), or covered by a toggle? GC-026 lists neither, and the toggle list is exact copy.
7. Which zone do edited dates use: the stored `organiser_tz`, or the organiser's current zone (and update `organiser_tz`)?
8. Do we add the "Dates changed" Activity event (GC-007) in this slice? It needs a new `activity_kind` value (a schema change).
9. After the draw, Organiser tools shows "only Exclusions" (slice 10, Q8). May an "Edit details" row be added back now? Should the blocked card's "Change join-by date" link to the edit page?
10. S34 layout: single page or steps? After the draw, are locked fields shown read-only or hidden? What are the success toast, no-change, and save-error copy?

## Builder — round 1 — 2026-11-29
- Task: slice-13 — Edit exchange (GCO-010)
- Requirements: GCO-010; GC-026; GC-007; GCO-011; Q1–Q10 all answered 2026-11-29
- Files/components: See Changes below
- Work completed:
  - Security test `supabase/tests/security/410_update_exchange.sql` written (plan(27) assertions; not run — migration not applied)
  - `supabase/tests/security/200_activity_events.sql` updated: added `details_changed` to enum assertion
  - `supabase/tests/security/220_email_outbox.sql` updated: E11 in template check, `changes` in claim columns allowlist
  - `supabase/migrations/20261129145538_update_exchange.sql` written: `details_changed` enum value, E11 constraint, claim_due_emails with changes column, `update_exchange` RPC (SECURITY DEFINER)
  - `supabase/functions/_shared/emails/types.ts`: added E11 to EMAIL_TEMPLATES, `changes` field to RenderInput
  - `supabase/functions/_shared/emails/render.ts`: E11 case renders "Some details have changed" email
  - `supabase/functions/send-emails/process.ts`: `changes` column in parseDueRow
  - `features/exchanges/types.ts`: `ExchangeForEdit` type added
  - `features/exchanges/queries.ts`: `getExchangeForEdit` query added
  - `features/exchanges/actions.ts`: `updateExchange` server action added (import fix: `isBudgetPreset` from `@/lib/money/budget`)
  - `features/exchanges/copy.ts`: `edit` section added with all approved copy
  - `features/exchanges/components/ExchangeFields.tsx`: NEW — shared field components extracted from StartExchangeFlow
  - `features/exchanges/components/StartExchangeFlow.tsx`: refactored to use shared ExchangeFields
  - `features/exchanges/components/EditExchangeForm.tsx`: NEW — client form with locked/unlocked state
  - `app/(app)/exchanges/[id]/edit/page.tsx`: NEW — server page, organiser-only
  - `features/exchanges/components/OrganiserTools.tsx`: `editHref` prop, Edit details row
  - `features/exchanges/components/JoiningClosedCard.tsx`: accepts `exchangeId`, adds Edit exchange button and hint text
  - `features/exchanges/components/DrawBlockedCard.tsx`: "Change join-by date" link for the `few` reason
  - `features/exchanges/components/ExchangeJustStarted.tsx`: always renders OrganiserTools with editHref, passes exchangeId to JoiningClosedCard
  - `features/exchanges/components/ExchangeDrawn.tsx`: always renders OrganiserTools for organiser, passes editHref
  - `components/ui/DateField.tsx`: added `disabled` prop
  - `components/ui/TimeField12.tsx`: added `disabled` prop
  - `tests/unit/emails.test.ts`: added `changes` to base input factory, updated migration file reference
  - `docs/copy-pending.md`, `docs/progress.md`: updated
  - Typecheck: PASS. Lint: PASS. tokens:check: PASS. Build: PASS. Unit tests: 518/518 PASS.
- Outstanding issues:
  - Migration not applied to dev (item 131). Owner must apply, regenerate db:types, then run security tests.
  - Security tests 410, 200, 220 not run (blocked on migration).
  - E2E test not written (item 133).
  - Signed-in click-through not done (item 134, blocked on migration).
  - DateField item 128 deferred (item 132).
  - `send-emails` Edge Function must be redeployed with E11 (item 135).
  - `update_exchange` RPC cast in actions.ts (`supabase as unknown`) will be replaced by proper generated types after db:types regeneration.
- Next action: Main session appends this handoff to the log and asks owner to apply the migration
