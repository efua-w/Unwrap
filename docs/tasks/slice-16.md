## Planner — round 1 — 2026-12-03
- Task: slice-16 — Account: Profile, email change, Privacy (explainer and export), Delete account, delete an attached wishlist (GC-024, GC-025, GC-027, GC-028, GC-030)
- Requirements: GC-024, GC-025, GC-027, GC-028, GC-030; touches GC-005, GC-010, GC-015, GC-017, GC-026, GC-029, GCO-006, GCO-007, GCO-011, GCO-013, GCO-014. Bound by both decision tables, copy-pending row 126, progress items 40, 48, 97. Draft acceptance criteria AC-1 to AC-40.
- Work completed: read CLAUDE.md, both decision tables, the five stories and everything they link to, implementation-plan (§5, routes line 48, risk line 154, rows 16/17), progress.md, copy-pending.md, docs/tasks/slice-15.md end to end, docs/tasks/slice-12-boards.md, docs/email-templates.md, supabase/config.toml [auth.email]. Migrations read: profiles_user_settings, wishlists, share_and_default_visibility, exchange_lists, email_outbox(+details), recipient_list_and_marks, leave_and_repairs, exchange_writable_guard, cancel_exchange, hand_over. App read: profile/page.tsx, DeleteWishlistSheet.tsx, lib/supabase/admin.ts, send-emails/process.ts. Boards NOT read (no access).
- Outstanding issues: Q1 is a blocking schema conflict; the B-list of boards needs transcribing; owner questions Q1–Q16.
- Next action: owner answers Q1–Q16; main session transcribes the B-list boards into a "Board copy" section; planner round 2 writes final signatures and the step list. **The builder must not start before round 2.**

### Status: NEEDS CLARIFICATION
Blocked by Q1 (account deletion cannot remove the login under the approved schema), the missing board copy, and Q2/Q3 (which emails are in scope). The GC-030 part (A) depends only on Q9 and the S24 board, and could be split out as READY first.

### Scope — in (proposed)
- **A. GC-030, delete an attached list** (closes item 40). The confirmation names every exchange and says the items stay. A list with no live items detaches on delete. Undo restores it. The kept subline already exists at `features/exchange-list/copy.ts:116`.
- **B. GC-024 Profile (S42).** Name edit ("name required"), masked email, rows for Account, Notifications, Privacy in that order, Log out. Photo depends on Q4.
- **C. GC-025 Account (S43).** "Signs in with: Email code". The approved line "Used for sign-in codes. Organisers of your exchanges can see your email." (copy-pending row 126) replaces the story's "Never shown to others.", which the 2026-11-16 decision made untrue. Change email via Supabase Auth: a code to the new address; the address changes only once that code is entered. Handles "already in use" and a failed check. A "Delete my account…" entry.
- **D. GC-027 Privacy (S45)** (closes item 48). Read-only "Who sees what" explainer: "Organisers see who has joined and who has a wishlist, but never who got whom." Plus "Request a copy of my data" — a JSON file by email (E25), at most 3 requests a day. Default visibility already exists.
- **E. GC-028 Delete account (S46).** The sheet lists what is deleted and which exchanges are affected. Per organised live exchange: "Choose a new organiser for {exchange}." (reuses `get_hand_over_candidates`/`hand_over_organiser`); with no candidates: "{exchange}, which you organise, is cancelled. Everyone in it is told." (reuses `cancel_exchange`). On confirm, in ONE transaction: hand-overs and cancels, leave every live exchange (after the draw this sets up the GC-017 repairs), withdraw pending requests, soft-delete every wishlist, anonymise the profile ("Former member", photo cleared), remove the login.
- **E13/E14 account-deletion variants** (`organiser_left_unwrap = true`) — in scope; slice 15 deliberately left the flag unbuilt.
- **E25 "Your data is ready"** — in scope (GC-027 says the copy is emailed).
- **E26 "Account deleted"** — depends on Q3 (P2 on the inventory, like E17 which slice 15 left out).

### Scope — out
- Phone and SMS entirely (Decisions 2026-11-03; CLAUDE.md). **The boards `Acc-Phone-*`, `Acc-Verify-phone`, `Acc-Account-phoneadded` are not built** — log as dropped.
- Social sign-in, password, push, "Send a test".
- A later purge of soft-deleted data (GC-030 RAIDS: any purge must skip attached lists). Noted only.
- Profile photo upload if Q4 keeps it in slice 17.
- E17 and the open slice 15 items (142, 143, 145–153).

### Approach
- Writes with rules go through SECURITY DEFINER RPCs keyed on `auth.uid()`, pgTAP first, as in slices 14 and 15. Ids passed in are targets only.
- **Deletion is one RPC, `public.delete_my_account(p_handovers jsonb)`** (array of `{exchange, member}`), one transaction, so a failure leaves nothing half done. It calls the existing `public.hand_over_organiser` and `public.cancel_exchange` directly — `auth.uid()` is still the caller inside a definer function, so neither body is copied (avoids the slice 14 R5 copy-old-body bugs). It then marks this transaction's E13/E14 rows `organiser_left_unwrap: true` via `where sender_id = v_uid and template in ('E13','E14') and created_at = now()` (transaction time; the same pattern E11/E19 use). Then `public.leave_exchange` for each remaining active membership in a live exchange — leaving refuses an organiser, so hand-overs and cancels must run first. Cancelled and complete exchanges are skipped and stay as a record.
- **Anonymise:** `display_name = 'Former member'`, `avatar_path = null`, `anonymised_at = now()`, every `wishlists.deleted_at` set. Every name read is live, so Activity, Participants, Exchanges rows, E16 and pickers all follow with no other change.
- **Removing the login** depends on Q1.
- **Export:** E25 goes through the existing outbox. The JSON is built at send time by a service_role-only function, so no copy of personal data sits in the outbox payload; the sender attaches it through Resend's attachment field (existing dependency).
- **Email change:** Supabase Auth `updateUser({ email })` then `verifyOtp({ type: 'email_change' })`, reusing the existing OTP input and Verify pattern. No hand-built auth (never-do 4). Queued emails resolve the address live from `auth.users`, so they follow the change.
- **GC-030:** `delete_wishlist` replaced with the same signature and return type; it also detaches the list where it has no live items, but only in exchanges that are not cancelled or complete. New read `get_wishlist_exchanges(uuid)` for the confirmation. `restore_wishlist` unchanged.

