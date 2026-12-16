# budget-hint-picker-detail

Over-budget hint in the wishlist picker and exchange detail "Your part" row.

## Planner — round 1 — 2026-12-16

- Task: budget-hint-picker-detail — Surface over-budget count to the wishlist owner in the picker and exchange detail
- Requirements: GC-010 (picker), GC-011 (You're in), exchange detail "Your part" section. Owner decisions 2026-12-16: never block attach; show quiet count in picker hint and in the detail sub text; no changes to add/edit item; no changes to giver-side badges (already built).
- Designs: `Joining-Attach-pickerbudget-m` (picker sheet row: "2 items over budget" appended to hint), `Exchange-Detail-beforebudget-m` (Your part row sub: "From 'My Christmas wishlist'. 6 items, 2 over budget. You can change it until the draw.")
- Files/components:
  - `features/wishlists/types.ts` — `OwnerWishlistSummary`: add optional `overBudgetCount?: number`
  - `features/exchange-list/types.ts` — `MyExchangeList`: add `overBudgetCount: number`
  - `features/exchange-list/queries.ts` — add `getMyPersonalListsWithBudget`; extend `getMyExchangeList` to compute over-budget count from item prices
  - `features/exchange-list/actions.ts` — `listPickerWishlists` accepts `exchangeId: unknown`
  - `features/exchange-list/components/WishlistPickerSheet.tsx` — accept `exchangeId: string`; append `· N item(s) over budget` to hint when >0
  - `features/exchange-list/copy.ts` — update `yourListSubline` (and `drawnListSubline`) to include over-budget count in the wishlist case
  - `features/exchange-list/joined.ts` — `listStatus` accepts `budget: BudgetRange | null`; include count in `below` text for wishlist source
  - `features/exchange-list/components/JoinedContent.tsx` — pass `exchange.budget` to `listStatus`
  - `features/exchange-list/components/ListContent.tsx` — pass `budget` through to `currentRow` / `yourListSubline` callers as needed; also pass `exchangeId` to `WishlistPickerSheet`
  - `features/exchange-list/components/YourListPage.tsx` — pass `exchangeId` down to `WishlistPickerSheet`
- Work completed: planning only
- Outstanding issues: None
- Next action: Builder implements

## Key design spec (from boards)

**Picker hint (Joining-Attach-pickerbudget):**
- Normal: `6 items · updated Sat 31 Oct`
- With over-budget items: `6 items · updated Sat 31 Oct · 2 items over budget`
- Singular: `· 1 item over budget`
- No icon, no warning style — plain hint text in the existing RadioOption hint slot

**Exchange detail "Your part" sub text (Exchange-Detail-beforebudget):**
- Normal (yourListSubline wishlist case): `From 'My Christmas wishlist'. 6 items. You can change it until the draw.`
- With over-budget: `From 'My Christmas wishlist'. 6 items, 2 over budget. You can change it until the draw.`
- Same pattern for drawnListSubline wishlist case (after the draw, using "Only your giver can see them." instead)
- Also the `listStatus` `below` line in JoinedContent (You're in page):
  - Normal: `6 items. You can change it until the draw.`
  - With over-budget: `6 items, 2 over budget. You can change it until the draw.`

## Implementation approach

**Data — no database changes needed:**
- `getMyPersonalListsWithBudget(budget: BudgetRange | null)`: when budget is null returns existing results with `overBudgetCount: 0`. When budget has a `maxKobo`, queries `wishlist_items(price_kobo)` for each list and counts items where `price_kobo > budget.maxKobo`. Use `budgetFit()` from `lib/money/budget.ts` — it already handles open-ended budgets (returns null = not over).
  - Better: query all items for all personal lists in one query grouped by wishlist_id, then map per list. Avoids N+1.
- `getMyExchangeList` (via `get_my_exchange_list` RPC): only returns source/name/item_count. After calling it, if `source === "wishlist"` and `wishlistId` is set, do one extra query for `wishlist_items(price_kobo)` on that list id and compute `overBudgetCount`. The budget is in `ExchangeListContext.budget` — the caller passes it.
  - Cleanest: change `getMyExchangeList` to accept `budget: BudgetRange | null` and do the extra fetch internally when budget is set and source is wishlist.

**`listPickerWishlists(exchangeId: unknown)`:** validate uuid, call `getExchangeBudget(exchangeId)` and `getMyPersonalListsWithBudget(budget)` in parallel.

**Callers of `WishlistPickerSheet`:** check `YourListPage.tsx` — it already receives `exchange.id`. Pass it as `exchangeId` prop to the sheet.

**Copy:**
- `yourListSubline` wishlist case: replace `${count}.` with `${count}${overBudgetCount > 0 ? `, ${overBudgetCount} over budget` : ''}.`
- Same pattern in `drawnListSubline` and `listStatus` `below`.
- Picker hint: append `· ${n} item${n === 1 ? '' : 's'} over budget` to the existing hint string.

## Builder instructions

1. Read each file listed above in full before touching it.
2. No new database migrations or schema changes.
3. No changes to `RecipientFlow.tsx`, `ItemSheet.tsx`, or add/edit item flows.
4. Keep changes minimal — only the files listed.
5. `budgetFit(range, priceKobo)` returns `"over" | "fits" | null` — an item is over budget when the result is `"over"`.
6. Run `npm run typecheck` and `npm run lint` after all changes.

## Builder — round 1 — 2026-12-16

- Task: budget-hint-picker-detail — Surface over-budget item count in wishlist picker and exchange detail "Your part"
- Requirements: GC-010, GC-011, exchange detail "Your part"
- Files/components: features/wishlists/types.ts, features/exchange-list/types.ts, features/exchange-list/parse.ts, features/exchange-list/queries.ts, features/exchange-list/actions.ts, features/exchange-list/components/WishlistPickerSheet.tsx, features/exchange-list/copy.ts, features/exchange-list/joined.ts, features/exchange-list/components/JoinedContent.tsx, features/exchange-list/components/ListContent.tsx, features/exchange-list/components/YourListPage.tsx, features/exchanges/types.ts, features/exchanges/queries.ts, tests/unit/exchange-list.test.ts
- Work completed: All changes implemented. Plan deviation: OwnListSummary (features/exchanges/types.ts) and readOwnList (features/exchanges/queries.ts) also updated so the exchange detail "Your part" row carries overBudgetCount via yourListSubline/drawnListSubline.
- Outstanding issues: None
- Next action: Tester verifies
- Checks run: typecheck PASS, lint PASS, tokens:check PASS, npm test PASS (717/717)

## Tester — round 1 — 2026-12-16

- Task: budget-hint-picker-detail — Surface over-budget count in wishlist picker and exchange detail "Your part"
- Requirements: GC-010, GC-011, all 11 ACs
- Work completed: All ACs inspected; all automated checks executed.
- Outstanding issues: None
- Next action: Reviewer

Verdict: PASS — all 11 ACs confirmed. typecheck/lint/tokens/test all pass (717/717). E2E and live UI not run.

## Reviewer — round 1 — 2026-12-16

- Task: budget-hint-picker-detail
- Work completed: Full diff review. Security verified. Budget edge cases verified. N+1 avoidance verified.
- Outstanding issues: R1-1 (medium), R1-2–R1-5 (low) — none blocks approval
- Next action: Main session reports to user; decide whether to fix R1-1 before commit

Verdict: APPROVED

Findings:
- R1-1 (medium): Counting rule duplicated three times (`countOverBudget` in exchange-list/queries.ts, inline copy in exchanges/queries.ts, batched version in getMyPersonalListsWithBudget). None uses shared `budgetFit`. Risk: drift if the rule changes.
- R1-2 (low): Failed wishlist_items reads silently return 0 — no error check and no WHY comment.
- R1-3 (low): Two sequential round trips in getMyExchangeList and readOwnList (single extra query, not N+1 — acceptable).
- R1-4 (low): overBudgetCount optional on types but always set — cosmetic; could be required.
- R1-5 (low): No unit tests for the new copy in yourListSubline, drawnListSubline, listStatus or picker hint.

Signed-in visual check at 390/768 still needed before slice is complete.

## Design update — 2026-12-16

The design spec for Exchange-Detail-beforebudget was updated. The over-budget count is no longer embedded in the `sub` text. It is now a separate `underTag` prop on `UwListItem`, rendered as a chip below the row:

- `sub` stays clean: `From "My Christmas wishlist". 6 items. You can change it until the draw.`
- New prop: `underTag="2 items over budget"` → renders a `<Chip variant="urgent">` below the row's `<li>`, outside the clickable target

This requires:
1. `ListRow` gains `underTag?: string` prop — renders `<Chip variant="urgent">{underTag}</Chip>` below the `<li>` body, NOT inside the link/button target
2. `yourListSubline` / `drawnListSubline` in `copy.ts` — revert to NOT including `, N over budget` in the text
3. `listStatus` `below` text in `joined.ts` — revert to clean text; You're in page row also gets `underTag`
4. Callers that render the "Your list" row pass `underTag` to `ListRow` when `overBudgetCount > 0`
5. Copy tests updated accordingly
6. Picker hint (RadioOption hint text with `· N items over budget`) is unchanged

## Builder round 3 — 2026-12-16 — planned

## Builder — round 3 — 2026-12-16

- Files changed: components/ui/ListRow.tsx, features/exchange-list/copy.ts, features/exchange-list/joined.ts, features/exchange-list/components/JoinedContent.tsx, features/exchanges/components/YourPart.tsx, features/exchanges/components/ExchangeDrawn.tsx, features/exchanges/components/ExchangeComplete.tsx, tests/unit/exchange-list.test.ts
- Work completed: underTag chip on ListRow; reverted sub text; overBudgetTag helper in copy.ts; callers updated (YourPart, ExchangeDrawn, ExchangeComplete, JoinedContent); tests updated
- Checks: typecheck PASS, lint PASS, tokens:check PASS, npm test PASS 726/726
- Outstanding issues: None
- Next action: Tester

## Tester — round 3 — 2026-12-16

Verdict: PASS — all 10 ACs confirmed. typecheck/lint/tokens/test all pass (726/726). E2E not run.
