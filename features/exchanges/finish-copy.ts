// UI copy for cancelling, handing over and completing an exchange (GCO-013, GCO-014, GCO-015; slice 15). Sources: boards Org-Cancel-*,
// Org-Hand-*, Org-Complete-*, Acc-NA-cancelled, Exchange-Detail-ocomplete, -complete, -passed and Exchanges-past (canvases "Unwrap" and
// "Unwrap • Part 2", read 2026-12-02, docs/tasks/slice-15.md "Board copy"). Lines marked "pending" are not on a board and are
// listed in docs/copy-pending.md for approval.

export const CANCEL_COPY = {
  // The destructive-text button below Organiser tools, and in the Reopen sheet (Org-Reopen-default).
  action: "Cancel exchange…",
  insteadAction: "Cancel exchange instead…",
  title: (exchange: string) => `Cancel ${exchange}?`,
  bodyBefore: "Everyone is told by email. Wishlists stay with their owners. This can't be undone.",
  bodyAfter:
    "Names are already drawn. The pairs stay unreadable, so nobody will ever see them. Everyone is told by email, and wishlists stay with their owners. This can't be undone.",
  bodyAlone: "Nobody else has joined, so there's nobody to tell. This can't be undone.",
  confirm: "Cancel exchange",
  handOverInstead: "Hand over organising instead",
  keep: "Keep exchange",
  toast: (exchange: string) => `${exchange} is cancelled. Everyone was told.`,
  // pending: the board's toast says everyone was told, which is false when nobody else had joined.
  toastAlone: (exchange: string) => `${exchange} is cancelled.`,
  // pending: no board shows a failed, refused or offline Cancel.
  failed: "We couldn't cancel the exchange. Nothing has changed, so you can try again.",
  ended: "This exchange has already ended, so we refreshed the page.",
  offline: "You're offline. You can cancel once you're back online.",
} as const;

// Board Acc-NA-cancelled. pending (OC-3): the organiser sees the same page, so "{First} cancelled it" names them to themselves.
export const CANCELLED_COPY = {
  title: (exchange: string) => `${exchange} was cancelled`,
  body: (first: string) => `${first} cancelled it, and everyone in it was told. Your wishlist is still yours to use.`,
  cta: "Back to Home",
  // Board Exchanges-past (Q5): the board's reason sentence is dropped, because no reason is stored.
  pastRow: (first: string) => `Cancelled by ${first}.`,
  // pending: only if the canceller's name could not be read.
  pastRowUnknown: "Cancelled.",
} as const;

export const HAND_OVER_COPY = {
  row: "Hand over organising…",
  rowSub: "Make someone else the organiser.",
  pickTitle: "Who takes over?",
  pickBody: "They take over straight away and can pass it on. Your approval setting, exclusions and dates carry over.",
  pickLegend: (exchange: string) => `Taking part in ${exchange}`,
  pickPrivacy: "They won't see who got whom either.",
  pickConfirm: "Choose someone",
  pickCancel: "Cancel",
  confirmTitle: (first: string, exchange: string) => `Make ${first} the organiser of ${exchange}?`,
  confirmBodyTakingPart: (first: string) =>
    `It happens straight away. ${first} can't decline, but can pass it on. You stay in the exchange and keep your person.`,
  confirmBodyOnlyOrganising: (first: string, exchange: string) =>
    `You're not taking part, so you'll leave ${exchange}. ${first} will be the organiser straight away and can pass it on.`,
  confirmPrivacy: (first: string) => `${first} gets no access to the draw. Nobody can see who got whom.`,
  confirm: (first: string) => `Make ${first} the organiser`,
  back: "Back",
  toastStay: (first: string) => `${first} is now the organiser. Everyone was told.`,
  toastLeft: (first: string, exchange: string) => `${first} is now the organiser of ${exchange}. You've left it.`,
  // pending: no board shows a failed, refused or offline hand-over.
  failed: "We couldn't hand over organising. Nothing has changed, so you can try again.",
  ended: "This can't be handed over any more, so we refreshed the page.",
  notEligible: "That person can't take over any more, so we refreshed the page.",
  offline: "You're offline. You can hand over once you're back online.",
} as const;

export const COMPLETE_COPY = {
  // The "Needs you now" card (Exchange-Detail-ocomplete). WHY {closes} is gift day + 7: the automatic close is at the end of that day.
  meta: "Needs you now",
  // WHY its own string and not EXCHANGE_COPY.edit.lockedNotice (reviewer R1-3): the boards Exchange-Detail-ocomplete and
  // Org-Cancel-after give this exact sub-line, and the edit page's own notice is worded differently.
  editSub: "After the draw, only the budget and gift day can change.",
  cardTitle: (day: string) => `Gifts were exchanged on ${day}`,
  cardBody: (closes: string) => `Mark it as complete to wrap things up. If you don't, it closes by itself on ${closes}.`,
  action: "Mark as complete…",
  title: (exchange: string) => `Mark ${exchange} as complete?`,
  body: (closes: string) =>
    `After this, nothing can be edited, cancelled, left or fixed, and got-it marks freeze. If you don't, it closes by itself on ${closes}.`,
  confirm: "Mark as complete",
  keep: "Not yet",
  toast: (exchange: string) => `${exchange} is complete.`,
  // pending: no board shows a failed, refused or offline Mark as complete.
  failed: "We couldn't mark it as complete. Nothing has changed, so you can try again.",
  notPassed: "The gift day hasn't ended yet, so we refreshed the page.",
  ended: "This exchange has already ended, so we refreshed the page.",
  offline: "You're offline. You can mark it as complete once you're back online.",
  // Board Exchange-Detail-complete and Org-Complete-done.
  headerLine: (day: string) => `Complete. Gifts were exchanged on ${day}.`,
  finishedTitle: "Finished",
  finishedMember: "There's nothing left to do here. Your wishlist is still yours to use.",
  finishedOrganiser: "Everyone was told it's complete. It's now under Past, and nothing here can change.",
  startAnother: "Start another exchange",
  // Board Exchange-Detail-passed (a member, event passed, before completion).
  passedTitle: (day: string) => `Gifts were exchanged on ${day}`,
  passedBody: (closes: string) => `This exchange closes on ${closes}. Until then you can still open their wishlist.`,
} as const;

// The state after the event date, when names were never drawn (GCO-015 Edge 2, owner Q13 and OC-5). The organiser's sentence and the
// member's are the story's own strings; the card's meta and button label are pending (no board). Cancel is the tools button below.
export const NEVER_DRAWN_COPY = {
  meta: "Needs you now",
  title: "The event date has passed and names were never drawn.",
  action: "Set a new event date",
  member: (organiser: string) => `Waiting for ${organiser} to set new dates.`,
} as const;