### Affected areas (E = existing, N = new)
- **DB (all new files):** M1 `kept_lists` (replaces `delete_wishlist`, adds `get_wishlist_exchanges`, possibly a one-off data fix per Q9). M2 `account_emails` (template constraint + E25 and E26 if Q3, on top of the full current list E06–E16, E19, E21–E24 copied from 20261202080454; `claim_due_emails` create-or-replace, same return type, letting account templates through with no exchange; `request_data_export()`; `get_data_export(p_outbox uuid)` service_role only). M3 `delete_account` (`get_account_deletion_preview()`, `delete_my_account(jsonb)`; auth removal per Q1, possibly an FK/trigger change on profiles — schema change, owner approval). M4 `profile_name` probably unnecessary (the `grant update (display_name)` already exists).
- **Edge function (E):** `_shared/emails/{types,render}.ts`, `send-emails/{process,index}.ts` — account templates with no exchange, the attachment, the E13/E14 variant wording.
- **App:** `app/(app)/profile/page.tsx` (E), `app/(app)/profile/account/page.tsx` (N, route already in plan line 48), `app/(app)/profile/privacy/page.tsx` (E), the email-change verify page (route per Q6), `features/account/{actions,queries}.ts` (E); new `ProfileNameForm`, `ChangeEmailForm`, `DeleteAccountSheet` (per-exchange organiser picker reusing HandOverSheet parts), `DataExportCard`, `WhoSeesWhat`; `DeleteWishlistSheet.tsx` and `features/wishlists/actions.ts` (E); `lib/auth/session.ts` `requireProfile` treats an anonymised profile as signed out (E); `features/account/notifications-copy.ts` only if the Always-sent line changes. `lib/supabase/database.types.ts` regenerated by the main session, never hand-edited.
- **pgTAP (N):** 500_kept_lists, 510_data_export, 520_delete_account, 530_delete_account_no_leak, 540_anonymised_reads. Shape pins to update: 220 (template list), 030 (function allowlist); 370 (claim columns) must stay unchanged.
- **Owner config (not code):** hosted Auth "Secure email change" and the "Change email address" template (Q5). Redeploy `send-emails` before E25, E26 or the variants can send (as item 141).

### Steps (draft; round 2 fixes signatures after the answers)
0. **Read before writing:** the latest `delete_wishlist`/`restore_wishlist`, `get_shared_wishlist`, `enqueue_email` (the recipient_email branch; whether it sends with no exchange), `cancel_pending_emails`, `private.mark_email_*`, `render.ts` E13/E14, the `deleteWishlist` action and its Undo toast. **Stop and report** if `enqueue_email` cannot queue a row with no exchange, or if a rolled-back `delete from auth.users` fails for any reason other than the profiles FK.
1. Write 500_kept_lists → FAIL. 2. Write M1 → 500 passes; 090, 100, 120, 180, 260, 350, 360 stay green.
3. Write 510_data_export → FAIL. 4. Write M2 → 510, 220, 370 pass.
5. Write 520, 530, 540 → FAIL. 6. Write M3 (needs Q1, Q2, Q7, Q8) → 520–540 pass; 420, 430, 435, 470, 480, 485 stay green.
7. Full `npx supabase db reset && npx supabase test db`. The slice stays "Built — waiting on security tests" until this passes.
8. **Main session, with owner approval:** apply M1–M3, `db:drift --strict`, regenerate types.
9. GC-030 UI. 10. Profile page. 11. Account page and email change. 12. Privacy explainer and export card. 13. Delete account sheet and the signed-out landing. 14. E25, the E13/E14 variants, E26 (if Q3), with unit tests. 15. copy-pending, progress (close 40 and 48, part of 97), story rewrites, e2e at 390/768/1440.

### Risks
- **R1. What must survive deletion (Critical).** These stay: the anonymised profile row, `exchange_members` (state `left` in live exchanges, untouched in cancelled/complete), `private.assignments` (superseded, never deleted or rewritten), `gift_marks`, `activity_events` naming the person as subject, `join_requests` history, `exchanges.organiser_id` on past exchanges. None may cascade and no NO ACTION FK may block. Only `user_settings` and unsent outbox rows go. Tests: deleting a giver after the draw leaves the organiser's repair (E16, Fix the pairs) working and every other pair unchanged.
- **R2. Pair secrecy.** Deletion reads no pair. E16/E13/E14 name no pair. The export has no assignment, recipient or marks — including marks on the person's own items as owner (plan invariant 4). The deletion preview says only "repairs needed", never who.
- **R3. Organiser visibility.** No addresses in the preview or in candidates (names only, slice 15 C1). The export carries no other person's address and (default) no co-member names.
- **R4. Auth.** (a) A live access token keeps working until it expires (up to 1 hour) after the auth user is removed — Q12. (b) Email change could reveal whether an address has an account (same family as launch blocker 29). (c) Every RPC takes `auth.uid()`; handover targets are checked by `hand_over_organiser`'s own `not_eligible` rule.
- **R5. Time zones.** Export timestamps ISO UTC with a stated zone, or the person's zone (Q11). E25 shows no dates.
- **R6. Atomicity.** A part-way failure must roll back the hand-overs and cancels too — holds for one transaction, but Q1 option (b) puts the auth removal outside the database.
- **R7. Regressions.** Replacing `delete_wishlist` (Undo, 090); the `claim_due_emails` replacement (copy from 20261202080454 and diff — slice 14 R5); the template constraint list (copy in full); `process.ts` now accepting rows with no exchange (no existing template may start passing with a null exchange); `requireProfile` changes every authed page; item 138 — e2e must point at the local stack, never production (deleting accounts in e2e is destructive).
- **R8. Data protection.** Soft-deleted lists and items stay in the database indefinitely. The story chose this, but the owner should know personal content is retained (Q13).
- **R9. Existing data.** Production may already hold deleted, empty lists still attached, because the old `delete_wishlist` never detached; those members count as "has a list" (Q9).

### Acceptance criteria (draft, AC-1 to AC-40)
Full list in the planner's report; copy references wait for the boards. Headline ones:
- GC-030: AC-1 kept items stay attached with the kept subline; AC-2 an empty list detaches and Undo does not re-attach; AC-3 the confirmation names every exchange; AC-4 giver view, marks and readiness unchanged, no email, no Activity; AC-7 `get_wishlist_exchanges` is owner-only, names only.
- GC-024/025: AC-10 blank name refused with the typed input kept; AC-11 the masked email is computed on the server and the full address is not in the page; AC-13 the address changes only after the code is verified; AC-15 after the change, Participants and queued emails use the new address.
- GC-027: AC-17 a 4th request in 24 hours is refused by the database with a distinct hint; AC-19 the export holds no assignment, recipient, giver, mark, other person's address or co-member name (key scan in pgTAP and a unit test); AC-20 `get_data_export` is service_role only.
- GC-028: AC-21 Delete stays disabled until every organised exchange has a choice; AC-22 after the draw their assignments are superseded and E16 goes to the organiser exactly as for a leave; AC-23 every other pair unchanged and nobody learns who the deleted person gave to; AC-24 cancelled and complete exchanges untouched, history shows "Former member"; AC-27 an ineligible hand-over target fails the whole deletion with nothing changed; AC-31 the login is removed and the address can sign up fresh with no link to the old profile; AC-33 Participants, pickers, Activity and the exchange page show "Former member" with no address.
- General: AC-38 an anonymised profile is treated as signed out; AC-40 no phone UI exists anywhere.

