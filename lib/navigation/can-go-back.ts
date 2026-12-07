// Can the in-app Back link safely go back through history, instead of following its parent href?
//
// WHY this exists at all (owner, 2026-12-06 and 2026-12-07): the label says "Go back", so it must return to wherever the
// person actually came from. Two earlier attempts failed — slice 0a's `history-depth.ts` tracked depth itself and was
// removed after three failed reviews, and slice 16 gated on `window.history.state.idx`, which is a Pages Router field the
// App Router never writes, so the branch was simply dead (open item 166).
//
// WHY the Navigation API and not our own bookkeeping: both earlier attempts failed because *we* tried to model the history
// stack, and `router.replace`, a server `redirect()` and `router.refresh()` all mutate it under us. The browser already
// models it correctly. `navigation.currentEntry.index` is the real position, unchanged by a replace, and
// `navigation.entries()` lets us read the entry we would land on and check it is ours before going there. No sessionStorage,
// no counters, nothing to drift.
//
// WHY it is safe where the API is missing (Firefox and older Safari at the time of writing): we return false and the Back
// link follows its href to the parent page, which is exactly the behaviour of the owner's 2026-11-03 decision. Nobody is
// ever thrown out of the app, and nobody gets a dead press.

/** The slice of the Navigation API we use. Declared as a parameter so the rule is pure and testable. */
export type BackCheckNavigation = {
  currentEntry?: { index?: number } | null;
  entries?: () => ReadonlyArray<{ url?: string | null }>;
};

/**
 * True only when the previous history entry exists and is a page of this app.
 *
 * @param navigation `window.navigation`, or undefined where the browser has no Navigation API.
 * @param origin `window.location.origin` — the entry before us must share it, or Back would leave the app.
 */
export function canGoBack(navigation: BackCheckNavigation | undefined, origin: string): boolean {
  const index = navigation?.currentEntry?.index;
  // WHY `index <= 0` is a stop: 0 means this is the first entry in the tab, so there is nothing of ours behind it.
  // A negative index means the entry is not in the list at all, which the spec allows for a disposed entry.
  if (typeof index !== "number" || index <= 0) return false;

  const entries = navigation?.entries?.();
  const previous = entries?.[index - 1]?.url;
  if (!previous) return false;

  // WHY the origin check: the entry behind us may be the site the person arrived from. Going back there would leave the
  // app, which is the thing the 2026-11-03 decision existed to prevent.
  try {
    return new URL(previous).origin === origin;
  } catch {
    return false;
  }
}
