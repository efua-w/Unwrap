import { formatNaira } from "./naira";

// Free-dragging budget range in kobo (owner decision 2026-12-14, reversing the fixed-presets decision
// of 2026-11-03). A budget is one of three shapes:
//   - no budget at all: the caller represents this as `null`, never as a BudgetRange value. When set,
//     there is no mention of budget anywhere in the exchange for participants, not even the words
//     "no budget" (owner decision) — callers must drop the clause entirely, never render a placeholder.
//   - open-ended: { minKobo, maxKobo: null }, the slider's max handle dragged to the top of its track
//     ("₦X and above").
//   - a bounded range: { minKobo, maxKobo }, maxKobo >= minKobo >= 0.
// A max can never exist without a min (enforced by the database too).
export type BudgetRange = { minKobo: number; maxKobo: number | null };

// The slider's track bounds (owner decision 2026-12-14: floor is ₦1,000, not ₦0). Dragging the max
// handle to BUDGET_SLIDER_MAX_KOBO means open-ended, not a hard ₦50,000 ceiling.
export const BUDGET_SLIDER_MIN_KOBO = 100_000;
export const BUDGET_SLIDER_MAX_KOBO = 5_000_000;

export function isValidBudgetRange(range: BudgetRange | null): boolean {
  if (range === null) return true;
  if (range.minKobo < 0) return false;
  return range.maxKobo === null || range.maxKobo >= range.minKobo;
}

// "₦5,000 to ₦10,000", or "Above ₦50,000" when open-ended. Null when there is no budget — the caller
// must drop the clause entirely, never render this as a placeholder string.
export function budgetLabel(range: BudgetRange | null): string | null {
  if (range === null) return null;
  return range.maxKobo === null
    ? `Above ${formatNaira(range.minKobo)}`
    : `${formatNaira(range.minKobo)} to ${formatNaira(range.maxKobo)}`;
}

// The range as it follows "Within the" / "Over the" in the item sheet: "₦15,000 to ₦25,000", or
// "₦50,000 and above" when open-ended (budgetLabel's "Above ₦50,000" does not read after "the").
// Null when there is no budget.
export function budgetRangePhrase(range: BudgetRange | null): string | null {
  if (range === null) return null;
  return range.maxKobo === null
    ? `${formatNaira(range.minKobo)} and above`
    : `${formatNaira(range.minKobo)} to ${formatNaira(range.maxKobo)}`;
}

export type BudgetFit = "within" | "over" | "under";

// GC-015: where an item's price sits against the exchange's range. WHY inclusive at both ends:
// "₦15,000 to ₦25,000" includes both figures, so a ₦25,000 item is Within. An open-ended range has no
// ceiling, so nothing is Over it. No price, or no budget set, means no flag (null).
export function budgetFit(range: BudgetRange | null, priceKobo: number | null): BudgetFit | null {
  if (range === null || priceKobo === null) return null;
  if (priceKobo < range.minKobo) return "under";
  if (range.maxKobo !== null && priceKobo > range.maxKobo) return "over";
  return "within";
}

// The exchange_ideas hard cap (owner decision 2026-12-14, option B): an item's price may not exceed
// the exchange's budget maximum. WHY never on a personal wishlist: it isn't tied to any one exchange
// and may be attached to several with different budgets — call this only for exchange_ideas items.
// An open-ended or absent budget has nothing to cap against.
export function isOverBudgetCap(range: BudgetRange | null, priceKobo: number): boolean {
  if (range === null || range.maxKobo === null) return false;
  return priceKobo > range.maxKobo;
}

/** Count items whose price exceeds the budget max. 0 when budget is null, open-ended, or no items over. */
export function countOverBudget(budget: BudgetRange | null, prices: (number | null)[]): number {
  if (!budget || budget.maxKobo === null) return 0;
  return prices.filter((p) => budgetFit(budget, p) === "over").length;
}

// The compact dash format the over-budget error uses: "₦10,000–20,000" (board Org-List-itemoverbudget-d),
// one ₦ and an en-dash, unlike budgetLabel/budgetRangePhrase's "₦10,000 to ₦20,000". Only ever called
// where isOverBudgetCap is true, so maxKobo is always set — callers must not pass an open-ended range.
export function budgetCapRange(range: { minKobo: number; maxKobo: number }): string {
  return `${formatNaira(range.minKobo)}–${formatNaira(range.maxKobo).replace("₦", "")}`;
}