### Testing requirements
- **pgTAP first:** 500 (AC-1,2,4,5,7,8); 510 (AC-17–20 incl. the 3-in-24h limit and the key scan); 520 (AC-21–31, 34 across participant before the draw, giver after, receiver after, organiser taking part with candidates, organiser just organising, organiser with nobody else, organiser of several, past-gift-day, complete, cancelled, pending requester, plus rollback on an ineligible target); 530 (no pair or email column in any new shape; E13/E14/E25/E26 payloads carry no pair; `private.assignments` still refused); 540 (reads after anonymisation by organiser, member, outsider). 220, 030 and 370 must stay green.
- **Vitest:** masked-email helper; export JSON parse and render (no forbidden keys); `process.ts` with account templates and exchange-less rows, and that exchange templates still refuse a null exchange; the E13/E14 variant render; the delete-sheet state reducer.
- **Playwright (local stack only — item 138), 390/768/1440:** Profile; Account; the email-change form and errors (the real code step goes to the hand check unless a local inbucket helper exists); Privacy export card states; GC-030 confirmation variants; delete-account sheet states; deletion of a throwaway account end to end; axe on every new screen.
- **Tester by hand:** delete as each role in the 520 list, then check from a second device as the new organiser, another member and the organiser; E25's attachment opens and is valid JSON; the E13/E14 variants as Resend renders them; a real email change through the hosted template; every board at 3 widths including open sheets; a non-Lagos zone.

### Assumptions
- A1. "Active exchange" for hand-over = not cancelled and not complete, including `event_passed` (Q7 confirms).
- A2. The deleting person's own `activity_events` stay; only the profile name changes.
- A3. `profiles` keeps its id, so FKs from members, assignments, events and outbox rows stay valid.
- A4. Next free pgTAP numbers are 500+ (verified: highest is 490).
- A5. Reusing the public RPCs inside a definer function is safe because `auth.uid()` is the caller's own id. **The reviewer should confirm.**

### Boards to transcribe (exact copy, all states, -m and -d)
Canvas 2: B1 `Acc-Profile-*` (all) · B2 `Acc-Account-default`, `-emailchanged` (skip `-phoneadded`) · B3 `Acc-Email-*` (all) · B4 `Acc-Verify-email`, `-emailbusy`, `-emailerror` (skip `-phone`) · B5 `Acc-Privacy-*` (all) · B6 `Acc-Delete-ready`, `-needsorg`, `-none`, `-busy`, `-error`, `-offline` · B7 `Acc-NA-*` (all) · B8 `Acc-Notif-default` (recheck the Always-sent line covers E25/E26).
Canvas 1: B9 `Email-E13`, `Email-E14` (the `organiser_left_unwrap` variant wording) · B10 `Email-E25`, `Email-E26` · B11 `Email-E03`, `Email-E04` and their inventory rows (believed to be the change-email code and the "email changed" notice, sent by Supabase Auth, not the outbox) · B12 the S24 attached-list delete boards and the "Deleted '…'. Undo" toast · B13 any Landing or toast board for "after account deleted" · B14 `Exchange-Detail-*` showing the kept-list subline (comparison only).

**States with no board as far as the planner can tell (confirm):** the export rate-limit refusal; a deletion refused because a chosen organiser became ineligible; a delete sheet listing several organised exchanges at once; how "Former member" looks in avatars and initials; the post-deletion landing message; the GC-030 empty-attached variant; and a phone-free Account board.

### Owner questions (each with a recommended default)
- **Q1 (BLOCKING). How is the login removed?** `profiles.id` references `auth.users` with no cascade, so deleting the auth user is refused while the anonymised profile exists — yet the story and plan say the profile stays and the auth user goes. (a) a new migration replaces the FK with a `before delete on auth.users` trigger allowing the delete only when the profile is anonymised, and the definer RPC deletes the auth row in the same transaction; (b) keep the FK and leave the auth row scrubbed and banned. **Recommended (a)** — atomic, keeps the slice 1 invariant as a trigger. Alters approved schema, so it needs approval.
- **Q2. When do hand-overs happen?** **Recommended:** the sheet's choices are selections only and run on Delete, in one transaction.
- **Q3. Is E26 in scope?** **Recommended: yes** — the person has no other confirmation once signed out. The address is held only on the outbox row until sent, then cleared.
- **Q4. Profile photo: slice 16 or 17?** GC-024's note says 16; plan row 17 says photos and buckets are 17. **Recommended: 17.**
- **Q5. Hosted Auth settings.** **Recommended:** turn "Secure email change" OFF so the code goes to the new address only, set local `double_confirm_changes = false` to match, and add a "Change email address" template with `{{ .Token }}` and no link, built from E03 and recorded in docs/email-templates.md. Do you also want E04 (a notice to the old address) on? Recommended yes, if the board exists.
- **Q6. Route for email verify.** **Recommended:** `/profile/account/verify`, so Back and refresh behave like sign-in's Verify.
- **Q7. Which organised exchanges need a new organiser?** **Recommended:** every one not cancelled and not complete, including gift-day-passed.
- **Q8. Pending join requests by the deleting person.** **Recommended:** `declined`, silently (same as slice 15 OC-1).
- **Q9. Existing deleted, empty, still-attached lists (R9).** **Recommended:** M1 detaches them once in live exchanges — a data change on production, so approve it.
- **Q10. Export contents.** **Recommended:** the person's live and kept lists and ideas items; exclude co-member names, pair data and marks; one `unwrap-data-YYYY-MM-DD.json` attachment.
- **Q11. Export timestamps.** **Recommended:** ISO 8601 UTC plus the person's time zone stated once at the top.
- **Q12. A live token after deletion (R4a).** **Recommended:** accept a residual window of up to 1 hour; cookies are cleared, `requireProfile` treats an anonymised profile as signed out, and sessions and refresh tokens go with the auth row.
- **Q13. Data retention (R8).** **Recommended:** keep soft delete as the story says; log a later purge job (skipping attached lists) as an open item.
- **Q14. E16 for a deleted member** will read "Former member left {exchange}". **Recommended:** accept.
- **Q15. Rate-limit copy.** None exists (item 73). **Recommended:** take it from the Acc-Privacy board, or a pending line such as "You've asked for your data 3 times today. Try again tomorrow."
- **Q16. Phone boards.** **Recommended:** confirm `Acc-Phone-*`, `Acc-Verify-phone` and `Acc-Account-phoneadded` are dropped for v1 and logged as unbuilt.

---

## Owner answers — 2026-12-05 (decided by Tobechukwu Olih)

**Q1: option (a)** — replace the `profiles.id → auth.users` foreign key with a database-level trigger that permits the delete only when the profile is anonymised, and have the definer RPC remove the auth row in the same transaction. Approved as a schema change.

**Q2–Q16: all defaults accepted.** Hand-overs run on Delete in one transaction (Q2); E26 is in scope (Q3); the profile photo waits for slice 17 (Q4); the owner turns off hosted "Secure email change", adds the change-email template, and enables E04 (Q5); the code is entered at `/profile/account/verify` (Q6); every exchange that is not cancelled and not complete needs a new organiser, gift-day-passed included (Q7); the deleting person's pending join requests are declined silently (Q8); M1 detaches existing deleted-but-empty attached lists once, on production (Q9); the export carries the person's own profile, settings, lists, items and exchanges and excludes pair data, marks, co-member names and other addresses, as one JSON attachment (Q10); timestamps are ISO UTC with the person's zone stated once (Q11); the up-to-an-hour token window is accepted (Q12); soft delete is kept and a later purge job is logged (Q13); "Former member left {exchange}" is accepted (Q14); the rate-limit line comes from the Privacy board or goes to copy-pending (Q15); phone is dropped for v1 and its four boards are logged as unbuilt (Q16).

