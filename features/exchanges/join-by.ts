// The join-by moment when joining has been reopened after the draw (GCO-007, slice 14, progress item 127).

/**
 * The moment joining really closes: the later of the original join-by and the reopened one. WHY the same rule as the
 * database's tick (greatest(join_by_at, reopened_join_by_at)): the early-joiner promise, the "last day to join" and the
 * edit form must all agree with when the reminders and the second draw actually run.
 */
export function effectiveJoinBy(joinByAt: string, reopenedJoinByAt: string | null): string {
  if (!reopenedJoinByAt) return joinByAt;
  return new Date(reopenedJoinByAt).getTime() > new Date(joinByAt).getTime() ? reopenedJoinByAt : joinByAt;
}

/** The reopened join-by while it is still ahead of `now`, else null: only then is joining open again. */
export function activeReopen(reopenedJoinByAt: string | null, now: Date = new Date()): string | null {
  return reopenedJoinByAt && new Date(reopenedJoinByAt).getTime() > now.getTime() ? reopenedJoinByAt : null;
}
