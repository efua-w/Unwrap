// Pure state for the shrinking tray (GC-006 In scope: the card shrinks to its button while scrolling).
// WHY a reducer and not a boolean: a collapse needs the distance scrolled since the direction last changed, so the
// anchor and last position travel with the flag. No DOM here, so the thresholds are unit tested.

/** Pixels scrolled in one direction before the tray changes (and how close to the bottom counts as "at the bottom"). */
export const COLLAPSE_THRESHOLD = 24;

export type CollapseState = { collapsed: boolean; anchor: number; last: number; dir: -1 | 0 | 1; atBottom: boolean };

export const initialCollapse: CollapseState = { collapsed: false, anchor: 0, last: 0, dir: 0, atBottom: false };

/**
 * The next state after a scroll to `y`, where `maxY` is the furthest the page scrolls.
 * Collapse after 24px down since the last direction change (and below the top). Expand after 24px up, at the top,
 * or within 24px of the bottom.
 * WHY `atBottom`: expanding grows the page, which moves the bottom away from the viewer. Without a memory of having just
 * arrived there, a small scroll down would collapse the tray again, the page would shrink, the browser would clamp the scroll
 * back into the bottom zone, and the tray would flicker (GC-006, tester T1-5). After a bottom expand the tray stays open until
 * the viewer scrolls up 24px (or reaches the top), so the shrink and grow happens once at most.
 */
export function nextCollapsed(state: CollapseState, y: number, maxY: number): CollapseState {
  if (y <= 0) return { collapsed: false, anchor: y, last: y, dir: 0, atBottom: false };
  if (y >= maxY - COLLAPSE_THRESHOLD) return { collapsed: false, anchor: y, last: y, dir: 0, atBottom: true };
  if (y === state.last) return state;
  const dir = y > state.last ? 1 : -1;
  const anchor = dir === state.dir ? state.anchor : state.last;
  let { collapsed, atBottom } = state;
  if (dir === 1 && y - anchor >= COLLAPSE_THRESHOLD && !atBottom) collapsed = true;
  if (dir === -1 && anchor - y >= COLLAPSE_THRESHOLD) {
    collapsed = false;
    atBottom = false;
  }
  return { collapsed, anchor, last: y, dir, atBottom };
}