### Owner's implementation requirements for the deletion (verbatim, 2026-12-05)
1. Inspect all foreign keys and tables referencing `auth.users` or the user's profile.
2. Identify all personal information and user-owned records that need to be anonymised, deleted, or preserved.
3. Ensure existing wishlist sharing, gifting exchanges and participant records remain consistent.
4. Implement the anonymisation and auth deletion atomically.
5. Make the trigger enforce the anonymisation requirement at database level, not through application logic alone.
6. Ensure the trigger cannot be bypassed by normal authenticated clients.
7. Preserve referential integrity across all related tables.
8. Consider what happens when a deleted user attempts to register again with the same email address.

## Main session — referential and personal-data survey — 2026-12-05
Run against the live schema, answering the owner's requirements 1, 2, 7 and 8 before planning round 2.

**Foreign keys to `auth.users`** — what a `delete from auth.users` actually does:
- `profiles.id` → **NO ACTION, blocks**. This is the Q1 problem, and the only blocker.
- `user_settings.user_id` → CASCADE (the timezone, the four notification flags and the default visibility go with the row).
- Every `auth.*` internal table → CASCADE: `sessions`, `identities`, `one_time_tokens`, `mfa_factors`, `mfa_recovery_code_sets`, `webauthn_credentials`, `webauthn_challenges`, `oauth_authorizations`, `oauth_consents`. **This validates Q12**: sessions and refresh tokens die with the auth row, so the only residue is an unexpired access token.
- `auth.scim_users.user_id` → SET NULL (unused here).

**Foreign keys to `public.profiles`** — none of these fire, because the plan keeps the profile row:
- NO ACTION, and these are exactly the rows that must survive: `activity_events.user_id`, `activity_events.subject_user_id`, `exchange_members.user_id`, `exchanges.organiser_id`, `join_requests.user_id`, `wishlists.owner_id`.
- CASCADE, and so would be destroyed if the profile were ever deleted instead of anonymised: `email_invites.sent_by`, `private.email_outbox.recipient_user_id`, `private.email_outbox.sender_id`.
- **Requirement 7 is therefore satisfied by the design itself**: keeping the profile row is what preserves referential integrity. Nothing is orphaned. A pgTAP case should pin this, so a future change to "delete the profile too" fails loudly.

**Re-registration (requirement 8).** `on_auth_user_created AFTER INSERT ON auth.users` runs `private.handle_new_user()`, which creates the profile. Once the auth row is gone the address is free; a new sign-up creates a **new** `auth.users` id and therefore a **new** profile row, with no collision and no link to the old anonymised one. This is the behaviour AC-31 wants. Round 2 must confirm `handle_new_user` keys off the new id and not the email.

**Personal data inventory (requirement 2).**
- `profiles.display_name`, `profiles.avatar_path` → anonymised.
- `user_settings` (timezone, notify flags, default visibility) → cascades away.
- `wishlists.name`, `wishlist_items.name/note/photo_path` → soft-deleted and **retained** (Q13).
- `exchanges.name`, `exchanges.note` → the person's own words on exchanges they organised; survive with the handed-over exchange, as intended.
- **Two findings that need a decision in round 2:**
  - **`private.email_outbox.recipient_email` keeps the deleted person's address** on historical rows, because the cascade is from `profiles` (which stays), not from `auth.users`. Unless those rows are scrubbed, we keep their email address after "deleting" them. The plan already cancels *unsent* rows; it must also clear the stored address on sent ones, or justify keeping it.
  - **`email_invites.invited_address` holds addresses the person typed for other people.** Third-party personal data that survives their deletion. Decide whether it is scrubbed, kept as the organiser's record, or already covered by invite expiry.

---

## Board copy — read 2026-12-05 (exact)
Canvas 1 = "Unwrap" (VAgJERFNKxRU1Y96njz8Ue), canvas 2 = "Unwrap • Part 2" (9pHtZC2Z3ctDbsbghVkCKG). Mobile boards read; desktop assumed to share copy.

### Masked email format
`am•••••@gmail.com` — first two characters, five bullets, then the domain. Used on Profile, Account, Privacy and the change-email screens.

### Profile (`Acc-Profile-default-m`)
- h1 "Profile". Avatar 80, then **"Add a photo"** (secondary, plus icon) and **"Until then, people see your initials."**
- Name field: label **"Display name"**, helper **"This is how you show up in every exchange."**, counter `9/40`.
- Section **"Sign-in details"**: rows "Email" → masked, and **"Phone" → "Not added"**. Footnote: **"Organisers of your exchanges can see your email. Change them in Account."**
- Section **"Settings"**, three rows in order: **Account** / "Sign-in email, phone and deleting your account"; **Notifications** / "Which emails you get"; **Privacy** / "Who sees your lists, and your data".
- **"Log out"** (text button).

### Account (`Acc-Account-default-m`, `-emailchanged-m`)
- h1 "Account". Row **"Signs in with" → "Email code"**.
- Section **"Email"**: the masked address with a **"Change"** link.
- Section **"Phone"**: **"No phone yet. Add one to log in with SMS codes too."** plus **"Add a phone number"** (secondary, plus icon).
- Privacy alert: **"Used for sign-in codes. Organisers of your exchanges can see your email, never your phone."**
- Section **"Delete account"**: **"This deletes your profile, wishlists and photo. You choose who takes over anything you organise first."** plus **"Delete my account…"** (destructive text).
- After a change, toast: **"Email changed to am•••••@outlook.com."**

### Change email (`Acc-Email-default-m`, `-inuse-m`)
- h1 **"Change your email"**, body **"You sign in with {masked} now. We'll send a code to the new address, and your email changes once you enter it."** (confirms Q5: the code goes to the NEW address only.)
- Field label **"New email"**, placeholder `name@example.com`.
- Already in use error: **"That email is already used by another Unwrap account."**
- Buttons **"Send code"** (primary, full width) and **"Cancel"** (text, full width).

### Verify the new email (`Acc-Verify-email-m`)
- h1 **"Enter the code"**, body **"We sent a 6-digit code to {the full new address}. It works for 10 minutes."** (the new address is shown in full, not masked.)
- Field **"6-digit code"**. Wrong code: **"That code doesn't match. Check the latest one we sent, or send a new code."**
- **"Send a new code"** link; buttons **"Confirm"** and **"Back"**.

### Privacy (`Acc-Privacy-default-m`, `-requested-m`, `-limit-m`)
- h1 "Privacy", body "Changes save as you make them."
- Radio **"Default for new wishlists"**: "Private" / "Only you, until you share it." and "Anyone with the link" / "People you send the link to can see it."
- Section **"Your data"**: **"We'll email a file with your profile, wishlists and exchanges to {masked}. You can ask up to 3 times a day."** Button **"Email me my data"** (secondary).
- Requested toast: **"We'll email your data to {masked}."**
- Limit reached: the button is **disabled** and an error alert reads **"You've asked 3 times today. You can ask again tomorrow."** → **this answers Q15; no pending copy needed.**
- Section **"Who sees what"**, three rows:
  - **You** — "Everything on your lists, always."
  - **Your giver** — "Your list for that exchange, and only after names are drawn. Ideas you add inside an exchange are only ever for them."
  - **Organisers** — "Who has joined, their email address and who has a wishlist, but never who got whom."
  - Footnote: **"If you delete a list that's attached to an exchange, your giver can still see it there."**

