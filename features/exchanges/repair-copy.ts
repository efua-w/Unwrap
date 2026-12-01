// UI copy for leaving and the blind repairs (GC-017, GCO-007, GCO-011; slice 14). Sources: boards Exchange-Leave-before-m,
// -drawn-m, -busy-m, Exchanges-left, Exchange-Detail-changed-m, Exchange-Reveal-changed-m, Org-Repair-default, -redraw,
// -several, -assign, -done, Org-Drawn-redraw, Org-Reopen-block, -default, -filled, -done, Org-Remove-after-m (canvases
// "Unwrap" and "Unwrap • Part 2", read 2026-11-30, docs/tasks/slice-14.md). Lines marked "pending" are not on a board and are
// listed in docs/copy-pending.md for approval. WHY no "Cancel exchange" line anywhere (owner Q4, Q13): it arrives with slice 15.

export const LEAVE_COPY = {
  action: "Leave exchange…",
  title: (exchange: string) => `Leave ${exchange}?`,
  bodyBefore: (organiser: string) =>
    `Names haven't been drawn yet, so nothing else changes. Your wishlist stays yours, and ${organiser} is told you left.`,
  bodyDrawn: (organiser: string) =>
    `Names are already drawn. ${organiser} will be asked to fix the pairs so the person who drew you gets someone new. Nobody, ${organiser} included, will see who got whom.`,
  confirm: "Leave exchange",
  keep: "Keep",
  toast: (exchange: string) => `You left ${exchange}.`,
  // pending: no board shows a failed or refused Leave, or Leave while offline.
  failed: "We couldn't take you out of this exchange. Nothing has changed, so you can try again.",
  ended: "This exchange has ended, so there is nothing to leave.",
  offline: "You're offline. You can leave once you're back online.",
} as const;

export const REPAIR_COPY = {
  meta: "Needs you now",
  // Board Org-Repair-default and -several.
  rematchAction: "Fix the pairs…",
  rematchBodyOne: "Confirm and we'll pair them up. You won't see any names, and everyone else keeps their person.",
  // pending: the board's "One fix covers both." is for two leavers; three or more read "all of them".
  rematchBodyMany: (n: number) =>
    `One fix covers ${n === 2 ? "both" : "all of them"}. We'll pair the people who lost their person with the people who lost their giver. Everyone else keeps their person.`,
  // Board Org-Repair-redraw.
  redrawHeadline: (names: string) => `${names} left. Names need to be drawn again.`,
  redrawReasonOne: (name: string) => `${name} and their giver had drawn each other, so a quick fix isn't possible. Everyone gets a new draw.`,
  // pending: the board names one leaver; with several the reason line drops the names.
  redrawReasonMany: "A quick fix isn't possible. Everyone gets a new draw.",
  redrawAction: "Draw all names again…",
  // Board Org-Repair-assign.
  assignBody: (day: string) => `Gifts were exchanged on ${day}. Confirm and we'll give them someone at random. You won't see any names.`,
  assignAction: "Give them someone…",
  // Board Org-Reopen-block. WHY the board's ", or cancel the exchange" is dropped: Cancel ships in slice 15 (GCO-013), and
  // copy never promises what isn't built (owner decision 2026-12-01, R7).
  onlyTwoHeadline: (a: string, b: string) => `Only ${a} and ${b} are left`,
  onlyTwoBody: "Names need at least 3 people. Invite more people and names are drawn again.",
  onlyTwoAction: "Invite more people…",
  // Board Org-Repair-default confirm sheet.
  rematchTitle: (exchange: string) => `Fix the pairs for ${exchange}?`,
  rematchSheetBodyOne: (name: string) =>
    `We'll pair the person who was buying for ${name} with the person ${name} was buying for. Everyone else keeps their person.`,
  rematchPrivacy: "You won't see any names. Only the person affected is told.",
  rematchConfirm: "Fix the pairs",
  redrawTitle: (exchange: string) => `Draw all names again for ${exchange}?`,
  redrawSheetTail: "Some people may get the same person.",
  redrawPrivacy: "Everyone is emailed again. Only people whose person changed are told it changed.",
  redrawConfirm: "Draw all names again",
  assignTitle: "Give them someone to buy for?",
  assignSheetBodyOne: (name: string) =>
    `We'll pick someone at random for the person who was buying for ${name}. It's never themselves or someone they're excluded from.`,
  // pending: the board covers one leaver only.
  assignSheetBodyMany: (names: string) =>
    `We'll pick someone at random for each person who was buying for ${names}. It's never themselves or someone they're excluded from.`,
  assignNote: "Someone will end up with two givers. We won't say who.",
  assignConfirm: "Give them someone",
  keepWaiting: "Not now",
  toast: "Pairs fixed. Only the person affected was told.",
  // pending: no board shows these. See docs/copy-pending.md (owner Q12 for the first two).
  noneEligible: "Nobody can take this on without breaking an exclusion, because everyone left is either already matched or excluded.",
  overrideConfirm: "Give them someone anyway",
  overrideNote: "This one time, we'll ignore the exclusions and pick someone at random. You still won't see any names.",
  failed: "We couldn't do that just now. Nothing has changed, so you can try again.",
  nothing: "This was already fixed, so we refreshed the page.",
  offline: "You're offline. You can do this once you're back online.",
  loadError: "We couldn't check whether anyone needs a new person. Nothing has changed.",
} as const;

