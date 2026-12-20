# GC-014-reveal-motion

Rebuild the S15 reveal flow to match the design: the Revealed layout and the reveal transition ("Unwrap" + "The draw").

## Sources
- Canvas "Unwrap", page "02. Exchanges", section "S15 Reveal · mobile and desktop": boards Exchange-Reveal-before-m/-d, -opening-m/-d, -revealed-m/-d, -empty-m/-d, -changed-m/-d, -error-m/-d, -offline-m/-d.
- Canvas note `xd-reveal-motion` → Motion artifact https://claude.ai/artifact/DE7opMAf6UBJnakJ1gmV4C (store: `modules/scene-open.js`, `modules/scene-land.js`, `modules/scenes.json`). The Motion code is the frame-by-frame spec. The Opening board's "Untying the ribbon…" text and busy button are static stand-ins only: the built motion has no visible text swap.

## Owner decisions — 2026-12-20 (Tobechukwu Olih)
- D1 The circle excludes the viewer (you can't draw yourself).
- D2 The circle shows at most 8 avatars, always including the matched person.
- D3 The motion covers the card only. The rest of the page (privacy-check heading, body, alerts, buttons) stays, with buttons disabled, until the zoom; then it cross-fades to the revealed details and buttons as the name rises.
- D4 Avatars use whatever initials each person has (the existing `initials()` helper: two letters when there is a last name, else one), in the circle and when landed.
- D5 Reduced motion: no movement, a short fade straight to Revealed.
- D6 A visually hidden `role="status"` announces the existing `DRAW_COPY.untying` during the motion; nothing visible swaps.
- D7 (main session) The draw part starts only once the server has answered, so the matched person is known before anyone appears. If the answer comes after the 1.25 s unwrap, the empty card holds until it does.

## Motion spec (from the Motion artifact; stage 1600×1200, card is ~4:3, so scale = cardWidth / 1600)
Easing: `eo` = ease-out, `eio` = ease-in-out, `seg(t, a, b)` = clamp((t−a)/(b−a), 0, 1), `lerp`.

**Part 1, Unwrap (1.25 s), t from tap:**
- Card text: opacity 1→0 and translateY 0→−10px, `eo(seg(t, 0, 0.1875))`.
- Horizontal ribbon: translateX(−h·110%), h = `eio(seg(t, 0, 0.625))`.
- Vertical ribbon: translateY(v·110%), v = `eio(seg(t, 0.25, 0.875))`.
- Both ribbons: opacity 1→0, `eo(seg(t, 0.875, 1.125))`.

**Part 2, The draw (4.65 s), t from its start:**
- Constants (stage px): centre (800, 600); ring diameter 140; ring radius 320 ± 40 jitter; angle = 360·i/N + jitter ±20°; jitter from `hash(i) = frac(sin(i·12.9898 + 78.233)·43758.5453)` (angle uses hash(i), radius uses hash(i+37)). HOLD_END 0.55, ROT_DUR 1.6, ZOOM_START = 2.15.
- Avatar layer opacity `eo(seg(t, 0, 0.4))`.
- spin = clamp((t − 0.55)/1.6, 0, 1), linear; angle += spin·2π.
- Matched avatar: from its ring position and 140 diameter to the measured slot of the real 80px Avatar in the Revealed layout, p = `eio(seg(t, 2.15, 2.775))`. Initials font-size = 0.29 × diameter.
- Others: diameter 140→112 and opacity 1→0, `eo(seg(t, 2.15, 2.525))`.
- "You're buying for": opacity 0→1, translateY 10→0, `eo(seg(t, 2.8375, 3.0875))`.
- Name: opacity 0→1, translateY 14→0, `eo(seg(t, 3.025, 3.3375))`.
- Avatar look in the circle: white fill, light border, bold initials, no shadow (same as `Avatar` default tone).

## Builder — round 0 (plan) — 2026-12-20
- Task: GC-014-reveal-motion — Revealed layout per boards + reveal motion
- Requirements: GC-014; boards above; decisions D1–D7
- Files/components: `features/draw/components/RevealFlow.tsx`, `features/draw/components/RevealContent.tsx`, new `features/draw/components/RevealMotion.tsx`, new `features/draw/motion.ts` (pure timing/layout maths), `tests/unit/` (new motion test), `tests/e2e/draw-reveal-signed-in.spec.ts`, `docs/user-stories.md` (GC-014 update line), `docs/progress.md`
- Work completed: plan approved by owner with D1–D4; prior ribbon-only attempt discarded (never committed).
- Outstanding issues: Name type size — board is 36px mobile / 48px desktop; nearest token `text-heading-1` is 30/48. Use the token; log the 6px mobile gap as an open item (no new typography without approval).
- Next action: builder implements.

## Builder — round 1 — 2026-12-20
- Task: GC-014-reveal-motion — Revealed layout on the dark card + reveal motion (D1-D7)
- Requirements: GC-014; boards Exchange-Reveal-before/-opening/-revealed/-empty (m, d); AC-12 (recipient never in server HTML)
- Files/components: new `features/draw/motion.ts`, `features/draw/components/RevealMotion.tsx`, `features/draw/components/RevealCardParts.tsx`, `tests/unit/reveal-motion.test.ts`; modified `features/draw/components/RevealFlow.tsx`, `RevealContent.tsx`, `features/draw/queries.ts` (new `getRevealCircle`), `app/globals.css` (`reveal-fade` keyframe and `.reveal-fade-in`), `tests/e2e/draw-reveal-signed-in.spec.ts`, `docs/user-stories.md`, `docs/progress.md` (row + open item 193)
- Work completed: Revealed layout moved onto the dark card (label `text-body-sm-semibold text-text-brand-inverse`, name `font-heading text-heading-1 text-text-inverse`, h1 keeps ref/tabIndex). Motion: part 1 and the server call start together; part 2 starts when t >= 1.25 s and the name is known; frames written through refs in one rAF loop; matched avatar flies to the measured slot, handover at 4.65 s; at 2.15 s of part 2 the area below and the footer cross-fade (0.4 s) from check to revealed (revealed layer is `inert`); hidden `role="status"` with `DRAW_COPY.untying`; both buttons disabled during the motion; error resets to the check screen (motion unmounted, error alert shown); signed-out goes to login; reduced motion (matchMedia at tap) skips the motion, shows a busy button while waiting, then a 0.2 s fade. Auto-load path shows the new layout with no motion. `getRevealCircle` reads `get_exchange_people` (corrected in round 2; round 1 used the organiser-only `get_participants`), keeps `taking_part && !is_me`, maps to `initials()` at once, returns `[]` on any failure.
- Checks (this task): `npm run typecheck` pass; `npm run lint` pass; `npm run tokens:check` pass; `npm run build` pass; `npm test` 727 passed, 18 failed, ALL 18 in `tests/unit/emails.test.ts` ("not to contain '<img'", from the logo change in #52, not touched by this task; assumed pre-existing, not re-run on a clean tree). New `reveal-motion.test.ts` passes. Signed-in e2e not run (needs a seeded DB).
- Deviations / decisions: (1) `eo`/`eio` are cubic (spec names them but gives no curve). (2) Ring scale is min(cardW/1600, cardH/1200), not width alone, so a short card does not clip the ring. (3) Card height: during the motion the card stacks the check text and the (invisible) revealed block in one grid cell, so the card grows once at the tap if the revealed block is taller than the check text. (4) The below-card layers share a grid cell during the motion, so the page height is the taller of the two until the motion ends and the plain Revealed screen takes over (can shift by the difference). (5) Name size 30 mobile vs 36 on the board: open item 193. (6) Reduced-motion e2e not added; the existing e2e now waits up to 15 s for the heading and asserts the Reveal button is disabled during the motion.
- Outstanding issues: signed-in visual click-through of the motion at 390/768/1440 vs the boards (timings, card height jump at the tap, circle clipping on desktop) is owed; the 18 emails.test.ts failures need their own fix.
- Next action: tester runs the signed-in e2e (`E2E_ALLOW_DRAW=1`) and checks the motion visually; owner decides item 193.

## Tester — round 1 — 2026-12-20
- Task: GC-014-reveal-motion — verify against D1–D7, the motion spec, AC-12
- Requirements: GC-014; D1–D7; AC-12
- Files/components: as builder round 1
- Work completed: typecheck, lint, tokens:check, build pass. Default `npm test` pool fails to load every file in the tester's shell (`reading 'config'`, environment); with `--pool=vmThreads` 727 pass / 18 fail, all 18 in `emails.test.ts`, pre-existing (no email file touched). `reveal-motion.test.ts` 17/17. Motion timings, jitter and ring maths match the spec with no mismatches. D1–D7, AC-12 and existing behaviour pass by code reading.
- Outstanding issues: T1-1 (Low) name reachable by screen readers while `opacity-0` during the motion. T1-2 (Low) flying-avatar initials 0.29×d vs `text-body-2xl-semibold` may jump at handover. Risks: card-height shifts (visual only); no timeout on `revealRecipient`. Not run: signed-in e2e, visual pass at 390/768/1440, reduced motion in a browser.
- Next action: PASS conditional on the visual click-through.

## Reviewer — round 1 — 2026-12-20
- Task: GC-014-reveal-motion — review
- Requirements: GC-014; D1–D7; AC-12; minimum exposure
- Files/components: as builder round 1
- Work completed: verdict CHANGES REQUIRED.
- Outstanding issues:
  - R1-1 (High, verified by main session in `20261205023418_delete_account.sql:63`): `get_participants` answers the organiser only, so the circle is empty for every other giver; it also pulls members' emails into server memory. Fix: use `get_exchange_people` (any active member; names, `is_me`, `taking_part`, no email).
  - R1-2 (Medium): the cross-tab hide guard clears `recipient` but not `pending`, so the name plays on during the motion.
  - R1-3 (Medium): card height can change at the tap, when the name arrives, and at the handover.
  - R1-4 (Low, = T1-1), R1-5 (Low) `fadeIn` not reset on a full-motion tap, R1-6 (Low) per-frame width/height/fontSize writes, R1-7 (Low, = T1-2) avatar classes duplicated, R1-8 (Low) no re-measure on resize (track only), R1-9 (Low) focus on body during the motion (accept), R1-10 keep `docs/marketing-email-template.md` out of the commit.
- Next action: builder round 2 fixes R1-1–R1-7; tester retests; reviewer round 2.

## Builder — round 2 — 2026-12-20
- Task: GC-014-reveal-motion — fix reviewer/tester round 1 findings R1-1 to R1-7 (R1-8, R1-9 untouched)
- Requirements: GC-014; D1–D7; AC-12; AC-34 (minimum exposure)
- Files/components: `features/draw/queries.ts`, `features/draw/components/RevealFlow.tsx`, `RevealMotion.tsx`, `RevealCardParts.tsx`, `features/draw/motion.ts`, `components/ui/Avatar.tsx` (exports `SIZE_CLASS`, `TONE_CLASS`), `tests/unit/reveal-motion.test.ts`, `tests/e2e/draw-reveal-signed-in.spec.ts`, `docs/progress.md`
- Work completed:
  - R1-1: `getRevealCircle` now calls `get_exchange_people` (any active member; no email); still `taking_part && !is_me` → `initials()`; WHY comment rewritten. New e2e test: non-organiser giver (Ife) reveals, and the aria-hidden avatar layer holds more than one avatar (the exact count is the others taking part, 3 there, matched person among them; the "+1" in the finding double counts the matched person, who is already in `others`).
  - R1-2: the cross-tab guard is `device === "hidden" && (recipient !== null || pending !== null)` and resets recipient, pending, opening, animate, crossfade, so `RevealMotion` unmounts and its rAF is cancelled. The tap path is unaffected: `clearHidden` (which notifies the store) runs before `setPending`, so `device` is "shown" when `pending` is set.
  - R1-3: the card is one grid cell with the check text and the person block stacked in all three states. Before the tap: `PersonSizer` (name-less invisible, aria-hidden copy of the person block). During the motion: the real person block, name line reserved with a non-breaking space until the answer arrives. Plain Revealed: the check text invisible and aria-hidden under the person. A long name that wraps to two lines can still grow the card when the name arrives (before the part 2 measurement, since part 2 starts after the answer), and also pre-tap the card is now as tall as the person block, which may be taller than the "before" board's card (accepted trade for one stable height).
  - R1-4 / T1-1: the person block is `aria-hidden="true"` whenever `motion` is passed, and the faded check text div has `aria-hidden="true"`; the real h1 takes focus at the handover.
  - R1-5: `setFadeIn(reduce)` on the tap.
  - R1-6 / R1-7 / T1-2: circle avatars use the real Avatar classes (`AVATAR_BASE`, `TONE_CLASS.default`, `SIZE_CLASS.profile`, exported from `Avatar.tsx`) at the landed size, animated with `transform: translate(...) scale(...)` only. `drawFrame` no longer returns `fontSize` (removed with `INITIALS_RATIO`); the unit test line for it is removed. Timings unchanged.
- Checks: `npm run typecheck` pass; `npm run lint` pass; `npm run tokens:check` pass; `npm run build` pass; `npx vitest run --pool=vmThreads tests/unit/reveal-motion.test.ts` 17/17 (default pool fails to load in this shell, environment). Signed-in e2e not run (needs a seeded database and `E2E_ALLOW_DRAW=1`).
- Outstanding issues: storage-blocked device (predates this slice; logged as progress.md item 194): `isHidden` is true when storage is blocked, so the guard drops the motion right after the tap and the giver is returned to the check screen. R1-8 (resize), R1-9 (focus during the motion) untouched. Visual click-through still owed.
- Next action: tester retests; then reviewer round 2.

## Tester — round 2 — 2026-12-20
- Task: GC-014-reveal-motion — retest R1-1 to R1-7
- Requirements: GC-014; D1–D7; AC-12; AC-34
- Files/components: as builder round 2
- Work completed: all fixes verified by reading; typecheck, lint, tokens:check, build pass; `vitest --pool=vmThreads` 727 pass / 18 fail (pre-existing emails.test.ts only). Timings unchanged.
- Outstanding issues: card about 40px taller than board on mobile (300 vs 260), about 3px on desktop. Signed-in e2e and visual pass not run.
- Next action: PASS (conditional on the signed-in check).

## Reviewer — round 2 — 2026-12-20
- Task: GC-014-reveal-motion — review round 2 fixes
- Requirements: GC-014; D1–D7; AC-12; AC-34
- Files/components: as builder round 2
- Work completed: APPROVED. No Critical/High/Medium. Lows: R2-1 card padding `pt-80 md:pt-120` to match the 260/320 boards with existing tokens; R2-2 write the no-break space so tooling can't normalise it; R2-3 e2e comment cites D6, should be D3; R2-4 (optional) data-testid for the avatar layer.
- Outstanding issues: signed-in e2e and visual click-through at 390/768/1440 owed.
- Next action: main session applies R2-1 to R2-3.

## Main session — round 3 — 2026-12-20
- Task: GC-014-reveal-motion — apply R2-1 to R2-3
- Requirements: as above
- Files/components: `features/draw/components/RevealCardParts.tsx`, `tests/e2e/draw-reveal-signed-in.spec.ts`
- Work completed: `REVEAL_CARD` now `pt-80 md:pt-120` with a WHY comment (260 mobile / ~320 desktop for a one-line name); `NAME_PLACEHOLDER = String.fromCharCode(0xa0)` (a `\u00a0` escape was rewritten back to the raw character on save in this environment); e2e comment cites D3. R2-4 not done. Checks: typecheck, lint, tokens:check, build pass; reveal-motion unit tests 17/17.
- Outstanding issues: signed-in e2e (`E2E_ALLOW_DRAW=1`, seeded DB) and visual click-through at 390/768/1440, including reduced motion. Items 193 (name 30 vs 36px mobile) and 194 (storage-blocked devices) for the owner. 18 pre-existing emails.test.ts failures (from #52) need their own fix.
- Next action: owner runs the signed-in check; then commit.

## Change request — D8 — 2026-12-20
- Task: GC-014-reveal-motion — owner asked mid-slice (Tobechukwu Olih, with a screenshot): centre the card content on reveal and make the motion match. Logged as its own change, for its own commit.
- Requirements: GC-014; overrides the left alignment on boards Exchange-Reveal-revealed-m/-d and -empty-m (horizontal only; content stays at the bottom of the card, as in the screenshot).
- Files/components: `features/draw/components/RevealCardParts.tsx` (`RevealedPerson`: items-center, text-center), `docs/user-stories.md` (D8 line).
- Work completed: motion code unchanged; `RevealMotion` measures the landing slot against the card centre, so the matched avatar now lands on the centred avatar and the label and name rise in centred.
- Outstanding issues: visual check of the landing at 390/768/1440.
- Next action: checks, then tester/reviewer confirm.