### Delete account (`Acc-Delete-ready-m`, `-needsorg-m`, `-none-m`)
All three are sheets over the Account page.
- **Shared title** "Delete your account?"
- **ready** (`kind="destructive"`): body **"Your profile, wishlists, photo and login are deleted. In exchanges you're in, you'll show as Former member so everyone keeps their person."**
  - meta: **"Kemi now organises Family Christmas 2026."**
  - note: **"Office Secret Santa: names are drawn, so Ifeoma will fix the pairs. Nobody sees any names. Book club gift swap, which you organise, is cancelled because nobody else is in it yet."**
  - buttons **"Delete account"** and **"Cancel"**; lands on Landing.
- **needsorg** (`kind="view"`, NOT destructive): same body, then
  - meta: **"First, choose a new organiser for Family Christmas 2026."**
  - note: **"You organise it and 7 other people are taking part. Once someone takes over, come back here to delete your account."**
  - buttons **"Choose a new organiser"** → the hand-over picker, and **"Cancel"**.
- **none**: body **"Your profile, wishlists, photo and login are deleted. You're not in any exchanges, so nobody else is affected."** Buttons "Delete account" / "Cancel".

## Conflicts found in the boards (need owner decisions)

**BC1 — the delete flow on the board is sequential, which contradicts the accepted Q2 default.**
Q2's default (accepted 2026-12-05) was: the sheet holds a picker per organised exchange, and everything runs in one transaction on Delete. The board does something else: when an organised exchange needs a new organiser, the sheet is **not** destructive, the only action is **"Choose a new organiser"**, it sends the person to the normal hand-over picker, and the note says **"Once someone takes over, come back here to delete your account."** Delete only becomes available once nothing is outstanding — at which point the ready sheet simply *reports* what will happen ("Kemi now organises…").
- Board flow: hand over first, separately, then return and delete. Simpler to build, reuses the shipped hand-over screen untouched, and each hand-over is independently recoverable. But it is several trips for someone organising three exchanges, and the hand-overs are already committed if they then abandon the deletion.
- Q2 flow: one sheet, one transaction, all-or-nothing.
- **Recommendation: follow the board.** It is the approved design, it reuses what we shipped, and "all or nothing" matters less here because a hand-over is a legitimate standalone act. It also removes risk R6 (partial deletion) almost entirely. Needs the owner's word, since it reverses an answer given today.

**BC2 — phone appears in four places, not one.** Dropping phone (Q16) is not just omitting a section:
1. Account's whole **"Phone"** section and its "Add a phone number" button.
2. Profile's **"Phone → Not added"** row under Sign-in details.
3. Profile's Account row sub: "Sign-in email, **phone** and deleting your account".
4. The privacy alert on Account and both change-email screens: "…can see your email, **never your phone**."
- Copy-pending row 126 already has the approved replacement for 4: "Used for sign-in codes. Organisers of your exchanges can see your email." Items 1–3 need new wording with no board — proposed: drop the Phone section and row entirely, and change the Account row sub to **"Sign-in email and deleting your account"**. All three go to copy-pending.

**BC3 — "already in use" tells an anonymous-ish caller whether an address has an account.** The board's error is explicit: "That email is already used by another Unwrap account." This is the same disclosure family as launch blocker item 29. The caller is signed in and the rate limits apply, so it is far weaker than at sign-up, but it is a deliberate choice worth recording rather than inheriting silently.
- **Recommendation: keep the board's wording** (the alternative, a vague error, makes a legitimate mistake unfixable) and note it against item 29.

**BC4 — the photo button is on the Profile board, but Q4 defers photos to slice 17.** The board shows "Add a photo" and "Until then, people see your initials." If photos are slice 17, slice 16's Profile needs to show the avatar with no upload control. "Until then, people see your initials." still reads correctly on its own. Proposed: keep the initials line, omit the button, log in copy-pending.

**Still to transcribe:** `Email-E25`, `Email-E26`, `Email-E03`, `Email-E04` (canvas 1), the S24 wishlist-delete boards and their Undo toast, `Acc-NA-*`, `Acc-Notif-default` (recheck the Always-sent line), the remaining Acc-Email/Verify/Privacy/Delete states (busy, error, offline), and any post-deletion Landing board.

## Owner decision on BC1 — 2026-12-05 (decided by Tobechukwu Olih)
**Use the one-transaction flow, not the board's sequential one.** The delete sheet holds a picker per organised exchange; nothing is committed until Delete, and then hand-overs, cancels, leaves, anonymisation and the auth removal all run in a single transaction. A failure anywhere rolls the whole thing back.

This is a deliberate deviation from the approved board `Acc-Delete-needsorg`, recorded here and in copy-pending.

**Consequences the builder must handle:**
- The board's needsorg copy is unusable and must NOT be shipped: the meta "First, choose a new organiser for {exchange}.", the note "You organise it and {n} other people are taking part. Once someone takes over, come back here to delete your account.", and the button "Choose a new organiser" all describe the rejected flow.
- The sheet now needs copy that has no board: a per-exchange row with a picker, a heading for that group, and the disabled state of Delete until every organised exchange has a choice. All of it goes to `docs/copy-pending.md` for approval, built in the boards' voice.
- The board's **ready** state copy still holds and should be reused as the post-choice summary, because it already reports consequences in exactly the right register: "Kemi now organises Family Christmas 2026." / "Office Secret Santa: names are drawn, so Ifeoma will fix the pairs. Nobody sees any names. Book club gift swap, which you organise, is cancelled because nobody else is in it yet." The difference is that these lines now describe what Delete is **about to do**, not what has already happened, so the tense needs checking with the owner.
- Risk R6 (a partial deletion) returns and must be covered by a pgTAP case: an ineligible hand-over target part-way through rolls back every earlier hand-over, cancel and leave (draft AC-27 already says this).
- `hand_over_organiser` and `cancel_exchange` are still called rather than copied, so their own eligibility rules still run inside the transaction.

---

## Planner — round 2 — 2026-12-05
- Task: slice-16 final plan. AC-1 to AC-58. Owner answers Q1–Q16, requirements OR-1 to OR-8, the BC1 one-transaction decision.
- Status: **READY FOR BUILD for the database layer (steps 0–8)** once D1 and D2 are answered (they affect only the scrub section of M4). Each UI and email step names the board it needs; where that board is not yet transcribed, the step is blocked.
- Verified by reading, not assumed: `profiles.id` has no ON DELETE (20261104103840:24); `handle_new_user` keys on `new.id`, never the email, which settles OR-8; authenticated holds `grant update (display_name)` only, so `anonymised_at` cannot be written by a client; `enqueue_email` already accepts a row with no user and no exchange; `claim_due_emails` already passes exchange-less rows, resolves `to_email` as `coalesce(auth.users.email, recipient_email)` and resolves E13/E14's `other_name` from `sender_id` **at send time** (which is why the variant flag is needed — by then the sender reads "Former member"); `assert_exchange_writable` refuses only cancelled and complete, so gift-day-passed stays writable and Q7 holds; `member_has_list` counts a deleted attached list as "has a list"; `hit_rate_limit(key, max, window)` already exists. **`claim_due_emails` therefore needs no replacement this slice.**

