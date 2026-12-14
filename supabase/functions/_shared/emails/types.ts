// What the email templates may read (slice 7, AC-2). WHY a narrow type and not a database row: a template
// cannot print what its input has no field for. There is no pair, giver, receiver, reservation, wishlist
// or item here (E19 and E21 carry a count of people and nothing that says who gives to whom), and the only address is the recipient's own (`toEmail`), which only E06's footer prints.

// WHY every code the database check allows is listed (slice 12): a template this function does not know fails as
// unknown_template and gives up after five tries. E15 is the organiser's "couldn't draw", E23 and E24 the two reminders.
// E11 (slice 13) is "Tell everyone what changed" — sent when the organiser edits exchange details (GCO-010).
// E16 and E22 (slice 14, GC-017) are the organiser's "someone needs a new person" and the giver's "your person has changed".
// E13 and E14 (slice 15, GCO-013, GCO-014) are "exchange cancelled" (to everyone else in it) and "you're now the organiser".
// E25 and E26 (slice 16, GC-027, GC-028) are "Your data is ready" (the JSON file attached) and "Account deleted". They belong to a person, not an exchange.
export const EMAIL_TEMPLATES = [
  "E06", "E07", "E08", "E09", "E10", "E11", "E12", "E13", "E14", "E15", "E16", "E19", "E21", "E22", "E23", "E24", "E25", "E26",
] as const;
export type EmailTemplate = (typeof EMAIL_TEMPLATES)[number];

// WHY a list of its own: these two are the only templates sent with no exchange, so the sender accepts an empty exchange for them and still
// refuses one for every other template (a missing exchange there is a broken row, not an account email).
export const ACCOUNT_TEMPLATES = ["E25", "E26"] as const;
export function isAccountTemplate(value: EmailTemplate): boolean {
  return (ACCOUNT_TEMPLATES as readonly string[]).includes(value);
}

export function isEmailTemplate(value: string): value is EmailTemplate {
  return (EMAIL_TEMPLATES as readonly string[]).includes(value);
}

export type RenderInput = {
  template: EmailTemplate;
  /** The recipient's display name (Q12). Null for E06: the invitee may have no account. */
  toName: string | null;
  /** The recipient's own address. Only E06 prints it. */
  toEmail: string;
  /** Empty for E25 and E26 only (isAccountTemplate): they have no exchange. */
  exchangeId: string;
  exchangeName: string;
  /** E07 and E08: the person who joined or asked. E06: the inviter. E10: the organiser who nudged. E19: the organiser. Null for E09, E12 and E21 (GCO-007). */
  otherName: string | null;
  /** E06 only. */
  inviteToken: string | null;
  /** The recipient's zone (the organiser's, for an invitee with no account). Dates are shown in it. */
  toTimezone: string;
  /**
   * E06, E19, E21, E22 and E24: what the invite page already shows (budget, gift day). E06 adds join-by and the
   * organiser's note. Both null means no budget at all (owner decision 2026-12-14): the template must drop the
   * budget clause entirely, never print a placeholder. `budgetMaxKobo` set with `budgetMinKobo` null never happens
   * (a max can't exist without a min).
   */
  budgetMinKobo: number | null;
  budgetMaxKobo: number | null;
  /** E06 and E23: when joining closes. E15: when the scheduled draw was due (the same moment). */
  joinByAt: string | null;
  giftDay: string | null;
  note: string | null;
  /**
   * E10 only: when names are drawn, so the email can say "on {day}" or "when {organiser} is ready" (owner 2026-11-18).
   * WHY not called draw*: this is the schedule the organiser chose, never a result of the draw.
   */
  scheduleMode: string | null;
  scheduleAt: string | null;
  /** E21: how many people the draw covered (GCO-012). E15: how many take part, which decides "too few" or "exclusions". A count, never who. */
  peopleCount: number | null;
  /**
   * E24 only: whether the READER has already opened who they got. It picks "View their wishlist" or "Reveal who you got".
   * WHY a flag and not a name: it is the reader's own flag; the template has no field for a person or a pair (GC-007).
   */
  revealed: boolean | null;
  /**
   * E11 only: what changed when the organiser edited the exchange. A "budget" entry carries was/now as
   * `{ min, max }` kobo (either can be null, same shape as budgetMinKobo/budgetMaxKobo above); every other
   * field carries was/now as a raw stored value (e.g. a YYYY-MM-DD date). Formatted at render time.
   * WHY no giver/receiver: an edit never touches assignments (GCO-010, pair secrecy).
   */
  changes: Array<{
    field: string;
    was: string | { min: number | null; max: number | null };
    now: string | { min: number | null; max: number | null };
  }> | null;
  /**
   * E19 only (slice 14, GCO-012): true when the READER's person changed in this re-draw, which adds "Your person has changed."
   * WHY a flag and not a name: it is the reader's own fact; the template has no field for who they had or have now.
   */
  personChanged?: boolean | null;
  /**
   * E16 only (slice 14, GC-017): the repair the organiser has to confirm, which picks the button label. A kind only, never who.
   * Unknown or missing reads as the neutral "Choose what to do".
   */
  repairKind?: string | null;
  /**
   * E14 only (slice 15, GCO-014): the facts for the "What's next" line, worked out in the database when the hand-over happened.
   * `drawAt` is set only for an exchange drawn automatically at the join-by moment. WHY no names: it is a moment and two counts.
   */
  nextStep?: { drawn: boolean; drawAt: string | null; wishlistsIn: number | null; wishlistsOf: number | null } | null;
  /**
   * E13 and E14 only (slice 16, GC-028): the organiser deleted their account, which changes who the email says acted. WHY a flag and not the
   * name: by send time the organiser's profile reads "Former member", so the sender cannot say who it was and must not guess.
   */
  organiserLeftUnwrap?: boolean | null;
  /**
   * E26 only (GC-028): the person organised exchanges that now have new organisers. The board shows its line only when true. False or missing
   * leaves the line out. Nothing in the sender sets it today (see docs/progress.md): the queued row carries no payload.
   */
  handedOver?: boolean | null;
};

/** A file the sender attaches (E25, BC5). `content` is base64, as Resend takes it. */
export type EmailAttachment = { filename: string; content: string };

export type RenderedEmail = {
  subject: string;
  /** The inbox preview line. */
  preview: string;
  html: string;
  text: string;
};
