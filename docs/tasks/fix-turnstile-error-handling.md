# fix-turnstile-error-handling

## Builder — round 1 — 2026-12-16
- Task: fix-turnstile-error-handling — improve Turnstile failure UX on auth forms (item 29, options 2/3/4)
- Requirements: progress item 29 (CAPTCHA on all code-send calls); CLAUDE.md copy and security rules
- Files/components: components/auth/Turnstile.tsx, features/auth/LoginForm.tsx, features/auth/SignupForm.tsx, features/auth/VerifyForm.tsx, docs/copy-pending.md
- Work completed:
  - Option 2: `getToken()` returns tagged union `{ ok: true; token }` | `{ ok: false; reason: "captcha-error" | "timeout" }`. Cloudflare error codes `console.warn`'d in dev.
  - Option 3: forms show "We couldn't complete a quick security check. Try again." on captcha failure, not the generic server error. Copy logged in copy-pending.md as Awaiting Approval.
  - Option 4: Turnstile caches the initial auto-solve token; first `getToken()` call consumes it without a Cloudflare round-trip.
- Outstanding issues: None
- Next action: Tester

## Tester — round 1 — 2026-12-16
- Task: fix-turnstile-error-handling
- Requirements: same
- Files/components: same
- Work completed: typecheck clean, 717/717 Vitest tests pass, tokens:check clean, all 6 ACs verified by code read and e2e stub inspection.
- Outstanding issues: None
- Next action: Reviewer — verdict PASS

## Reviewer — round 1 — 2026-12-16
- Task: fix-turnstile-error-handling
- Requirements: same
- Files/components: same
- Work completed: Read all 5 changed files and diff. Ran eslint, typecheck, tokens:check. Verified all send paths require `captcha.ok === true` before the auth call. No `any` types. No unrelated changes. No design-token values.
- Outstanding issues: R1-1 (medium, fixed post-review), R1-2 (medium, follow-up), R1-3 (copy decision for owner), R1-4–R1-7 (low)
- Next action: **APPROVED**

## Post-review fixes — 2026-12-16
- R1-1 fixed: `getToken()` now checks `api.isExpired()` before returning the cached token; stale tokens (e.g. after a mobile app-switch) fall through to the reset path instead of being handed to Supabase.
- R1-5 (partial): updated `TurnstileResult` comment to remove "option 2" reference and correctly describe callers' current behaviour.

## Findings log

### R1-1 (Medium) — FIXED
Stale cached token: after the initial auto-solve, if the page was backgrounded for >300 s (mobile app-switch), `onExpire` could fire after the user tapped Send. The expired token would still be in `cachedToken`, get returned, then be rejected by Supabase, showing "Something went wrong on our side." — the exact symptom this fix targets.

Fix: guard with `api.isExpired()` before returning the cache.

### R1-2 (Medium) — Follow-up
No test covers the failure paths: `onError`, timeout, the new "captcha-failed" notice, or the cache-then-reset sequence on Sign up's second/third `getToken()`. Add a stub mode that calls `error-callback` and e2e assertions per form.

### R1-3 (Medium) — Owner decision
Copy "We couldn't complete a quick security check. Try again." is followed by a [Try again] button in the form, so "Try again." appears twice. Owner should consider dropping the second sentence from the copy. Flagged in docs/copy-pending.md.

### R1-4–R1-7 (Low) — Optional / Follow-up
See reviewer report for details. R1-6 (build log) addressed by this file.