export const REOPEN_COPY = {
  title: "Reopen joining",
  intro: (a: string, b: string) =>
    `Only ${a} and ${b} are left, and names need at least 3 people. Pick a new join-by date so more people can join.`,
  dateLabel: "New join-by date",
  dateHelper: (giftDay: string) => `Has to be before the gift day, ${giftDay}.`,
  nextTitle: "What happens next",
  step1: "The invite link works again",
  step1Sub: "New people join the way they did before. You approve each person.",
  step2: "Names are drawn again",
  step2Sub: "When joining closes, everyone gets a new draw.",
  step3: "Everyone taking part is told",
  step3Sub: (date: string) => `“Joining is open again until ${date}. Names will be drawn again after that.”`,
  confirm: "Reopen joining",
  keep: "Not now",
  toast: (date: string, told: string) => `Joining is open again until ${date}. ${told} was told.`,
  // pending: the toast when more than one person was told.
  toastMany: (date: string, n: number) => `Joining is open again until ${date}. ${n} people were told.`,
  banner: (date: string) => `Joining is open again until ${date}.`,
  // Board GC-013 Edge and GCO-007 step 3, to participants.
  memberLine: (date: string) => `Joining is open again until ${date}. Names will be drawn again after that.`,
  datesRow: "Names drawn again",
  // pending: no board shows a refused date.
  past: "Pick a date in the future.",
  afterGiftDay: "Pick a date before the gift day.",
  failed: "We couldn't reopen joining. Nothing has changed, so you can try again.",
  ended: "Joining can't be reopened any more, so we refreshed the page.",
  offline: "You're offline. You can do this once you're back online.",
} as const;

export const REDRAW_DONE_COPY = {
  // Board Org-Drawn-redraw.
  title: "Names are drawn again",
  body: "Everyone has a new person to buy for. Everyone got the email again, and people whose person changed got an extra line saying so. It never says who.",
} as const;

// Board Exchange-Detail-changed-m and Exchange-Reveal-changed-m (GC-013, GC-014).
export const CHANGED_COPY = {
  rowSub: "Your person has changed. Hidden until you reveal it.",
  cardTitle: "Your person has changed.",
  cardSub: "See who you're buying for now. Only you will see it.",
  revealBanner: (exchange: string) => `${exchange} · Your person has changed.`,
  revealWaiting: "Someone new is waiting for your gift.",
  // pending: the waiting state has no board (owner Q1): between losing a person and the organiser's repair. Names nobody.
  waitingRowSub: "Your person is being sorted out. We'll tell you when someone new is ready.",
} as const;

// Board Org-Remove-after-m (GCO-007 Edge, owner Q15): the Remove sheet once names are drawn.
export const REMOVE_AFTER_COPY = {
  body: (first: string, email: string | null) =>
    `Names are already drawn, so we'll fix the pairs as part of removing ${first}. The person who was buying for ${first} gets a new match. Nobody, you included, will see who got whom. ${first} gets a short email ${email ? `at ${email} ` : ""}with no reason given.`,
} as const;
