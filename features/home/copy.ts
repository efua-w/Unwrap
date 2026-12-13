
// UI copy for Home (GC-006; boards HomeState-*). Lines marked "pending" are not in a story and wait for the owner in
// docs/copy-pending.md; "board" lines are on a board but not in the story's Content.

export type NextUpKind = "gift" | "draw" | "join";

export const HOME_COPY = {
  // Board HomeState-first. Not a time-of-day line: a first visit welcomes.
  welcome: (name: string) => `Welcome, ${name}.`,
  // pending (owner 2026-12-09: "Good evening, {name}."; the other two and the cutoffs are the planner's defaults).
  goodMorning: (name: string) => `Good morning, ${name}.`,
  goodAfternoon: (name: string) => `Good afternoon, ${name}.`,
  goodEvening: (name: string) => `Good evening, ${name}.`,
  exchangesTitle: "Your exchanges",
  wishlistsTitle: "Your wishlists",
  seeAll: "See all",
  // pending: the section-level error is on board HomeState-error, distinct from Exchanges' own line.
  exchangesError: "We couldn't load your exchanges. Everything else still works.",
  wishlistsError: "We couldn't load your wishlists.",
  // pending: no board or story line for the count.
  moreNeedYou: (n: number) => `${n} more need you`,
  // Board HomeState-populated: the organiser block's meta, before "Needs you by ...".
  organiseMetaPrefix: "You organise this. ",
  // Board HomeState-populated, exchange rows.
  rowNamesDrawn: "Names are drawn.",
  rowKnowWhoGot: (gift: string) => `You know who you got. Gifts on ${gift}.`,
  rowOrganiseReadiness: (inCount: number, total: number) => `You organise this. ${inCount} of ${total} wishlists in.`,
  trailingGifts: (day: string) => `Gifts ${day}`,
  trailingDraw: (day: string) => `Draw ${day}`,
  // pending (boards HomeState-nowishlists and -pastonly; not in GC-006 Content, awaiting the owner in docs/copy-pending.md).
  noWishlists: "No wishlists yet.",
  noWishlistsPrompt: "Add a wishlist so your group knows what to get you.",
  noWishlistsPromptLink: "New wishlist",
  noActive: "No active exchanges right now.",
  anotherRound: "Ready for another round?",
  // Board HomeState-empty (approved by the owner 2026-12-09).
  caughtUp: {
    title: "All caught up.",
    bodyNone: "Nothing needs you right now.",
    // "Next up: gifts for ..." is the approved line; the draw and joining versions are pending.
    next: (kind: NextUpKind, exchange: string, day: string) =>
      `Nothing needs you right now. Next up: ${
        kind === "gift"
          ? `gifts for ${exchange} on ${day}.`
          : kind === "draw"
            ? `names are drawn for ${exchange} on ${day}.`
            : `joining closes for ${exchange} on ${day}.`
      }`,
    cta: "Start an exchange",
  },
} as const;