### Three decisions still open
- **D1 — the outbox keeps the deleted person's address.** *Recommended: scrub it.* Rows matching their address (E06 invites sent before they had an account) are re-keyed to `recipient_user_id` with `recipient_email = null`, unsent ones cancelled first; rows already keyed on the user hold no address, since it is read live from `auth.users`, which is gone; E26 holds the address only until it sends, then `mark_email_result` clears it. Result: after deletion no address of theirs exists anywhere, pinned by pgTAP.
- **D2 — addresses in invite records.** *Recommended, in three parts:* (a) delete `email_invites` rows whose `invited_address` is the person's own; (b) delete rows they sent in exchanges that are cancelled or complete, or that this deletion just cancelled, since no living person can read them again; (c) **keep** invites in exchanges that were handed over, because they are the exchange's record and the new organiser legitimately reads addresses on Participants. This is a hard delete of non-wishlist rows, so it needs an explicit yes.
- **D3 — the name limit contradicts itself.** The Profile board's counter reads `9/40`, but the owner decision of 2026-11-04, the database check and `lib/auth/display-name.ts` all say 50. Two sources disagree, so per CLAUDE.md this is a question, not a guess. *Recommended: keep 50 and show `n/50`.*

### Migrations (four, in order)
- **M1 `kept_lists`** — `delete_wishlist` replaced with the same signature: it also clears `attached_wishlist_id` for active members where the list has no live items and the exchange is not cancelled or complete. `restore_wishlist` unchanged, so Undo restores the list without re-attaching. New `get_wishlist_exchanges(uuid)` (owner only, names only, live exchanges). Plus the one-off Q9 data fix for existing deleted-but-attached empty lists.
- **M2 `account_emails`** — template list extended with E25 and E26 (full list copied from 20261202080454). `request_data_export()` using the existing `hit_rate_limit`, raising P0429 hint `export_limit` on the 4th call in a day. `get_data_export_allowance()` so the page can render the limit state on load. `get_data_export(p_outbox uuid)` **service_role only**, returning the Q10 keys and nothing else, only for a claimed, unsent E25 row. `mark_email_result` extended so a sent or abandoned E26 drops the stored address.
- **M3 `account_delete_guard`** — drops the `profiles.id` foreign key (the builder reads the real name and stops if it is not exactly one); adds `profiles_anonymised_shape` so an anonymised profile cannot be renamed or given an avatar; adds `private.account_is_scrubbed(uuid)` and `private.guard_auth_user_delete()` plus a `before delete on auth.users` trigger that raises `23503 not_anonymised` unless the account is fully scrubbed.
- **M4 `delete_account`** — `get_account_deletion_preview()` (one row per live exchange: name, whether I organise it, whether it is drawn, whether candidates exist, the current organiser's name; no ids, addresses, pairs or counts) and `delete_my_account(p_handovers jsonb)`, which in one transaction validates the choices against a **fresh** candidate check, hands over or cancels each organised exchange, marks that transaction's E13/E14 rows with `organiser_left_unwrap`, leaves every remaining live exchange, declines pending requests, cancels unsent mail, soft-deletes the wishlists, scrubs per D1/D2, anonymises the profile, queues E26, and deletes the auth row.

### How the trigger satisfies OR-5 and OR-6
Only `supabase_auth_admin` (GoTrue, the Admin API and the dashboard) and `postgres` can delete from `auth.users` at all; `anon` and `authenticated` have no privilege, so a client's attempt is refused outright rather than silently ignored. The trigger fires on **every** path including the dashboard and raw SQL, so nobody — service role included — can remove a login whose account is not scrubbed. It cannot be bypassed: a client cannot write `anonymised_at` (not in the column grant), cannot fake the condition (the check also requires no live lists, memberships or organised exchanges), cannot drop or disable the trigger (needs ownership of `auth.users`), cannot set `session_replication_role` (needs superuser), and cannot execute the guard directly. Inserts stay closed too: authenticated has no INSERT on profiles, so dropping the foreign key cannot produce a profile with no login. The builder verifies the privilege matrix in step 0 and stops if it differs. Note this does not reduce the owner's powers — the foreign key already blocked every such deletion.

### New risk found this round
**R4a — a stale access token outlives deletion.** Q12 accepted a window of up to an hour. Within it, a token could still reach writers keyed only on `auth.uid()` — creating a wishlist under the anonymised id, for instance. The new check constraint blocks renaming the profile and `requireProfile` blocks the app, but the API itself is open. **Logged as an open item: a database-wide guard refusing writes from an anonymised caller.** Not a blocker for this slice.

### Copy-pending this slice adds (P1–P16)
The in-sheet hand-over copy that replaces the rejected board flow (P1 heading "Choose who organises next"; P2 the per-exchange picker; P3 "You organise it and {n} other people are taking part."; P4 under a disabled Delete "Choose a new organiser for each exchange to delete your account."); the tense changes to the ready summary (P5 "{name} will organise {exchange}."; P6 unchanged; P7 "will be cancelled"); P8 an error line if the board's `-error` state does not cover a choice going stale; the four phone removals (P9–P12, of which P12 is already approved as row 126); P13 the Profile footnote "Change it in Account." now that "them" has no referent; P14 the deferred photo button; P15 a record that `Acc-Delete-needsorg` is deliberately not shipped; P16 the counter at the D3 limit.

### Steps, tests and files
Database first, each step red then green: 500 kept lists → M1; 505 auth delete guard → M3; 510 data export → M2; 520/525/530/540 → M4; then the full suite. 525 is the rollback test the one-transaction decision requires: a valid hand-over, then a cancel, then an ineligible target, and everything must be exactly as before. 530 pins that no preview, candidate list or email payload carries a pair or an address and that other pairs still work. 540 pins that the profile row and every referencing row survive, which is OR-1 and OR-7. Then the UI steps, each gated on its board, then the emails, then docs and e2e (local stack only, item 138).

Acceptance criteria AC-1 to AC-58 cover: GC-030 (AC-1 to 6), Profile (7–12), Account and email change (13–21), Privacy and the export (22–28), Delete account (29–49), the owner's eight requirements (50–56), and general (57–58). Minimum file list: four migrations, seven new pgTAP files, three new routes under `/profile/account`, six new components, `lib/format/mask-email.ts`; changes to the profile and privacy pages, `features/account/{actions,queries}.ts`, the wishlist delete sheet and action, `lib/auth/session.ts`, the four email files, tests 220 and 030 plus any that pin the dropped FK, the four docs, the types (regenerated, never hand-edited) and `supabase/config.toml`.

## Owner answers, round 2 — 2026-12-05 (decided by Tobechukwu Olih)
**D1, D2 and D3: all defaults accepted.**
- **D1** — scrub the outbox. After deletion no row anywhere holds the person's address; pinned by pgTAP.
- **D2** — approved as the three parts: (a) delete `email_invites` rows carrying the person's own address; (b) delete rows they sent in exchanges that are cancelled, complete, or cancelled by this deletion; (c) **keep** invites in handed-over exchanges, as the exchange's record the new organiser legitimately reads. This is an approved hard delete of non-wishlist rows.
- **D3** — the name limit stays **50**; the counter reads `n/50`. The Profile board's `9/40` is a board error, logged as a deviation in copy-pending.

The database layer (steps 0–8) is now unblocked.

---

## Builder — round 1 progress notes — 2026-12-05
- Step 0 audit (done): privilege matrix on auth.users matches locally and hosted (read-only): postgres and supabase_auth_admin can delete; authenticated, anon and service_role cannot. Exactly one FK from public to auth.users on profiles: `profiles_id_fkey` (NO ACTION), plus `user_settings_user_id_fkey` (CASCADE), identical on hosted. Nothing FKs to `email_invites`. `claim_due_emails` (20261202080454) already passes exchange-less rows (left join exchanges). Pins: test 060 case 22 expects `23503` on a `delete from auth.users` with a live profile (the new guard also raises 23503, so it stays true; only its description needs rewording); 250 case 13 and the e2e fixture delete the profile first and then the login, so the guard must allow an auth user with no profile; 030 pins only anon-open functions (none of ours is anon-open, so no edit); 220 pins the template list; 370 unchanged.
- Step 1-2 (done): 500_kept_lists red (all 5 get_wishlist_exchanges cases, detach, privilege), M1 `20261205023332_kept_lists.sql` -> 21/21 green.
- Step 3 (done): 505_auth_delete_guard red (FK blocks, no guard), M3 `20261205023413_account_delete_guard.sql` -> 31/31 green. Pin edit: 060 case 22 description reworded only (assertion `23503` unchanged).
- Step 4-5 (done): 510_data_export red (E25/E26 refused, functions missing), M2 `20261205023408_account_emails.sql` -> 44/44 green; 220, 370, 040, 030, 080, 010 re-run green with M1-M3 applied (220 pins its template list with `like`, so no edit was needed). Deviation: the E26 address drop is a BEFORE UPDATE trigger on the outbox, not an edit to `mark_email_result`, because `claim_due_emails`' give-up path and `cancel_pending_emails` cancel rows without going through `mark_email_result`.
- Step 6a: 520 (76 asserts), 525 (21) written and confirmed red (functions missing); 530/540 next, then M4 `20261205023418_delete_account.sql`.
- Step 6b (done): 530/540 written red, M4 `20261205023418_delete_account.sql` applied via psql -> 520 76/76, 525 21/21, 530 26/26, 540 22/22 green. M4 also replaces get_participants (inner -> left join on auth.users) and the preview includes exchange_id (see Decisions).

## Builder — round 1 — 2026-12-05
- Task: slice-16 — database layer, planner round 2 steps 0 to 8 (M1-M4 and their pgTAP files). No UI, emails or docs.
- Requirements: GC-028, GC-027 (E25), GC-030; OR-1 to OR-8; Q1, Q2, Q7, Q8, Q9, Q10, Q11, BC1, D1, D2.
- Files/components: migrations `20261205023332_kept_lists`, `20261205023408_account_emails`, `20261205023413_account_delete_guard`, `20261205023418_delete_account`; pgTAP 500, 505, 510, 520, 525, 530, 540; pin edits in 060, 120, 220, 270, 360, 390.
- Work completed: step 0 audit passed (no stop condition hit); every file written red first, then green. Final: `npx supabase db reset` then `npx supabase test db` through the CLI: 61 files, 1619 tests, PASS.
- Outstanding issues: `lib/supabase/database.types.ts` is now stale (six new functions); main session regenerates after applying. Hosted apply is the main session's.
- Next action: main session applies M1-M4 to the hosted dev project with the owner, `db:drift --strict`, regenerates types; then UI rounds. Details in the builder's report.

## Builder — round 2 — 2026-12-06
- Task: slice-16 — fix reviewer round 1 findings R1-1 and R1-2 (database layer; unapplied migrations edited in place)
- Requirements: GC-028; OR-6; reviewer round 1
- Files/components: supabase/migrations/20261205023418_delete_account.sql, 20261205023413_account_delete_guard.sql, supabase/tests/security/520_delete_account.sql, 505_auth_delete_guard.sql
- Work completed:
  - R1-1: preview `drawn` now requires a live assignment where the caller is giver or receiver (`m` is the caller's membership). 520 gains Rae (joins X3 after the draw, no assignment: `drawn = false`) and Hari (has one: `true`); plan 76 -> 78.
  - R1-2: NOT possible inside the suite. The runner connects as `postgres`, which is not a superuser and cannot `SET ROLE supabase_auth_admin` ("role memberships are reserved"; GRANT also refused). I added no skipped or faked test (505 stays at 31, with a comment pointing here). Proved by hand instead, as `supabase_admin` (superuser) with `set local role supabase_auth_admin` in a rolled-back transaction on the local stack: deleting an unscrubbed login raised 23503 "account is not anonymised"; deleting a scrubbed login succeeded. REPEAT THIS BY HAND AFTER THE HOSTED APPLY (it needs a role that can SET ROLE to supabase_auth_admin, e.g. the dashboard SQL editor is not enough as it is postgres); the e2e teardown deleting logins as the Admin API is the live check.
  - Renamed `private.account_is_scrubbed` to `private.account_can_lose_login` (migration M3, guard, test 505), with a comment saying it does not check the address scrub.
  - Comment at the E13/E14 marking records the dependency on `email_outbox.created_at` defaulting to `now()`.
- Checks: `npx supabase db reset && npx supabase test db`: Files=61, Tests=1621, Result: PASS. database.types.ts not touched (no signature change).
- Outstanding issues: the supabase_auth_admin check is manual (above).
- Next action: tester/reviewer re-check; main session repeats the manual role check after the hosted apply.

## Board copy, second pass — 2026-12-06

### Delete a wishlist (canvas 1 `Wishlist-List-deleteattached-m`, `-delete-m`)
Sheet `kind="destructive"`, buttons **"Delete list"** and **"Keep list"**.
- Attached: title **`Delete "{list}"?`**, body **"Its {n} items stay in {exchange} and {exchange}, so your givers can still see them. They won't change after this."**
- Not attached: body **"It isn't in any exchange, so nothing else changes. Anyone with the link will see that it's gone."**
- **No board for the empty-attached variant** (the list that now detaches on delete). Copy needed → pending.

### E25 "Your data is ready" (canvas 1 `Email-E25`) — P1, "In stories"
- Subject **"Your Unwrap data is ready"**, preview **"Download it within {link_expiry}."**
- Heading **"Your data is ready"**, "Hi {first},", then **"Here's the copy of your data you asked for. It has your profile, account email, wishlists and items, and the exchanges you're in. It never includes who anyone drew."**
- Then **"The download link works for 7 days."**, CTA **"Download my data"** → `action_url`, the usual fallback-link line, then **"Didn't ask for this? Reply to this email and we'll look into it."**
- Sign-off "Thanks,". Footer "You're getting this because you asked for a copy of your Unwrap data."
- Variables: `first_name, link_expiry, action_url`. Mandatory, no unsubscribe.
- Board note, verbatim: **"Assumption: an expiring download link, not an attachment."**

### E26 "Account deleted" (canvas 1 `Email-E26`) — P2, "Recommendation"
- Subject **"Your Unwrap account has been deleted"**, preview **"Thanks for being part of it."**
- Heading **"Your account is deleted"**, "Hi {first},", then **"As you asked, we've deleted your Unwrap account. Your profile, photo and wishlists are gone, and you can't log in any more."**
- Conditional on `handed_over`: **"The exchanges you organised now have new organisers."**
- Then **"Other people's exchanges carry on, and they'll see you as \"Former member\". If you'd like to use Unwrap again, you're welcome back any time."**
- Sign-off "All the best,". Footer "You're getting this because you deleted your Unwrap account." No CTA.
- Variables: `first_name, handed_over`. Mandatory. Board note: sent to the address captured before anonymisation — which is what `delete_my_account` already does.

## Conflicts from the second pass

**BC5 (blocking the export round) — E25 is a download link on the board, but an attachment by decision.**
Q10 (accepted 2026-12-05) says one `unwrap-data-YYYY-MM-DD.json` **attachment**, and the shipped database layer matches it: `get_data_export` returns jsonb for the sender to attach via Resend. The board instead shows a **"Download my data"** button, an `action_url`, a `link_expiry` and the line "The download link works for 7 days." The board itself labels this **"Assumption: an expiring download link, not an attachment."**
- A link is materially more work and a new security surface: somewhere to store the file, a signed or tokenised URL, an expiry, and a route serving one person's personal data to an unauthenticated request. It would need its own threat model and its own security tests.
- The attachment needs none of that, is already built in the database, and has no retention or expiry problem.
- **Recommendation: keep the attachment (Q10), and log the board's link flow as a deliberate deviation.** The board flags it as an assumption rather than a decision, which is exactly the case where the decision should win. If the owner prefers the link, it is a separate piece of work with its own plan, and the E25 copy ("The download link works for 7 days.", the CTA and the fallback line) then has to change anyway.

**BC6 — the export should include the account email after all.**
Reviewer R1-7 noted the export omits the person's own address and left it as the owner's call. The board settles it: E25 says the file **"has your profile, account email, wishlists and items"**. So the address belongs in the export. This contradicts the shipped `get_data_export`, which omits it (`20261205023408:90-96`). Small fix, but it needs a follow-up migration now that M2 is applied.

## Owner decisions, third pass — 2026-12-06 (decided by Tobechukwu Olih)
- **BC5: keep the attachment.** The export is one `unwrap-data-YYYY-MM-DD.json` file attached to E25, as Q10 decided and as the shipped `get_data_export` already supports. The board's download-link flow is a deliberate deviation, logged in copy-pending. Consequences for E25's copy, which must NOT ship as drawn:
  - Drop **"The download link works for 7 days."**
  - Drop the CTA **"Download my data"**, its `action_url` and the "Button not working? Paste this link…" fallback line.
  - Drop `link_expiry` from the variables, and from the preview text **"Download it within {link_expiry}."** — a replacement preview line is needed (pending).
  - Keep: the subject, the heading, the greeting, the body "Here's the copy of your data you asked for. It has your profile, account email, wishlists and items, and the exchanges you're in. It never includes who anyone drew.", the "Didn't ask for this?" line, the sign-off and the footer.
  - A line naming the attachment is needed, since the email no longer explains how to get the file (pending).
- **BC6: include the account email in the export**, as E25's own body promises. Needs a follow-up migration, because M2 is applied.

## Builder — round 3 (progress notes) — 2026-12-06
- BC6 done: migration `20261206090000_data_export_account_email.sql` replaces `get_data_export` (same signature and grants, `profile.email` added, body otherwise identical to M2 section 3, diffed). 510 extended (plan 46 to 49: key scan allows exactly `email`, exactly one `@` in the file and it is the caller's own, Dayo's export holds Dayo's). Seen red against the old function (3 failures: no `profile.email`, 0 keys, 0 addresses), then 49/49 green after applying locally through psql. Applied to the LOCAL stack only.
- Steps 9-13 (app layer) written: GC-030 confirmation variants (`DELETE_ATTACHED_COPY`, `getWishlistExchanges`, the detail page now reads the exchanges), `maskEmail`, `requireProfile` anonymised-is-signed-out (and `redirectIfSignedIn` does not bounce an anonymised token to Home), Profile (name form with Save, masked email, Account/Notifications/Privacy rows), Account (`Signs in with`, masked email with Change, privacy alert, Delete sheet with in-sheet pickers), Change email (`/profile/account/email`), Verify (`/profile/account/verify`, cookie `uw_email_change`), Privacy (data export card with limit state on load, Who sees what).
- Step 14 done: E25 (attachment, BC5), E26, and the E13/E14 `organiser_left_unwrap` variants in render/process/index; `buildExportAttachment` refuses a file with a forbidden key. Unit tests 146 pass (emails, mask-email, auth) with `--pool=vmThreads`.
- Step 15 (docs) done: copy-pending P1-P28, progress.md (slice row, items 40 and 48 closed, 97 updated, items 154-165, a Decisions row), the GC-024/025/027/028/030 rewrites dated 2026-12-06, docs/email-templates.md section 3. e2e and the final checks follow.

## Builder — round 3 — 2026-12-06
- Task: slice-16 — app layer (planner round 2 steps 9 to 15) plus the BC6 follow-up migration
- Requirements: GC-024, GC-025, GC-027, GC-028, GC-030; owner decisions BC1 to BC6, D3, Q1 to Q16; AC-1 to AC-58 (app part)
- Files/components: migration `20261206090000_data_export_account_email`; pgTAP 510 (extended); `features/account/*` (copy, delete-plan, types, ProfileNameForm, ChangeEmailForm, VerifyEmailChangeForm, EmailChangedToast, DataExportCard, WhoSeesWhat, DeleteAccountSheet, actions, queries); `app/(app)/profile/{page,account/page,account/email/page,account/verify/page,privacy/page}.tsx`; wishlist delete (`DeleteWishlistSheet`, `WishlistDetail`, copy, queries, detail page); `lib/format/mask-email.ts`; `lib/auth/{session,auth-errors,email-change-state,email-change-cookie}.ts`; `features/auth/email-code.ts`; `send-emails/{process,index}.ts` and `_shared/emails/{types,render}.ts`; `supabase/config.toml` and `supabase/templates/email_change.html`; unit tests (account, mask-email, emails, auth); e2e `account-signed-in.spec.ts`, `auth-signed-in.spec.ts` (one stale heading assertion), `global-setup.ts`; docs.
- Work completed: everything listed in the task. Checks (this round): `npx supabase db reset` then `npx supabase test db` Files=61, Tests=1624, PASS; `npx tsc --noEmit` clean; `npm run lint` clean; `npm run tokens:check` passed; `npm run secrets:check` passed; `npx vitest run --pool=vmThreads` 25 files, 614 tests pass (the default pool still fails with a Vitest worker error in this shell); `npm run build` passes on the retry (the first run stops on the Next.js upgrade notice); Playwright on the LOCAL stack (`.env.local` points at 127.0.0.1:54321, the dev server on port 3000) at 390/768/1440: `account-signed-in` 27 passed after the last edit (24 in the full run plus the 3 new AC-38 runs; one transient axe failure at 768 did not come back in 12 repeats), `auth-signed-in`, `notifications-signed-in`, `wishlists-signed-in`, `share-signed-in` 51 passed, 3 skipped (pre-existing real-email tests), 3 failed on a stale Profile heading assertion that is fixed and re-run green.
- Outstanding issues: see the report (E26 greeting and handed-over line, migration 20261206090000 not applied to production, `send-emails` redeploy, hosted Auth settings, no board comparison or signed-in click-through by a person, the supabase_auth_admin guard CI gap).
- Next action: tester round, then reviewer; main session applies 20261206090000 to production with the owner, runs `db:drift --strict`, and redeploys `send-emails`.
