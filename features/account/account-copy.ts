// UI copy for Profile, Account, Change email, Verify the new email, Privacy and Delete account (GC-024, GC-025, GC-027, GC-028).
// Sources: boards Acc-Profile-*, Acc-Account-*, Acc-Email-*, Acc-Verify-email, Acc-Privacy-*, Acc-Delete-ready and -none (canvas "Unwrap • Part 2"),
// story lines, and the owner's decisions of 2026-12-05 and 2026-12-06 (docs/tasks/slice-16.md). Every line that has no board is marked "pending"
// here and listed in docs/copy-pending.md (P-numbers), never improvised elsewhere.

import { firstName } from "@/features/shared-wishlist/copy";

export const PROFILE_COPY = {
  title: "Profile",
  // BC4: the board's "Add a photo" button waits for slice 17 (profile photos); the line under it still reads correctly alone. P14.
  initials: "Until then, people see your initials.",
  nameLabel: "Display name",
  nameHelper: "This is how you show up in every exchange.",
  // GC-005's line, reused for the same mistake (the story edge case is "name required").
  nameMissing: "Add a name so your group knows it's you.",
  // pending (P20): no board shows how a name is saved.
  save: "Save",
  saved: "Name saved.",
  signInTitle: "Sign-in details",
  emailRow: "Email",
  // P13: the board says "Change them in Account." and its "them" meant email and phone; phone is gone (BC2), so it reads "it".
  signInNote: "Organisers of your exchanges can see your email. Change it in Account.",
  settingsTitle: "Settings",
  accountRow: "Account",
  // P11: the board adds "phone" ("Sign-in email, phone and deleting your account"); phone is not in v1 (BC2).
  accountSub: "Sign-in email and deleting your account",
  notificationsRow: "Notifications",
  notificationsSub: "Which emails you get",
  privacyRow: "Privacy",
  privacySub: "Who sees your lists, and your data",
  // pending: same line as the other account load errors (P21).
  failed: "Something went wrong on our side.",
} as const;

export const ACCOUNT_COPY = {
  title: "Account",
  signsInWith: "Signs in with",
  emailCode: "Email code",
  emailTitle: "Email",
  change: "Change",
  // Row 126 (approved): replaces the board's "…never your phone." (BC2, P12).
  privacy: "Used for sign-in codes. Organisers of your exchanges can see your email.",
  deleteTitle: "Delete account",
  deleteBody: "This deletes your profile, wishlists and photo. You choose who takes over anything you organise first.",
  deleteAction: "Delete my account…",
  emailChanged: (masked: string) => `Email changed to ${masked}.`,
  // pending (P21): no board; same pattern as the Privacy and Notifications load errors.
  loadError: "We couldn't load your account.",
} as const;

export const CHANGE_EMAIL_COPY = {
  title: "Change your email",
  intro: (masked: string) =>
    `You sign in with ${masked} now. We'll send a code to the new address, and your email changes once you enter it.`,
  label: "New email",
  placeholder: "name@example.com",
  // BC3 (owner 2026-12-05): the board's wording is kept; it tells a signed-in person that an address has an account (launch blocker 29's family).
  inUse: "That email is already used by another Unwrap account.",
  // S03's line, reused: the same mistake on the same kind of field.
  incomplete: "That email looks incomplete. Check the part after the @.",
  // S03's line, reused (docs/copy-pending.md) for a refused send.
  limited: "We've sent a few codes already. Wait a few minutes, then try again.",
  send: "Send code",
  cancel: "Cancel",
  failed: "Something went wrong on our side.",
} as const;

export const VERIFY_EMAIL_COPY = {
  title: "Enter the code",
  // The board's sentence is "We sent a 6-digit code to {address}. It works for 10 minutes."; the address is shown in full and in bold.
  sentPrefix: "We sent a 6-digit code to ",
  sentSuffix: ". It works for 10 minutes.",
  label: "6-digit code",
  wrong: "That code doesn't match. Check the latest one we sent, or send a new code.",
  // Verify's lines (S05), reused for the same two situations.
  locked: "Too many tries. Send a new code to keep going.",
  limited: "We've sent a few codes already. Wait a few minutes, then try again.",
  resend: "Send a new code",
  confirm: "Confirm",
  back: "Back",
  failed: "Something went wrong on our side.",
  resentToast: (address: string) => `New code sent to ${address}.`,
} as const;

export const EXPORT_COPY = {
  title: "Your data",
  body: (masked: string) =>
    `We'll email a file with your profile, wishlists and exchanges to ${masked}. You can ask up to 3 times a day.`,
  action: "Email me my data",
  requested: (masked: string) => `We'll email your data to ${masked}.`,
  limit: "You've asked 3 times today. You can ask again tomorrow.",
  // pending (P21): no board.
  failed: "Something went wrong on our side.",
} as const;

export const WHO_SEES_COPY = {
  title: "Who sees what",
  rows: [
    { title: "You", sub: "Everything on your lists, always." },
    {
      title: "Your giver",
      sub: "Your list for that exchange, and only after names are drawn. Ideas you add inside an exchange are only ever for them.",
    },
    {
      title: "Organisers",
      sub: "Who has joined, their email address and who has a wishlist, but never who got whom.",
    },
  ],
  footnote: "If you delete a list that's attached to an exchange, your giver can still see it there.",
} as const;

// Delete account (boards Acc-Delete-ready and -none). BC1 (owner 2026-12-05): ONE sheet with a picker per organised exchange, run in one
// transaction. The board's "needsorg" copy ("First, choose a new organiser for…", "Once someone takes over, come back here…", "Choose a new
// organiser") is deliberately NOT used anywhere (P15).
export const DELETE_COPY = {
  title: "Delete your account?",
  bodyInExchanges:
    "Your profile, wishlists, photo and login are deleted. In exchanges you're in, you'll show as Former member so everyone keeps their person.",
  bodyNone: "Your profile, wishlists, photo and login are deleted. You're not in any exchanges, so nobody else is affected.",
  confirm: "Delete account",
  cancel: "Cancel",
  // P1: the heading over the pickers (no board; replaces the rejected sequential flow).
  pickHeading: "Choose who organises next",
  // GC-028 Content (approved story line), one picker per organised exchange.
  pickLegend: (exchange: string) => `Choose a new organiser for ${exchange}.`,
  // P3: a count of people taking part, from the candidates the picker already lists.
  pickHint: (others: number) =>
    others === 1 ? "You organise it and 1 other person is taking part." : `You organise it and ${others} other people are taking part.`,
  // P4: under a disabled Delete.
  needChoices: "Choose a new organiser for each exchange to delete your account.",
  // P5: the board's "{name} now organises {exchange}." in the future tense, because nothing has happened yet (BC1).
  willOrganise: (who: string, exchange: string) => `${firstName(who)} will organise ${exchange}.`,
  // P6: the board's line, unchanged; "who" is the organiser who repairs the pairs afterwards.
  fixPairs: (exchange: string, who: string) =>
    `${exchange}: names are drawn, so ${firstName(who)} will fix the pairs. Nobody sees any names.`,
  // P7: "is cancelled" becomes "will be cancelled" for the same reason as P5.
  willCancel: (exchange: string) => `${exchange}, which you organise, will be cancelled because nobody else is in it yet.`,
  // P8 (pending): a chosen person can no longer take over, or the exchanges changed since the sheet opened. Same sense as the hand-over line.
  stale: "That person can't take over any more, so we refreshed the page. Choose again.",
  // pending (P8): no board shows a failed, busy or offline deletion; modelled on the hand-over failure lines.
  failed: "We couldn't delete your account. Nothing has changed, so you can try again.",
  offline: "You're offline. You can delete your account once you're back online.",
} as const;
