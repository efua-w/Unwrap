# Unwrap — User Stories v1.1

Oct 30, 2026 · @Tobechukwu Olih

This is the living copy. The approved v1.1 original is kept unchanged in [user-stories.baseline.md](user-stories.baseline.md).

## Decisions since v1.1

Each decision below is rewritten into the stories it affects, which carry an **Updated** note with its date. Decided by Tobechukwu Olih on 2026-11-03, except the rows dated 2026-11-09.

| Area | Decision | Stories |
| --- | --- | --- |
| Phone sign-in | No phone number and no SMS login in v1. Sign-in is by email code only. No Twilio. | GC-003, GC-004, GC-024, GC-025 |
| Invite QR code | Dropped from v1. | GCO-005 |
| Budget ranges (reversed 2026-12-14, see below) | ~~The presets are: ₦5,000 to ₦10,000; ₦10,000 to ₦20,000; ₦20,000 to ₦50,000; Above ₦50,000. These override any ranges shown in the designs.~~ Replaced 2026-12-14 (Tobechukwu Olih): the four fixed presets are gone. The organiser drags a free, two-handle slider in ₦1,000 steps (the owner's later same-day correction: ~~not stepped~~, "like an e-commerce platform" meant free dragging within steps, not fractions of a kobo), floor ₦1,000. The max handle can be dragged to the top of the track for an open-ended "₦X and above" range (no fixed ceiling), or the organiser can turn budget off entirely with a "Set a budget" / "No budget" toggle. With no budget, nothing about budget is shown anywhere in the exchange for participants, not even the words "no budget" — the clause is dropped, never replaced with placeholder text. An `exchange_ideas` wishlist item's price (never a personal wishlist item's) may not exceed a bounded range's max; the check is server-side, keyed to the item's own exchange, never a client-supplied value. | GCO-002, GCO-010, GC-021 |
| Telling exchanges apart | Exchanges are told apart by their colour tint, even when two share an initial. | GC-008, GC-006 |
| Exchange size | At most 100 people in an exchange. This is the invite limit and what "full" means. | GC-009, GCO-005 |
| Rejoining | Someone who left an exchange can rejoin through the invite link, under the normal join rules. Someone the organiser removed can also rejoin, but always as a join request the organiser must approve, even when approval is off. | GC-017, GC-009, GCO-007 |
| Open design questions | Where the designs and stories left a question open (Names drawn as its own page, the Verify button, Reopen joining as its own page), build what the designs show. | GC-003, GCO-012, GCO-007 |
| Gift day (2026-11-09) | The gift day is a date only, with no gift time. This replaces the v1.1 "Event time" row. The organiser sets it in their own time zone. It counts as passed at the end of that day in the organiser's time zone. The gift day is shown as stored, the same date for every viewer; only the end-of-day cutoff uses the organiser's time zone (owner, Q2, 2026-11-09). The join-by day must be before the gift day, in both draw modes (owner, Q1, 2026-11-09). The event reminder (E24) goes at 9:00 am the day before the gift day, in each person's time zone. Join-by and the draw time keep their times. | GC-002, GC-009, GC-013, GC-014, GC-015, GC-026, GCO-002, GCO-004, GCO-010, GCO-015 |
| Organiser's own list (2026-11-09) | S49 "Your list for this exchange" is its own page. An organiser taking part reaches it from S14 › Your part. They attach a whole wishlist or add ideas just for this exchange. Boards Org-List-* and Exchange-Detail-oattached / -oideas. | GC-010, GCO-004 |
| Creation limits (2026-11-13) | Each person can start at most 10 exchanges, 30 wishlists and 300 items in an hour. Past that the action fails with the normal save error, and works again once the hour has passed. Decided by Tobechukwu Olih. | GCO-001, GC-019, GC-021 |
| Organiser sees emails (2026-11-16) | Organisers can see the email address of the people in their own exchange and of people waiting to join, on Participants only. This reverses "The organiser never sees participants' email addresses". Pair secrecy and asymmetric visibility are unchanged: an address never says who gives to whom, and no member sees another person's address. The organiser's own row has no address. Join confirmation says so. Decided by Tobechukwu Olih, 2026-11-15 and 2026-11-16. | GCO-007, GCO-003, GCO-008, GC-009, GC-025 |
| Readiness and nudges (2026-11-19) | Built for the exchange page and Participants only (Home and the Exchanges subtitle wait for the Home slice; the all-ready alert and Run draw wait for the draw slice). The readiness card is a grey block with the face row (dashed circles for people missing) and a secondary "Nudge {n} people…" button. An organiser can send 20 nudge emails an hour; the nudge email is always sent; no activity event. See GCO-006, GCO-007 and GCO-008 for the rest. Decided by Tobechukwu Olih. | GCO-006, GCO-007, GCO-008 |
| One screen before joining (2026-11-18) | A person sees one screen before joining, not two: S10 Join exchange at `/i/[inviteToken]` (boards Join-Exchange-guest, -default, -alone, -approval, -busy, -error, -loading, -offline). Signed out it shows public data only: the inviter, the count, the dates and How it works; no faces, names or organiser note until signed in (GC-002 context C stands). Signed in it adds the people in, the organiser's note and "Joining as {name}, {email}", and Join exchange or Ask to join acts in place. After signing up or logging in from an invite: sign-up, code, name (Profile setup), then joined automatically and on to Attach wishlist; an approval exchange sends the request instead; a returning person skips the name step. If the exchange closed, filled or cancelled, or the person was removed or already asked, the existing unavailable or ask screen shows and nothing is automatic. The automatic step needs a sign-in that started from the invite; opening `/i/[inviteToken]/join` any other way goes to the invite screen. Decided by Tobechukwu Olih. | GC-002, GC-003, GC-004, GC-005, GC-009, GC-012 |
| Draw, names drawn and reveal (2026-11-22) | Owner accepted Q1 to Q12 as recommended. The schema is approved (`private.assignments`, `exchange_status` returns `drawn`, E19 and E21, a Names drawn Activity kind). Drawing before join-by is allowed and closes joining at once. The Names drawn page says "{told} of {n} people, by email". The action card shows on the exchange page and the Exchanges rows. A request the draw closed shows on Exchanges with Dismiss. Activity gets a Names drawn event. "View their wishlist" is not shown until slice 11 and Most wanted rows are plain. After the draw Organiser tools shows only Exclusions. Most wanted is up to 3, recently changed first. `/drawn` is organiser-only and `/reveal` is giver-only. Copy with no board goes to docs/copy-pending.md. Unsent "your list is missing" nudges are cancelled at the draw. | GCO-011, GCO-012, GC-014, GC-013, GC-006, GC-007, GC-026 |
| Invite page after an early draw (2026-11-23) | An exchange closed by the draw reports the draw day as the day joining closed, not the join-by date. | GC-002, GCO-011 |
| Recipient wishlist and got-it marks (2026-11-23) | Owner accepted Q1 to Q9 as recommended and decided four board conflicts. The schema is approved (`private.gift_marks`, `open_recipient_list`, `set_gift_mark`, `detach_wishlist`, a state check on `get_my_recipient`, attach and ideas after the draw). The list is at `/exchanges/[id]/recipient`: giver-only, after the reveal, while names are drawn or after the gift day; refused once the exchange is complete or cancelled. The recipient's name and items are never in the page the server sends, and the loading state has a neutral heading with no name. A device that has hidden the person shows "Hidden on this device" with Show, which goes to Reveal, and loads nothing. The hint on the list and the item sheet reads "Only you can see what you mark. {first} never will." (Reveal keeps "Only you can see this. {first} never will."). "Over budget" is a trailing badge on the row, one badge per row, in the order You got this, Over budget, Updated; the budget note is in range form. "Updated" means changed since you last opened the list. The no-list body reads "The budget is your best guide for now." (the board's reminder clause is dropped because nudges are refused after the draw). The revealed card on the exchange page has no Dismiss. After the draw a list can be attached only when nothing is attached, and "Remove wishlist…" is for personal lists only (ideas are removed item by item). Decided by Tobechukwu Olih. | GC-010, GC-013, GC-014, GC-015 |
| Account, export and delete (2026-12-06) | Owner answered Q1 to Q16, D1 to D3 and BC1 to BC6 (2026-12-05 and 2026-12-06). Deleting an account anonymises the profile and removes the login in one transaction, with a picker per organised exchange in the same sheet (this overrides the design's "choose a new organiser, then come back" flow). The data export is an emailed JSON attachment, not a download link, and includes the account email. The display name limit stays 50. No phone anywhere. Profile photos wait for slice 17. | GC-024, GC-025, GC-027, GC-028, GC-030 |
| Two domains (2026-12-09) | Decided by the owner. The main website `unwrap.ink` serves Landing, Log in, Sign up and Verify; the app is on `app.unwrap.ink`, including the public invite and share pages (`/i/*`, `/w/*`). After Verify the person lands on the app already signed in, with no second log-in (one shared session). A signed-out visitor to an app page goes to Log in on the main site. Log out and deleting an account return to Landing on the main site. Everyone signs in once more after launch (accepted). Sign-in stays the 6-digit email code. Hosting is Netlify. | GC-001, GC-002, GC-003, GC-004, GC-023, GC-024, GC-028 |

## What changed in v1.1

Version 1.1 folds in the UX architecture decisions: 28 stories are updated (18 participant, 10 organiser) and none are removed. Mobile-first web app. Every story marked **Updated in v1.1** carries a one-line note of what changed.

| Area | Decision | Stories |
| --- | --- | --- |
| Reminders | Automatic emails 24 hours before join-by (to people taking part with no wishlist) and, from 2026-11-09, at 9:00 am the day before the gift day in each person's time zone (to everyone taking part). Shown in Activity too. | GC-006, GC-007, GC-010, GC-011, GC-026 |
| Pair secrecy | Fix the pairs is a blind system re-match; the organiser only confirms and never sees a name | GC-017, GCO-007 |
| Re-match impossible | When the leaver and their giver had drawn each other, the organiser confirms a full re-draw (before the event only) | GC-017, GCO-011 |
| After the event | A giver who loses their person is given someone at random by the system; the organiser confirms, warned that one person will have two givers | GC-017, GCO-011 |
| Re-draw notice | Everyone gets the names-drawn email; people whose person changed get an added note that names nobody | GC-014, GCO-012 |
| Invite preview | Inviter + count only; faces and names appear after sign-in, on the same screen (updated 2026-11-18) | GC-002, GC-009 |
| Reveal privacy | "Hide again" hides the name on Reveal and the exchange page, per device | GC-013, GC-014 |
| Sign-up | Email only; phone added later in Settings | GC-003 (no change) |
| Profile setup | New invitees see it (the name step) between the code and joining (updated 2026-11-18); returning invitees skip it | GC-005, GC-006, GC-009 |
| Pending at draw | Request closes; shown on the requester's Home only | GC-006, GC-012 |
| Removed person | Neutral email: "You're no longer in {exchange}." | GCO-007, GC-029 |
| Only 2 left after the draw | Organiser chooses: invite more (joining reopens with a new join-by, event must be ahead, then a full re-draw) or cancel | GC-012, GC-017, GCO-007 |
| One list per exchange | Wishlist, ideas and kept items all show as "Your list for this exchange", with a source subline | GC-010, GC-011, GC-013, GC-015, GC-030 |
| Time zones | Every date and time shows in the viewer's own time zone | GC-013, GCO-002 |
| Event time | ~~The organiser sets an event time as well as a date~~ Replaced 2026-11-09: the gift day is a date only (see Decisions since v1.1) | GCO-002, GCO-004, GCO-010 |
| Never drawn, event passed | To draw, the organiser sets a new event date first; or cancels | GCO-015 |
| Completion | Organiser marks it complete after the event; otherwise it completes 7 days after the event | GCO-015 |
| Organiser not taking part | Same layout; Your part says "You're just organising" | GC-006, GC-013 |
| Hand over organising | In v1, instant, can't be declined; new organiser can pass it on; only people taking part are eligible; an organiser who wasn't taking part leaves | GCO-013, GCO-014, GC-028 |
| Desktop | Left sidebar for the four sections; personal action as a banner above page content | GC-006, GC-008 |

## Participant stories

Every signed-in user. Anyone can be a participant in one exchange and an organiser in another. Visitors (no account) only see landing, invite preview and shared wishlists.

| ID | Epic / Feature | As Participant, I want to… | v1.1 |
| --- | --- | --- | --- |
| GC-001 | Entry: Landing | Understand what Unwrap is before signing up |  |
| GC-002 | Entry: Invite preview | Preview an exchange I've been invited to without logging in | Updated |
| GC-003 | Authentication: Sign up | Create an account with just my first name and email | Updated |
| GC-004 | Authentication: Log in | Log back in with a one-time code |  |
| GC-005 | Onboarding: Profile setup | Set the name and photo people in my exchanges will see | Updated |
| GC-006 | Home | See what needs me across all my exchanges and wishlists | Updated |
| GC-007 | Activity | See a timeline of what happened in my exchanges | Updated |
| GC-008 | Exchanges: List | See every exchange I organise or belong to | Updated |
| GC-009 | Joining: Confirm | Confirm joining an exchange and see what I'm agreeing to | Updated |
| GC-010 | Joining: Attach wishlist | Pick one of my wishlists or add ideas now | Updated |
| GC-011 | Joining: You're in | See that I'm done and what happens next | Updated |
| GC-012 | Joining: Invite unavailable | Understand why an invite link doesn't work and what I can do | Updated |
| GC-013 | Exchange detail | See where an exchange stands and what I need to do | Updated |
| GC-014 | Draw & gifting: Reveal | Privately reveal who I'm buying for | Updated |
| GC-015 | Draw & gifting: Recipient's wishlist | Browse my recipient's wishlist, open items and privately mark what I've bought | Updated |
| GC-016 | Draw & gifting: Ask for a hint | Ask my recipient for a hint without revealing myself |  |
| GC-017 | Exchanges: Leave | Leave an exchange I joined | Updated |
| GC-018 | Wishlists: List | See all my wishlists and who can see each one |  |
| GC-019 | Wishlists: Create / edit list | Create or edit a wishlist and choose who can see it |  |
| GC-020 | Wishlists: Detail | View and maintain one list |  |
| GC-021 | Wishlists: Add / edit item | Add an item with a link, price and a note for my giver |  |
| GC-022 | Wishlists: Share | Share a wishlist outside an exchange |  |
| GC-023 | Wishlists: Shared view | Open a friend's shared wishlist without an account |  |
| GC-024 | Account: Profile | Edit how I appear to others |  |
| GC-025 | Account: Settings | Change my email | Updated 2026-11-03 |
| GC-026 | Account: Notifications | Choose how I'm told about each thing | Updated |
| GC-027 | Account: Privacy | See and control who sees my stuff |  |
| GC-028 | Account: Delete | Delete my account and understand the consequences | Updated |
| GC-029 | System: Unavailable & offline | Get a clear message when something is gone or I'm offline | Updated |
| GC-030 | Wishlists: Delete an attached list | Delete a wishlist that is attached to one or more exchanges | Updated |

## Entry and authentication

### GC-001 · Entry: Landing

**Updated 2026-12-09 (decided by the owner), two domains:** Landing is on the main website (`unwrap.ink`). Get started and Log in go to Sign up and Log in on the main site. A person who opens Landing on the app domain is sent to the main website.

**Updated 2026-11-04 (Tobechukwu Olih):** the Landing copy follows the design board, and the Content lines below are changed to match (full stop after "spreadsheet"; "Only you see who you got. Not even the organiser."). Slice 1 built it as a static page.

**As Participant, I want to** understand what Unwrap is before signing up, **so that** I can decide if it's worth an account.

#### Context

- A. Landing (logged out). Entry: direct URL, search, shared-wishlist footer, logged-out deep-link fallback.

#### In scope — Dev tasks

- Value proposition + 3-step how it works (start, share link, we draw).
- Trust cues: free, only you see your person, no passwords.
- Get started → GC-003; Log in → GC-004.

#### Edge cases — Non-standard scenarios

- Assets fail to load → offline banner; page is static and renders immediately.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

- Assumption: mobile-first web, not a native app.

#### Content

- "Secret Santa, without the spreadsheet."
- "Only you see who you got. Not even the organiser."

### GC-002 · Entry: Invite preview

**Updated 2026-12-09 (decided by the owner), two domains:** the public invite preview (`/i/[inviteToken]`) is on the app domain (`app.unwrap.ink`), not the main website. An invite link opened on the main website is sent to the same path on the app domain. Join exchange and "I already have an account" send a signed-out person to Sign up and Log in on the main website, with the invite carried (GC-003).

**Updated 2026-11-23 (decided by Tobechukwu Olih, slice 10 owner decision Q2, docs/tasks/slice-10.md):** when the names are drawn before the join-by day, the closed state says joining closed on the draw day, not on the join-by day (which would be in the future). An exchange that closed because the join-by moment passed is unchanged.

**Updated 2026-11-18 (decided by Tobechukwu Olih, join-one-screen):** this is now the one screen before joining (S10 Join exchange, boards Join-Exchange-guest and -default). Signed out it shows public data only: "{Inviter} invited you", the exchange, the joined count line, Budget, Join by, Names drawn, Gifts exchanged (was "Gift day"), "How it works" with three steps ("Add a wishlist, or a few ideas, so your giver has something to go on.", "On {day} we draw names. Only you see who you're buying for.", "Buy one gift within {budget} and bring it on {gift day}."), the privacy line and "{Organiser}, the organiser, can see your email address." under it. No faces, names or organiser note until signed in (the board's guest faces are not built). Buttons: Join exchange and "I already have an account". Signed in, the same screen adds the faces and "{first names} are in.", the organiser's note ("From {Organiser}") and "Joining as"; see GC-009.

**Updated 2026-11-13 (decided by Tobechukwu Olih, slice 5 owner decisions Q1 to Q14):** built as `/i/[inviteToken]`. The board lines replace the one-sentence explainer: "{Inviter} invited you", "{N} people have joined so far." (hidden at 0, where the board says "You'd be one of the first to join."; one person reads "1 person has joined so far."), and "How it works" with three steps. The count is active members other than the organiser (Q5). Join this exchange goes to Sign up when signed out (with the invite carried, GC-003), to the join confirmation when signed in, and to the exchange page for a member. A link that is wrong, reset, closed, cancelled or full shows Invite unavailable (GC-012) with status 200 and no search indexing (Q10). The page is `noindex`, sends no referrer, and its title is generic. Not in v1: "Open in browser" fallback, Switch account, QR. Manual-draw exchanges read "Names drawn" as the join-by moment until the preview returns the draw mode (open item, owner decision pending).

**Updated in v1.1:** the public preview shows a count of who has joined, not faces or names. Shows the event time.

**Updated 2026-11-09 (Tobechukwu Olih):** the gift day is a date only, with no gift time (board Entry-Invite: "Gift day Thu 24 Dec").

**As Participant, I want to** preview an exchange I've been invited to without logging in, **so that** I can trust the link and decide to join.

#### Context

- A. Invite preview (public). The most common entry point — a link dropped in a WhatsApp group, often opened in WhatsApp's in-app browser.
- B. Critical moment: must prove the invite is legit before asking for anything.
- C. Because the link can be forwarded to strangers, the public preview never shows who has joined. Faces and names first appear on the same screen once the person is signed in (GC-009; updated 2026-11-18).

#### In scope — Dev tasks

- Show inviter name + photo, exchange name, budget range (₦), join-by, gift day (date only), how many people have joined (count only), 3-line explainer.
- All dates and times show in the viewer's own time zone.
- Join exchange: not signed in → GC-003 (every participant needs an account; join resumes after); signed in → joins in place (GC-009); already a member → exchange detail (GC-013).
- Skeleton of inviter, title and dates while the link resolves.

#### Edge cases — Non-standard scenarios

- Invalid / expired / cancelled / closed link → Invite unavailable (GC-012).
- Link forwarded to a stranger → approval setting applies (GCO-003); the stranger sees only the inviter and a count.
- No one else has joined yet → show only the inviter, no count line.
- Signed in as the wrong account → Switch account: not in v1 (the join confirmation shows "Joining as {name}, {email}").
- Joining reopened after the draw (GCO-007, only 2 left) → the preview works again until the new join-by.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

- Risk (High): sign-up wall kills joins — preview must come before any account step.
- Risk (High): in-app browser breakage — provide "Open in browser" fallback; resume join after login.
- Risk (Med): a count alone is weaker proof than faces; the inviter's name and photo carry the trust.

#### Content

- "Amaka Obi invited you"
- "{N} people have joined so far." (board; replaces "{N} people have joined")
- "How it works": "Join and add a wishlist so your giver has ideas." / "On {day} we draw names for everyone." / "You find out who you are buying for. Only you." (boards Entry-Invite-*; replaces the one-sentence explainer, 2026-11-13)

### GC-003 · Authentication: Sign up

**Updated 2026-12-09 (decided by the owner), two domains:** Sign up and Verify are on the main website. After the code is accepted the person lands on the app domain (Profile setup, keeping `next`) already signed in, with no second log-in. An invite sign-up still joins automatically on the app domain.

**Updated 2026-11-13 (decided by Tobechukwu Olih, slice 5 owner decisions Q1 to Q14):** when an invite is pending, Sign up, Log in and Verify show "You're joining {exchange}" above the title (the banner comes only from an exact `/i/<token>` or `/i/<token>/join` next, never from other paths). After Verify with an invite pending the person goes straight to the join confirmation and skips Profile setup (Q1): joining sets `onboarded_at` and keeps the name typed at sign-up; "Not now" goes to Home, which then shows Profile setup. A Landing sign-up still reaches Profile setup. Verify shows the banner when the verify cookie holds the invite (not when only the localStorage backup restores it; open item).

**Updated in v1.1:** sign-up stays email only. Invitees skip Profile setup. Returning to the page after fetching the code must resume, not restart.

**Updated 2026-11-03 (Tobechukwu Olih):** no phone number can be added later; phone login is not in v1.

**Updated 2026-11-04 (Tobechukwu Olih), slice 1:**
- **Existing account.** Continue first asks the server whether the address has a confirmed account (a server-only check; owner decision 2026-11-04). Only a confirmed account gets "There's already an account with this email.": Sign up then asks for a log-in code with sign-ups off, so a real log-in code (E02) has already been sent, and "Log in with this email" goes straight to Verify for that code. Account enumeration is accepted. The server check itself can tell, silently and without a limit, whether an address has a confirmed account; accepted until launch and closed before launch by Turnstile and a per-IP rate limit (progress item 29; owner decision 2026-11-04).
- **Abandoned sign-ups.** An address that started sign-up but never verified continues as a sign-up: it gets the sign-up code (E01) and Verify, then Profile setup. The name it first signed up with is kept (Supabase does not replace it), and Profile setup lets the person change it. If the server cannot check, Sign up falls back to the log-in-code check, which shows "Account exists" for an abandoned sign-up too. Either way the destination after Verify is decided from the verified user: a first confirmation always goes to Profile setup (GC-005), even from Log in, keeping the deep link.
- **Verify.** There is no Verify button (the designs show none). The resend countdown is 60 seconds (also shown as the wrong-code state's resend, once the 60 seconds are up). The saved state is a 30-minute httpOnly cookie plus a localStorage backup that is removed when stale and on Log out.
- **Name.** First name: at most 50 characters; longer or emoji-heavy names are cut safely (whole characters, counted in code points).

**As Participant, I want to** create an account with just my first name and email, **so that** I can join or start an exchange in under a minute.

#### Context

- A. Sign up → Verify code. Passwordless one-time code only (works inside in-app browsers). No Google or other social sign-in.
- B. Entry: Landing "Get started", Invite preview "Join" (carries invite context), Log in "Create an account".

#### In scope — Dev tasks

- Fields: first name, email.
- Invite context banner when arriving from Invite preview ("You're joining Cousins' Christmas 2026").
- Continue emails a 6-digit code, valid for 10 minutes. The email carries the code only, with no link. Auto-submit when all digits are in; resend after cooldown; change email.
- Verify code keeps its state (email, invite context, cooldown) when the person leaves for their email app and comes back, including inside WhatsApp's in-app browser. If the page reloads, it reopens on Verify code for the same email, not on Sign up.
- On verify: invite pending → a new account goes to Profile setup (GC-005) and then joins automatically; a returning person joins automatically (GC-009; updated 2026-11-18); new user with no invite → GC-005; else Home or original deep link.
- Phone numbers and SMS login: not in v1 (decided 2026-11-03).

#### Edge cases — Non-standard scenarios

- Account already exists → route to Log in.
- Wrong / expired code; too many attempts; send rate-limited.
- Code email opened in a different app or browser than the webview → there's no link to follow; the code is typed where sign-up started, so the session completes there.
- In-app browser discards the page while the person is in their email app → reopen on Verify code with the email kept; the code already sent still works.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

- Dependency: email code delivery.
- Risk (High): leaving the in-app browser to fetch the code loses the session.

#### Content

- "No password needed."
- "It checks automatically once all 6 digits are in."

### GC-004 · Authentication: Log in

**Updated 2026-12-09 (decided by the owner), two domains:** Log in and Verify are on the main website. After the code is accepted the person lands on the app domain, on `next` or Home, already signed in. A signed-out visitor to any app page is sent here; `next` stays a path on the app and never another site.

**Updated 2026-11-03 (Tobechukwu Olih):** email code only; phone login and SMS are not in v1.

**Updated 2026-11-04 (Tobechukwu Olih), slice 1:** Log in never creates an account (the code is requested with sign-ups off), so an unknown address shows "We couldn't find an account with this email." with "Create an account with this email" (it carries the address to Sign up, not in the URL) and "Try a different email". A code that is refused for too many requests shows the same alert as Sign up. After Verify: a returning person goes to `next` or Home; a first confirmation (an abandoned sign-up) goes to Profile setup. A signed-in person opening Log in goes to `next` or Home.

**As Participant, I want to** log back in with a one-time code, **so that** I can get back to my exchanges and lists.

#### Context

- A. Log in → Verify code. One-time code only; no Google sign-in. Entry: Landing, Invite preview, Sign up "Log in", session expired.

#### In scope — Dev tasks

- Email field; Send code → Verify code.
- The 6-digit code goes by email (code only, no link).
- Phone login and SMS codes: not in v1.
- Invite context banner when relevant.
- After verify: invite pending → joins automatically (GC-009; updated 2026-11-18), else Home or original deep link.

#### Edge cases — Non-standard scenarios

- No account found → Sign up.
- Rate-limited; offline.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

- Dependency: same email code service as GC-003.

#### Content

- "Welcome back"

### GC-005 · Onboarding: Profile setup

**Updated in v1.1:** shown only to new users who didn't arrive from an invite. Invitees are prompted to add a photo later.

**Updated 2026-11-04 (Tobechukwu Olih), slice 1:** Profile setup is name only for now: the photo control and its upload states move to slice 17, and everyone sees initials until then. The display name is limited to 50 characters, enforced in the database as well. Continue opens `next` if there is one (a deep link kept through sign-up), otherwise Home.

**As Participant, I want to** set the name and photo people in my exchanges will see, **so that** my group recognises me.

#### Context

- A. Profile setup — first sign-in only, and only when the person did not arrive from an invite (Landing "Get started", Log in "Create an account").
- B. Invitees skip this step to keep the join short. Their sign-up first name is their display name, and they see initials until they add a photo.

#### In scope — Dev tasks

- Display name (prefilled from sign-up); optional photo with local preview + upload progress.
- No photo → initials avatar.
- Continue → Home (new-user state).
- Photo prompt for anyone with no photo (invitees and people who skipped it): a dismissible line on Home and in Your part on exchange detail, linking to Profile (GC-024). Dismissed → not shown again.

#### Edge cases — Non-standard scenarios

- Upload failed / file too large → keep name, allow retry or skip.
- Very long or emoji-only names → truncate safely.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

- Assumption: first + last name encouraged for big groups, not required.
- Risk (Low): invitees known only by first name can be ambiguous in large groups; the photo prompt mitigates.

#### Content

- "How should people see you?"
- Photo prompt: "Add a photo so your group knows it's you."

## Home, Activity and Exchanges

### GC-006 · Home

**Updated 2026-12-09 (decided by the owner, docs/tasks/GC-006.md):** every Home state on the boards is built except two. (1) A returning person is greeted "Good morning/afternoon/evening, {name}." in their own time zone; the first-time state keeps "Welcome, {name}." The cutoffs (morning to 11:59, afternoon to 17:59, evening from 18:00) are the planner's default, not the owner's, and the morning/afternoon lines wait in docs/copy-pending.md. (2) "All caught up" uses the board wording the owner approved, and names the soonest next date of any kind (gifts, names drawn, joining closes); with no upcoming date it says "Nothing needs you right now." alone. (3) "See all" always shows on both sections, with no cap. (4) The mobile tray shrinks to its button while scrolling, on Home, Exchanges and the exchange page alike. (5) The "+N more need you" line is plain text, not a link. (6) Row sub-lines follow the boards, with a trailing date ("Gifts 19 Dec", "Draw 27 Nov"). (7) The photo prompt is deferred to slice 17 (photos are not built, decision 2026-12-06). (8) The signed-out board is dropped: a signed-out visitor now goes to Log in on the main website (two-domain decision, 2026-12-09). **Conflict recorded, not resolved:** the story says the organiser block's "Needs you by {date}" uses the join-by date; the board and the shared readiness block use the draw day. They are the same day when names are drawn at join-by, so Home keeps the board and the shared block. The owner should choose. After a nudge from Home the block reads "You nudged {names} just now." with "See who's in".

**Updated 2026-12-09 (owner, states 9 and 10):** (9) With exchanges and no wishlists, Your wishlists reads "No wishlists yet." with a dismissible card "Add a wishlist so your group knows what to get you." and the link "New wishlist" (to Wishlists). (10) With only past exchanges and no request, Your exchanges reads "No active exchanges right now." and lists every past exchange ("Complete. Gifts were exchanged on {date}.", with faces of the people in it, names only), then a dismissible card "Ready for another round?" with "Start an exchange". That state shows no "All caught up." panel. A dismissed card stays hidden on that device. Past exchanges appear on Home in no other case.

**Noted 2026-12-09 (builder, from tester T1-3; owner to confirm):** the board's error state shows the organiser block and an action card, but both are worked out from the exchanges read, so when that read fails Home shows only the "We couldn't load your exchanges" message and the Your wishlists section. Either the owner confirms this, or the board wording changes. Logged as progress item 184.

**Updated 2026-11-22 (decided by Tobechukwu Olih, slice 10 owner decisions Q1 to Q12, docs/tasks/slice-10.md):** the action card for an unrevealed draw is built on the exchange page and the Exchanges rows (Q4); Home itself is still not built (open item 56). A join request the draw closed shows on Exchanges as "Names were drawn before {first} could let you in." with Dismiss (Q5; `join_requests.status = closed` is written only by the draw). The all-ready alert with Run draw is still deferred (no board found, open item 108).

**Updated 2026-11-15 (decided by Tobechukwu Olih, owner decisions 2026-11-14 Q1–Q18):** slice 6 does not build the pending and closed join-request rows on Home (open item 56). A person's own pending request shows as a row on Exchanges instead (GC-008, Q7); the closed-by-draw row and Dismiss come with slice 10.

**Updated in v1.1:** adds pending and closed join-request states, the photo prompt, reminder copy, the organiser-only case and the desktop banner.

**Updated 2026-11-04 (Tobechukwu Olih), slice 1:** only the new-user (first-time) state is built: the date line in the viewer's own time zone, "Welcome, {name}.", the three steps with Start an exchange and Make a wishlist, and the invite line. Those two buttons link to routes later slices build. The other states arrive with the slices that create the data.

**As Participant, I want to** see what needs me across all my exchanges and wishlists, **so that** I know my next action and next date at a glance.

#### Context

- A. Home. Entry: after sign-in, Home tab, app open.
- B. Hierarchy: Needs you first (own action in the bottom tray on mobile, a banner above the page content on desktop; organiser blocks at top), then exchanges, then wishlists.
- C. Navigation: bottom tabs on mobile; a left sidebar with Home, Exchanges, Wishlists and Activity on desktop. Activity's unread badge shows in both.

#### In scope — Dev tasks

- Action tray (mobile) / banner (desktop) shows the single most urgent personal action (soonest deadline; an unrevealed draw, or a changed person after a re-draw, counts as due today) + "+N more need you". The mobile tray shrinks to its button while scrolling.
- Up to two organiser blocks (see GCO-006), then "See all". A block for an exchange with join requests says "Needs you now", "{Name} wants to join." / "{N} people want to join.", who is waiting and until when people can join, with Review request / Review {N} requests → Participants.
- The organiser block's "Needs you by {date}" uses the join-by date.
- Your exchanges (status, next date); Your wishlists (who-can-see icon, "{N} items · updated {date}").
- Join request pending (approval on): a row in Your exchanges, "Request sent. Waiting for {organiser} to let you in." No action.
- Join request closed by the draw: the same row becomes "Names were drawn before {organiser} could let you in." with Dismiss. No email is sent.
- An organiser who isn't taking part sees their exchanges with organiser blocks only; no personal action is created for them.
- Photo prompt (GC-005) for anyone with no photo, below the action area, dismissible.
- States: new user (how it works as three numbered steps + Start exchange / Make a wishlist); all caught up (block naming the next date); loading skeleton (slow line after 8s); error (section retry); offline banner (GC-029).
- All dates and times show in the viewer's own time zone.

#### Edge cases — Non-standard scenarios

- Many exchanges needing action at once → one in tray, rest counted.
- Browser notifications blocked → not applicable in v1 (no web push).
- "All caught up" names the next date. It may say an email reminder comes the day before join-by or the event (GC-026), only if that reminder type is on.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

- No web push in v1. Reminders go by email and the Activity feed.

#### Content

- "Needs you now"
- "All caught up. Nothing needs you right now."
- "Request sent. Waiting for {organiser} to let you in."
- "Names were drawn before {organiser} could let you in."

### GC-007 · Activity

**Updated 2026-11-22 (decided by Tobechukwu Olih, slice 10 owner decisions Q1 to Q12, docs/tasks/slice-10.md):** the "Names are drawn" event is built (Q6): it goes to everyone taking part, whatever their email setting, names nobody and links to Reveal. The re-draw and changed-person events wait for slice 14.

**Updated 2026-11-15 (decided by Tobechukwu Olih, owner decisions 2026-11-14 Q1–Q18):** built as `/activity` (S09) with the two events slice 6 writes, both for the organiser only: "{Name} joined {exchange}." (second line: the time) and "{Name} asked to join {exchange}." (second line: "{time} · Approve or decline"). Approve, decline and remove write no event (Q11), and no event names a giver and a recipient. Rows are grouped by day in the viewer's own zone ("Today", "Yesterday", "Thu 29 Oct"); an unread dot comes with a hidden "Unread" label. The top line reads "{n} unread" or "No unread activity". Mark all as read is the only thing that marks events read (Q12): opening a row goes to the exchange page and marks nothing. Thirty rows load first, then "Load older activity". Empty state "You're all caught up." / "When something happens in your exchanges, it'll show here."; error "We couldn't load your activity. Nothing you've done is lost."; offline disables Mark all as read and Load older. The Activity tab shows the unread count on every signed-in page ("9+" above nine, and the link's name says the same, "Activity, 9+ unread"); a count that can't be read shows no badge. The badge updates when a page loads, not live (not built). "Choose which emails you get" waits for slice 7.

**Updated in v1.1:** adds event types for reminders, re-draws, changed people, hand-over and reopened joining.

**As Participant, I want to** see a timeline of what happened in my exchanges, **so that** I can catch up and act on changes.

#### Context

- A. Activity — 4th tab on mobile, 4th sidebar item on desktop (unread badge shows in every screen).

#### In scope — Dev tasks

- Grouped by day. v1 event types:
  - Names drawn (everyone taking part, links to Reveal).
  - Names drawn again (everyone taking part, links to Reveal; "Your person has changed" added only for those whose person changed).
  - Your person has changed after a blind re-match or assignment (only the giver affected, links to Reveal).
  - Someone joined / asked to join (organiser, links to Participants).
  - Dates changed (everyone but the organiser).
  - Join-by reminder (people taking part with no wishlist, 24 hours before join-by).
  - Event reminder (everyone taking part, at 9:00 am the day before the gift day in each person's time zone; updated 2026-11-09, Tobechukwu Olih).
  - Joining reopened (everyone taking part, GCO-007).
  - You're now the organiser (new organiser, GCO-014); {name} is now the organiser (everyone else).
  - Exchange complete (GCO-015).
- Unread markers; Mark all as read; tap → destination screen; link to notification preferences (GC-026).
- Never shows a recipient's name, and never says whose person changed except to that person.
- Hint requests: not in v1 (GC-016).

#### Edge cases — Non-standard scenarios

- Target deleted → Not available (GC-029).
- Removed from an exchange → its events stay, but tapping them opens "You're no longer in {exchange}" (GC-029).
- Load failed → retry; older items paginated.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

- Only the database writes events; you read and mark only your own; no event says who gives to whom.

#### Content

- Empty: "You're all caught up." / "When something happens in your exchanges, it'll show here."

### GC-008 · Exchanges: List

**Updated 2026-12-09 (decided by the owner, docs/tasks/GC-006.md):** the pending-request row now reads "Request sent. Waiting for {organiser first name} to let you in.", matching GC-006, on both Exchanges and Home. This replaces the shorter wording in the 2026-11-15 note below and in Content.

**Updated 2026-11-15 (decided by Tobechukwu Olih, owner decisions 2026-11-14 Q1–Q18):** a request the person has sent and the organiser has not decided shows as a row "{Exchange}" / "Request sent. Waiting for {organiser first name}.", with the exchange tag and no link (nothing to open yet; no email or Home promise, Q6). When the organiser declines, the row goes without a message (Q8). An organiser with people waiting sees the "Needs you now" request block first, which wins over "Only you so far" for the same exchange (Q17); at most two blocks show. Home rows for requests (open item 56) and the closed-by-draw row with Dismiss (slice 10) are not built.

**Updated 2026-11-13 (decided by Tobechukwu Olih, slice 5 owner decisions Q1 to Q14):** Exchanges lists joined exchanges as well as the ones the person organises (slice 5). Member rows: "You joined today. Names are drawn {date}." (board Exchanges-joined); a person who joined earlier reads "You're in. Names are drawn {date}."; organiser-draws exchanges say "Names are drawn when the organiser is ready." (members) or "You draw names when you're ready." (organiser). An organiser's row with people in reads "You created this. {N} people in. Names are drawn {date}." and, when only organising, "You're just organising. {N} people in. Names are drawn {date}."; this replaces the slice 4 line "{N} people in." until readiness counts arrive with slice 8. Pending, request and closed-request rows stay with slices 6 to 10.

**Updated 2026-11-09 (Tobechukwu Olih):** until slice 6 the load error reads "We couldn't load your exchanges. Your wishlists still work.". Each exchange has a tint (clay, peach, sand or mint): the one the organiser uses least among their live exchanges, ties broken at random, and it never changes. Slice 4 lists the exchanges the person started; joined, pending and closed-request rows arrive with slices 5 to 10.

**Updated in v1.1:** desktop personal action is a banner; pending and closed requests show as rows; organiser-only exchanges are marked.

**As Participant, I want to** see every exchange I organise or belong to, **so that** I can find a specific one fast.

#### Context

- A. Exchanges. Entry: Exchanges tab (mobile) or sidebar (desktop), Home "See all".

#### In scope — Dev tasks

- List rows: name, one written sentence of status/next date, faces on the right.
- Exchanges I created are marked in the subtext ("You created this."). Exchanges I organise but don't take part in say "You're just organising."
- Active / Past switch (labels only, no counts).
- Start exchange at the end of the list → GCO-001. Primary style, unless an organiser block above already shows a primary button; then secondary.
- Organiser blocks show join requests: "{Name} wants to join." + "Approve or decline {first name}'s request. People can join until {date}." / "{N} people want to join." + "{A, B and C} are waiting for you to approve or decline them. …", with Review request / Review {N} requests → Participants.
- One personal action: an unrevealed draw or a changed person ("Needs you now", Reveal who you got), otherwise an exchange you joined today without a wishlist ("You're in" / "{exchange}: you've joined." / "Names are drawn {date}. Add a wishlist so your giver knows what you'd like." / Add a wishlist). Pinned above the tab bar on mobile, a banner above the list on desktop. The joined row reads "You joined today. Names are drawn {date}."
- Pending request row: "Request sent. Waiting for {organiser} to let you in." Closed request row: "Names were drawn before {organiser} could let you in." Both sit in Active until dismissed.
- States: first time (how it works + Start exchange); empty; past empty (quiet note, no CTA); loading; error; offline; joined success.

#### Edge cases — Non-standard scenarios

- Deleted exchange opened from a stale link → "This exchange isn't available to you".
- Removed from an exchange → it leaves the list; a stale link shows "You're no longer in {exchange}" (GC-029).
- Organiser hands over without taking part (GCO-014) → the exchange leaves their list.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

- Exchanges uses an Active/Past switch on its own screen; past exchanges elsewhere are a text link.
- Pronouns: use the person's name or "they" — we don't know anyone's pronouns.

#### Content

- "You're in. Church choir Kris Kringle: you've joined."
- "You're just organising."

## Joining

### GC-009 · Joining: Confirm

**Updated 2026-11-18 (decided by Tobechukwu Olih, join-one-screen):** there is no separate confirmation screen. Signed in, `/i/[inviteToken]` shows the faces and "{first names} are in." (up to five, then "and N others"; "Only {Organiser} so far. You'd be one of the first to join." when alone), the organiser's note in a quiet card, How it works, the privacy line with the organiser-email line, and "Joining as {name}, {email}"; Join exchange (or Ask to join on an approval exchange, with its approval line) and "Not now" act in place. "What you're agreeing to" is gone; How it works carries its three lines. The date row is "Gifts exchanged". After sign-up or log-in from an invite, `/i/[inviteToken]/join` joins the person automatically (or sends their request) only within 30 minutes of a sign-in that started from the invite (the intent is not single-use; joining again does nothing extra and a second request is refused, owner decision 103); any other visit to it goes to the invite screen. New people see Profile setup between the code and joining. If the invite is no longer joinable they see the existing unavailable or ask screen instead. Busy, error ("We couldn't add you to '{exchange}'. Nothing has changed, so you can try again.") and offline states are as before.

**Updated 2026-11-15 (decided by Tobechukwu Olih, owner decisions 2026-11-14 Q1–Q18):** on an exchange that needs approval the same confirmation shows, with Ask to join instead of Join exchange and "{Organiser} approves everyone who joins, so this sends a request. Nobody else is told." `join_exchange` still refuses these exchanges; only the explicit Ask to join sends a request (Q3), and it sets Profile setup as done like Join (Q10). The next screen is "Waiting for {Organiser}" / "{Organiser} has your request and decides." with the join-by row and **Go to Exchanges** (to Exchanges, not Home); it makes no email or Home promise (Q6). Ask to join is limited to 20 requests an hour per person (Q9).

**Updated 2026-11-16 (decided by Tobechukwu Olih):** "What you're agreeing to" gains a last bullet: "{Organiser}, the organiser, can see your email address." (Part 1 board Joining-Confirm-*).

**Updated 2026-11-13 (decided by Tobechukwu Olih, slice 5 owner decisions Q1 to Q14):** built as `/i/[inviteToken]/join`. Shows what you're agreeing to, the organiser, faces and names of people already in, budget, join-by, names-drawn moment (or "When {first name} is ready" for organiser-draws), gift day, the organiser's note, and "Joining as {name}" with the person's own email only. Only `join_exchange(token)` creates a membership: one active membership per person, idempotent, the 100-person limit counts every active row including the organiser (Q5), a person who left can rejoin, a removed person is refused, and an approval-required exchange admits nobody directly until slice 6 (Q2). Join exchange goes to the attach page (`/exchanges/[id]/list?from=join`); a refusal re-renders as Invite unavailable; a failed attempt keeps everything and offers Try again. A person without Profile setup may join (Q1). Not now goes to Home.

**Updated in v1.1:** first screen to show faces and names. Invitees arrive here straight from Verify code.

**As Participant, I want to** confirm joining an exchange and see what I'm agreeing to, **so that** I join with the right account and know the rules.

#### Context

- A. Join exchange (the one invite screen, signed in). Entry: the invite link; or straight after Verify code (and Profile setup for a new account) with a pending invite, where the join happens automatically (updated 2026-11-18).

#### In scope — Dev tasks

- Show exchange, organiser, participant faces and names (shown only when signed in, not on the public preview), budget (₦), join-by, draw date and time, gift day (date only; updated 2026-11-09, Tobechukwu Olih), organiser's note, signed-in account. All in the viewer's own time zone.
- Join exchange → GC-010; Not now. (Switch account: not in v1.)
- If the organiser approves joins → request sent, user lands on Home with the pending row (GC-006).

#### Edge cases — Non-standard scenarios

- Already a member → exchange detail.
- Exchange closed, full (100 people) or already drawn → GC-012 (unless joining was reopened, GCO-007). (100-person limit decided 2026-11-03 by Tobechukwu Olih.)
- Someone who left before → can join again under the normal rules. Someone the organiser removed → can ask again; it always becomes a join request the organiser approves, even when approval is off (decided 2026-11-03 by Tobechukwu Olih).
- Same person invited twice (two identifiers).

#### RAIDS — Risks, Assumptions, Issues, Dependencies

- Dependency: GCO-003 approval setting.

#### Content

- "How it works" (replaces "What you're agreeing to", 2026-11-18)
- "Joining as Ifeoma Nwosu"

### GC-010 · Joining: Attach wishlist

**Updated 2026-12-16:** the wishlist picker shows an over-budget item count in each row's hint (e.g. "6 items · updated Sat 31 Oct · 2 items over budget") when items exceed the exchange budget max. The exchange detail "Your part" row shows an urgent chip below the row ("N item(s) over budget") when the attached list has items over budget; the chip does not appear when there is no budget or the count is zero.

**Updated 2026-11-23 (decided by Tobechukwu Olih, slice 11 owner decisions Q1 to Q9, docs/tasks/slice-11.md):** after the draw a list can be attached, or ideas started, only when nothing is attached; an ideas list with no items counts as nothing. If a list is already attached the app refreshes the page without explaining. The attach page has no Skip, and no "Choose a wishlist instead" on an ideas list. "Remove wishlist…" appears only for a personal list that is attached; an ideas list is emptied item by item (Q7) and a list kept from a deleted wishlist cannot be removed. Removing keeps the list and the giver's got-it marks, and Undo brings both back. The exchange page's list row now links to this page.

**Updated 2026-11-13 (decided by Tobechukwu Olih, slice 5 owner decisions Q1 to Q14):** built as `/exchanges/[id]/list` (S11). Skip for now shows only when reached from Join (`?from=join`, Q11); from the exchange page the page has Back and no Skip. Choose a wishlist opens a picker ("Use this wishlist"); Add items instead makes an ideas list for this exchange (add, edit, remove with Undo, names in single quotes, Q9). A chosen wishlist replaces the ideas; the ideas are kept and return when the person switches back. Ideas never appear in My wishlists, cannot be shared and cannot be attached elsewhere. Nobody sees whether another person has added a list. A failed attach shows "We couldn't attach '{name}'. Nothing has changed, so you can try again." with Try again. After the draw (slice 11) and deleting an attached list (slice 16) are out of this slice. Toasts "Wishlist attached. Your giver will see it after the draw." and "Your list is ready. Your giver will see it after the draw." show on the exchange page.

**Updated in v1.1:** whatever is attached shows as one "Your list for this exchange" with a source subline. Skip for now is backed by the join-by reminder email.

**Updated 2026-11-09 (Tobechukwu Olih):** the organiser's own list is its own page, S49, entered from S14 › Your part. Boards Org-List-* and Exchange-Detail-oattached / -oideas. It works as below, with no Skip: Back leaves without a list. See GCO-004.

**As Participant, I want to** pick one of my wishlists or add ideas now, **so that** my giver knows what I'd like.

#### Context

- A. Attach wishlist. Entry: Join confirmation, exchange detail (including the organiser's own), Exchanges list "only you" block, Home action.
- B. A wishlist can also be added after the draw if none was attached, and an attached one can be removed.
- C. Two ways in: "Choose a wishlist" (primary) and "Add items instead" (secondary). Add items instead adds ideas one at a time, just for this exchange; they are never added to my Wishlists.
- D. One concept for people: "Your list for this exchange". It can come from three sources, named in a subline in Your part and on You're in:
  - Attached wishlist: "From '{wishlist name}'. Changes when you edit that list."
  - Ideas: "Only for this exchange."
  - Kept from a deleted list (GC-030): "Kept from a list you deleted. It can't be changed now."

#### In scope — Dev tasks

- Show the exchange budget as a price guide; the picker lists my wishlists (name, "{N} items · updated {date}").
- Choose a wishlist (primary; opens a picker sheet with "Use this wishlist") / Add items instead (secondary) / Skip for now (not after the draw). Skipping means a join-by reminder email goes 24 hours before join-by, if that type is on (GC-026).
- Add items instead → "Add an item", the same fields as a wishlist item (GC-021): "Only the person who draws your name will see it. It won't be added to your wishlists." → "Your list for this exchange (n) · Only for this exchange" with Done / Add another item, toast "Added '…'." with Undo. Tap an idea to edit it; a bin at the end of its row removes it ("Removed '…'." with Undo).
- Ideas count as my list in this exchange only while there is at least one; my giver sees them like any attached list.
- Ideas never show in my Wishlists, can't be shared by link and can't be attached to another exchange.
- Your part (exchange detail) shows "Your list for this exchange" with its source subline and item count: "{N} items. Your giver will see them after the draw." before the draw, "{N} items. Only your giver can see them." after. After the draw the row opens Attach wishlist.
- Say that the list picked is visible only to my giver, after the draw — not to everyone in the exchange.
- After the draw, with nothing attached: Your part shows "Add your wishlist / Your giver has nothing to go on yet." The attach page says "Your giver will see the list you pick as soon as you attach it.", has no Skip, and shows "Wishlist attached. Your giver can see it now." on that page; Done returns to the exchange page
- After the draw, with a list attached: "Remove wishlist…" → "Remove your wishlist from {exchange}? Your giver won't see it any more. The list stays in your Wishlists, and you can attach it again later." → toast "Wishlist removed from {exchange}." with Undo. To change lists after the draw, remove then add.

#### Edge cases — Non-standard scenarios

- No wishlists → "Choose a wishlist" is unavailable, with the reason: "You don't have any wishlists yet, so add a few items instead."
- Ideas added, then a wishlist chosen before the draw → the wishlist replaces the ideas (kept hidden; Add items instead brings them back).
- After the draw, ideas can be added only if nothing else is attached; removing the last idea leaves me with no list here.
- List deleted meanwhile; attach failed → retry.
- A Private list attached → it stays Private; only my giver in this exchange can see it, after the draw.
- After the draw, a list kept from a deleted wishlist (GC-030) can't be removed or replaced.
- Removing keeps my giver's got-it marks; Undo brings the list back with them. Nobody is told.
- Full re-draw (GCO-011) → my list stays attached; my new giver sees it.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

- Risk (High): empty or vague wishlists bring back guessing.

#### Content

- "Tell your giver what you'd like"
- "Your list for this exchange"

### GC-011 · Joining: You're in

**Updated 2026-12-16:** the You're in page shows an urgent chip below the list row when the attached list has items over budget; the chip is omitted when the count is zero or there is no budget.

**Updated 2026-11-13 (decided by Tobechukwu Olih, slice 5 owner decisions Q1 to Q14):** built as `/exchanges/[id]/joined` (S12). Shows "You're in", the timeline (names drawn, gift day), the list status with its source line, "There's nothing else to do until names are drawn.", Go to exchange and Close. Left out until the features exist: the notification and email promises (slices 7 and 12, Q8), "Share the invite link" (the token stays organiser-only, Q7) and the "You're in" action card (slice 10, Q12). A skipped list reads "No list yet" and "Add one before {day}."; the email sentence is omitted.

**Updated in v1.1:** names the list as "Your list for this exchange" and can mention reminder emails.

**As Participant, I want to** see that I'm done and what happens next, **so that** I know there's nothing to do until the draw.

#### Context

- A. You're in. Entry: Attach wishlist success or skip.

#### In scope — Dev tasks

- Timeline: names drawn → event day and time (viewer's time zone); list status ("Your list for this exchange" with its source subline, or missing; editable until the draw); how I'll be notified.
- How I'll be notified: an email when names are drawn, plus reminder emails the day before join-by (only if I have no list) and the day before the event, for each type that's on (GC-026).
- Go to exchange; Share the invite link (if allowed) — pinned to the bottom on mobile.
- Close (×) goes to the exchange.

#### Edge cases — Non-standard scenarios

- Wishlist skipped → "Add one before {join-by}. We'll email you the day before." (only if the join-by reminder type is on).
- Reminder types turned off → no reminder promise is shown.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

*None noted.*

#### Content

- "There's nothing else to do until names are drawn."

### GC-012 · Joining: Invite unavailable

**Updated 2026-11-17 (decided by Tobechukwu Olih, slice 7 owner decisions Q1–Q12, docs/tasks/slice-7.md):** when a person asks to join, the organiser gets "{name} wants to join {exchange}" (E08) with a Review request link to Participants, unless they turned off "Someone joins". When the organiser approves, the person gets "You're in {exchange}" (E09), always. Neither email says anything about the draw, a pair or a reservation.

**Updated 2026-11-15 (decided by Tobechukwu Olih, owner decisions 2026-11-14 Q1–Q18):** Ask to join is built. After the join-by moment the closed state reads "{Organiser} closed joining for '{exchange}' on {day}." and "You can still ask to be let in. {Organiser} decides." with Ask to join, until the gift day, the draw, a cancellation or 100 people (Q4). A signed-out visitor goes through Sign up or Log in and returns to the request. A removed person who opens the link never joins directly: "You can't join '{exchange}' with this link. You can ask to be let in. {Organiser} decides.", with no names of anyone in the exchange (Q5). A second Ask shows "You've already asked" / "Your request to join '{exchange}' is waiting for {Organiser}." A failed send shows "We couldn't send your request. Nothing was sent, so you can try again." with Try again; offline disables Ask to join. A declined person may ask again (Q8).

**Updated 2026-11-13 (decided by Tobechukwu Olih, slice 5 owner decisions Q1 to Q14):** built as the Invite unavailable state on `/i/[inviteToken]` and `/join` (S13): "This invite can't be used" with a reason line for a wrong or reset link, closed joining ("{Organiser} closed joining for '{exchange}' on {day}."), cancelled, full (100 people), approval-required (neutral line, Q2) and removed; "Go to Unwrap" goes to Home when signed in. "You can still ask to be let in" and Ask to join arrive with slice 6. The status is 200 and the page is not indexed (Q10). Reasons are read from the public preview only, so no private data is shown.

**Updated in v1.1:** joining can reopen after the draw in one case (only 2 left); a request still waiting at the draw closes and shows on the requester's Home.

**As Participant, I want to** understand why an invite link doesn't work and what I can do, **so that** I'm not left stuck.

#### Context

- A. Invite unavailable. Entry: Invite preview or Join confirmation with an invalid, expired, cancelled or closed invite.

#### In scope — Dev tasks

- Plain reason (link incorrect, expired, exchange cancelled, joining closed) with who closed it and when.
- Joining closed → Ask to join (organiser decides, see GCO-007); otherwise Go to Unwrap.
- Names already drawn → no Ask to join: "Names for {exchange} have already been drawn." The organiser is not notified.

#### Edge cases — Non-standard scenarios

- Join after join-by → request only.
- Join after the draw → not possible, not even as a request, except when the organiser reopens joining because only 2 people are left (GCO-007). Then the invite works again until the new join-by, and everyone is re-drawn after.
- Someone already in just sees their exchange.
- Request still waiting when names are drawn → it closes and can no longer be approved. The requester sees "Names were drawn before {organiser} could let you in." on Home only (GC-006); no email.
- Request already sent → show pending.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

- Late joins after the draw are blocked, so no late-joiner draw is needed. The one exception (reopened joining) always ends in a full re-draw.

#### Content

- "This invite can't be used"
- "You can still ask to be let in. {Organiser} decides."

## Exchange detail

### GC-013 · Exchange detail

**Updated 2026-11-23 (decided by Tobechukwu Olih, slice 11 owner decisions Q1 to Q9 and B1 to B4, docs/tasks/slice-11.md):** once the person is revealed, the page shows the revealed card "You're buying for {first}." with "Spend {range}. Gifts are exchanged on {day}." and the button "View their wishlist", which goes to the recipient's list (banner from 768 up, tray below). It is on the exchange page only, not on the Exchanges rows, it has no Dismiss (B1), and it is not shown while this device has the person hidden. The name is read after the page loads, never in the page the server sends. The person row goes to the list once revealed and to Reveal before. With no list attached after the draw, Your part shows the list row only and no extra card (Q9).

**Updated 2026-11-22 (decided by Tobechukwu Olih, slice 10 owner decisions Q1 to Q12, docs/tasks/slice-10.md):** after the draw the page is built for a participant, an organiser taking part and an organiser only organising. Until the first reveal an action card says "Names are drawn for {exchange}." (a tray on mobile, a banner from 768 up); the "Who you're buying for" row links to Reveal and reads "Hidden until you reveal it." or "Hidden on this device" with Show. A member without a wishlist before the draw gets the "Add your wishlist" card. The organiser sees a Names drawn section and Organiser tools with the Exclusions row only (Q8; Edit details, Hand over and Cancel wait for slices 13 and 15). Members do not see the draw date, there is no "See all" People link and no Leave exchange after the draw yet (slice 14). The revealed card ("You're buying for {name}." with View their wishlist) comes with slice 11. Built; click-through still owed.

**Updated 2026-11-13 (decided by Tobechukwu Olih, slice 5 owner decisions Q1 to Q14):** before the draw, a participant's `/exchanges/[id]` shows: "Names are drawn on {date}." (or "when {first name} is ready"), "Organised by {name} · Everyone spends {budget}", "You're all set" once a list is attached, Your part (the list row to `/exchanges/[id]/list` with its source line, and "Who you're buying for" with the draw date), Dates (join by, names drawn, gifts exchanged, time zone line), People (faces and names only, never list status), and "From {first name}" for the organiser's note. A participant's page has no invite link, no organiser tools, no Leave (slice 14) and no "Add your wishlist" card (slice 10). The organiser's page gains Your part (the S49 row, only when taking part), People (header "{N} people in." once someone has joined, Q14) and Organiser tools > Invite people. Every date shows in the viewer's zone; the gift day shows as stored.

**Updated 2026-11-09 (Tobechukwu Olih):** the detail load error reads "We couldn't load this exchange. Nothing has changed.". Slice 4 builds the organiser's "just started" state only (see GCO-004); an exchange the person cannot see, a cancelled one and a missing one all show "This exchange isn't available to you" and no exchange data.

**Updated in v1.1:** adds the organiser-only part, "Hide again" on the recipient row, viewer time zones, and the new lifecycle states (reopened joining, re-draw, awaiting completion, never drawn after the event).

**Updated 2026-11-09 (Tobechukwu Olih):** the gift day is a date only. Dates blocks read "Gifts exchanged {Thu 24 Dec}" with no time. The event has passed at the end of the gift day in the organiser's time zone. For an organiser taking part, Your part › "Your list for this exchange" opens S49 (GC-010, GCO-004).

**As Participant, I want to** see where an exchange stands and what I need to do, **so that** I always know my next date and action.

#### Context

- A. Exchange detail. Content changes by role (participant / organiser taking part / organiser just organising) and status (open → joining closed → drawn → event passed → complete, plus cancelled).
- B. All dates and times show in the viewer's own time zone. The gift day is a date only (2026-11-09).

#### In scope — Dev tasks

- Status + next date; my part ("Your list for this exchange", who I'm buying for — hidden until revealed); dates timeline; people summary.
- Status-driven main action: Add your wishlist → Reveal who you got → View their wishlist.
- Organiser layer: see GCO-006.
- Organiser not taking part: same layout. Your part says "You're just organising." with no list, no recipient row and no Reveal.
- Participant before the draw: "Organised by {name}." in the header; "You're all set / Names are drawn on {date}. / We'll tell you who you're buying for. Only you will see it."; your list "Attached. You can change it until the draw."; dates with the draw time; faces without anyone's wishlist status; "From the organiser" with their note.
- Participant after the draw: "Needs you now / Names are drawn. / See who you're buying for. Only you will see it. The event is on {date}." + Reveal who you got; "Who you're buying for: Hidden until you reveal it."
- After you've revealed, the "Who you're buying for" row shows your person's name. After "Hide again" on this device (GC-014) it shows "Hidden on this device" with Show; tapping Show reveals the name again on this device.
- Your person has changed (re-draw or blind re-match): the row returns to "Hidden until you reveal it." with the note "Your person has changed." and Reveal becomes the main action again.
- Organiser after the draw: "Names drawn / Everyone has someone to buy for."; Edit details, Hand over organising… and Cancel exchange only.
- After the gift day has ended (organiser's time zone), before completion: "Gifts were exchanged on {date}."; the organiser sees Mark as complete (GCO-015); everyone else sees "This exchange closes on {date}." (7 days after the event).
- Leave exchange… (GC-017).
- States to cover: participant / organiser taking part / organiser just organising, before and after the draw; participant without a list; after you've revealed; hidden on this device; your person has changed; joining reopened (GCO-007); only 2 left (organiser); a scheduled draw that couldn't run; event passed, awaiting completion; never drawn, event passed (GCO-015); complete (GCO-015).

#### Edge cases — Non-standard scenarios

- Recipient slot before the draw → placeholder with the draw date.
- Cancelled → Not available (GC-029). Removed → "You're no longer in {exchange}" (GC-029).
- Offline → offline banner (GC-029).
- Joining reopened → participants see "Joining is open again until {date}. Names will be drawn again after that."

#### RAIDS — Risks, Assumptions, Issues, Dependencies

- Risk (Med): the recipient name on this page is a shoulder-surfing risk; "Hide again" covers it per device.

#### Content

- "Who you're buying for. You'll find out on Sat 3 Oct."
- "You're just organising."
- "Hidden on this device"
- "Your person has changed."

## Draw, gifting and leaving

### GC-014 · Draw & gifting: Reveal

**Updated 2026-12-20 (decided by Tobechukwu Olih, docs/tasks/GC-014-reveal-motion.md):** the Revealed screen now shows the person on the dark card (avatar, "You're buying for", name), and tapping Reveal plays a motion: the ribbons untie, then a circle of the other people taking part turns and the matched person's avatar flies to its place while the name rises in. D1: the circle leaves out the viewer. D2: it shows at most 8 avatars and always includes the matched person. D3: the motion covers the card only; the page below stays, with its buttons disabled, until the zoom, then cross-fades to the revealed details and buttons. D4: avatars use the existing initials rule (two letters when there is a last name, else one). D5: with reduced motion there is no movement, only a short fade to Revealed. D6: a visually hidden status announces "Untying the ribbon…" during the motion; nothing visible swaps. D7: the draw part starts once the server has answered, so the card holds empty until then. A giver who revealed before and has not hidden it on this device still sees the person at once, with no motion. The circle carries initials only, never names or emails. D8: on the Revealed card the avatar, "You're buying for" and the name are centred (overrides the left-aligned boards), and the motion lands the avatar on that centred spot.

**Updated 2026-11-23 (decided by Tobechukwu Olih, slice 11 owner decisions Q1 to Q9, docs/tasks/slice-11.md):** "View their wishlist" is now shown on the revealed page and goes to the recipient's list. The Most wanted rows are links that open that item on the list. Hide again also hides the list: on this device `/recipient` shows "Hidden on this device" with Show, which goes back to Reveal, and loads nothing.

**Updated 2026-11-22 (decided by Tobechukwu Olih, slice 10 owner decisions Q1 to Q12, docs/tasks/slice-10.md):** built as `/exchanges/[id]/reveal`, open to a giver with a current assignment while names are drawn or the gift day has passed (Q10); everyone else gets Not available. The privacy check shows until the first reveal, then the opening moment, then the person, the spend and the gift day, and up to 3 Most wanted items, recently changed first (Q9), as plain rows with no chevron. "View their wishlist" is not shown until slice 11 (Q7). The person's name is never in the page the server sends: the app reads it after the viewer asks, and records the reveal only after that read succeeds. "Hide again" works per device (stored against the assignment on that device, not on the account) and also hides the name on the exchange page. The changed-person and offline-after-change variants wait for slice 14. Built; click-through with a real wishlist and the offline states are still owed.

**Updated in v1.1:** "Hide again" also hides the name on the exchange page. Adds the "Your person has changed" state.

**As Participant, I want to** privately reveal who I'm buying for, **so that** the surprise stays secret.

#### Context

- A. Reveal (before → revealed). Entry: notification, Home tray or banner, exchange detail, Names drawn.
- B. The emotional peak and the biggest secrecy risk. Never a default landing — always behind a deliberate tap. The privacy check ("Make sure no one's looking") shows only until you first reveal. After that, opening Reveal goes straight to your person, unless you tapped "Hide again" on that device; then the privacy check shows until you reveal again.
- C. Once you have revealed, the exchange page's "Who you're buying for" row shows your person's name. "Hide again" hides it there too, on that device, until you tap Show or reveal again.
- D. Organising gives no access to the draw. Every participant, the organiser included, can see only their own "who I'm buying for".

#### In scope — Dev tasks

- Before: privacy check ("Make sure no one's looking"); Reveal who you got / Not now.
- After: recipient name + photo, budget (₦), gift day (date only; updated 2026-11-09, Tobechukwu Olih), top "Most wanted" items; View their wishlist (GC-015); Hide again.
- Data loaded before the tap (fetched by the browser after the page loads, never in the page's HTML); short anticipation beat.
- Home's tray (banner on desktop) shows an unrevealed draw first until you've revealed it.
- Your person has changed (full re-draw, blind re-match or blind assignment, GC-017): Reveal resets to the before state with the note "Your person has changed." and the privacy check, on every device. It never names the previous person.

#### Edge cases — Non-standard scenarios

- Shared device / screen sharing → Hide again; nothing on lock-screen notifications.
- Got-it marks for a previous person stay with that exchange's old pairing and aren't shown after the change.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

- Risk (High): secrecy leaks — notifications say "names are drawn", never the name.

#### Content

- "Only you will see who you got. The organiser can't see it either."
- "Your person has changed."

### GC-015 · Draw & gifting: Recipient's wishlist

**Updated 2026-11-23 (decided by Tobechukwu Olih, slice 11 owner decisions Q1 to Q9 and B1 to B4, docs/tasks/slice-11.md):** built as `/exchanges/[id]/recipient` (boards S16 and S17). It opens only for a giver whose current assignment is revealed, while names are drawn or after the gift day; everyone else gets Not available, and a complete or cancelled exchange reads nothing. The person's name, photo and items are loaded by the app after the page opens, never in the page the server sends, and the loading state has a neutral heading with no name. A device that has hidden the person shows "Hidden on this device" with Show and loads nothing. "Over budget" is a trailing badge on the row, not under the price; a row shows one badge, in the order "You got this", "Over budget", "Updated". The budget note uses the range, for example "Within the ₦15,000 to ₦25,000 budget." "Updated" means changed since the last time you opened the list (a first open shows none). The hint on the list and the item sheet reads "Only you can see what you mark. {first} never will." With no list the body reads "The budget is your best guide for now.", or, on a no-budget exchange, "Check back closer to {gift}." (updated 2026-12-14, Tobechukwu Olih: no mention of budget on a no-budget exchange, pending copy approval). The taken-off note has an Unmark control and also covers marked items on a list the person removed. Offline, marking is off and the shop link and Copy link still work. Home's "Gift bought" waits for the Home slice.

**Updated in v1.1:** the giver sees one list whatever its source; ideas no longer get a separate heading.

**As Participant, I want to** browse my recipient's wishlist, open items and privately mark one as bought, **so that** I pick something they want, within budget.

#### Context

- A. Recipient's wishlist and Item detail. Entry: Reveal, exchange detail.
- B. Only after you've revealed.

#### In scope — Dev tasks

- Recipient's wishlist: "{N} items" / "Recently changed first"; each item with name, Most wanted / Nice to have badge, owner note and ₦ price; budget + event date reminder ("You're buying for {name}. Spend … Gifts are exchanged on …"; no time since 2026-11-09, Tobechukwu Olih).
- Badges on a row: "Updated" (changed since you last opened the list), "You got this" (your own mark only), "Over budget" as a trailing badge on the row (one badge per row: You got this, then Over budget, then Updated).
- Item detail (sheet on mobile, dialog on desktop): price with "Within / Over / Under the {budget} budget." in range form (for example "Within the ₦15,000 to ₦25,000 budget."); note; Open the shop (new tab); Copy link; "I got this" → "Marked “{name}” as got. Only you can see this." with Undo; "I haven't got it after all".
- A giver may mark several items. Marks are visible to that giver only — never to the owner, the organiser or anyone else.
- Home: "Gift bought · Exchange {date}" on that exchange's row.
- The list reaches the giver the same way whether it's an attached wishlist, ideas or items kept from a deleted list (GC-010). The giver never sees which source it is or the wishlist's own name.

#### Edge cases — Non-standard scenarios

- Empty list → "They haven't added anything yet". No list → "{first name} hasn't added a wishlist yet." with the body "The budget is your best guide for now.", or "Check back closer to {gift}." on a no-budget exchange (updated 2026-12-14). Ask for a hint (GC-016): not in v1.
- Item taken off the list after it was marked got it → note on the recipient's wishlist naming it, with an Unmark control; the giver can still unmark it.
- No link → name + note only ("No shop link. The name and note are all there is."); no price → no budget flag.
- Recipient has two givers after a blind assignment (GC-017) → each giver sees the list and their own marks only; neither is told.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

- Items reach the giver with an opaque per-giver reference, never an item id.

#### Content

- "They haven't added anything yet"
- "Only you can see this. {name} never will." (Reveal)
- "Only you can see what you mark. {first} never will." (the list and the item sheet)
- "The budget is your best guide for now.", or "Check back closer to {gift}." on a no-budget exchange (updated 2026-12-14; pending copy approval, docs/copy-pending.md).

### GC-016 · Draw & gifting: Ask for a hint

**As Participant, I want to** ask my recipient for a hint without revealing myself, **so that** I have more to go on when their list is thin.

#### Context

- A. Ask for a hint (sheet). Not in v1.

#### In scope — Dev tasks

- Not in v1: pick a prompt (sizes, likes, dislikes); preview what the recipient sees; send anonymously.
- Not in v1: recipient gets a hint request in Activity / notifications (GC-026 "Hint requests" type).

#### Edge cases — Non-standard scenarios

- Rate-limited; send failed.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

*None noted.*

#### Content

- "Your gift-giver wants a hint"

### GC-017 · Exchanges: Leave

**Updated in v1.1:** pair repairs are blind; adds the full re-draw, the only-2-left choice and the after-the-event assignment.

**Updated 2026-12-01 (slice 14, decided by Tobechukwu Olih, owner answers Q1–Q15):** the giver loses their person immediately on Leave, with a neutral no-name message (Q1); several leavers before the organiser acts share one line, "{name} and {name} left. {n} people need someone new to buy for." (Q3); the organiser gets the fix as an email (E16), the leaver gets a toast only, and a reopen is recorded in Activity only, with no email (Q6); Cancel exchange is out of this slice entirely (GCO-013, slice 15) — the only-2-left path offers Invite more people only, with no Cancel option here; Give them someone… can be refused when nobody is eligible (every remaining person already excluded), and the organiser is then offered a one-off option to override the exclusions for that assignment only (Q12); the affected giver is told by email (E22, "Your person has changed") and in-app, next time they open the exchange (Q14).

**As Participant, I want to** leave an exchange I joined, **so that** I can exit without spoiling it for others.

#### Context

- A. Leave exchange (participant variant), before and after the draw, until the exchange is complete.
- B. Every repair is run by the system. The organiser confirms it but never sees who is matched with whom.

#### In scope — Dev tasks

- Explain consequences; Leave exchange / Keep.
- Before the draw: the person leaves; nothing else changes.
- After the draw, before the event: the giver who lost their person loses them at once, with no name shown, and reads as waiting for a repair. The organiser is emailed (E16) "{name} left. One person needs someone new to buy for." (or the several-leavers line, Q3) and sees Fix the pairs… on the exchange page and on their Exchanges list row (Q10). Confirming re-matches the giver who lost their person to the person who lost their giver, blindly. Everyone else stays paired. The leaver gets a toast only, not an email (Q6).
- Re-match impossible (the leaver and their giver had drawn each other): the organiser's email and repair block read "{name} left. Names need to be drawn again." and offer Draw all names again… (GCO-011). Only before the event.
- Only 2 people left: the organiser is offered Invite more people (GCO-007: joining reopens with a new join-by, then a full re-draw). There is no Cancel option in this slice (GCO-013 ships in slice 15).
- After the event, before completion: the organiser sees "{name} left. One person needs someone new to buy for." and Give them someone…. The system picks a person at random (never the giver, never an excluded pair). The confirmation says "Someone will end up with two givers. We won't say who." When every remaining person is excluded from the open giver, the organiser instead sees a refusal with no change made, and a one-off option to override the exclusions and assign anyway (Q12).
- The giver who has someone new is told by email (E22) and in-app the next time they open the exchange ("Your person has changed", GC-014, Q14).
- The organiser can't leave; they hand over (GCO-014) or cancel (GCO-013), neither built this slice.

#### Edge cases — Non-standard scenarios

- Leaving before the draw drops the group below 3 → allowed; the draw is blocked until more people join (GCO-011).
- Several people leave before the organiser confirms → one repair covers all of them, with the several-leavers line (Q3); a full re-draw is offered if a blind re-match can't cover everyone.
- Complete exchange → Leave isn't offered (GCO-015).
- Someone who left can rejoin through the invite link under the normal join rules (decided 2026-11-03 by Tobechukwu Olih).

#### RAIDS — Risks, Assumptions, Issues, Dependencies

- Risk (High): any repair that names people would reveal pairs. Repairs are confirmed without names.
- Risk: the only-2-left body still ends "…or cancel the exchange." in the approved board even though Cancel isn't built this slice; the line is trimmed to drop that promise until GCO-013 ships (owner decision 2026-12-01).

#### Content

- "{name} left. One person needs someone new to buy for."
- "{name} and {name} left. {n} people need someone new to buy for." (several leavers, Q3)
- "{name} left. Names need to be drawn again."
- "Someone will end up with two givers. We won't say who."

## Wishlists

### GC-018 · Wishlists: List

**Updated 2026-11-05 (Tobechukwu Olih, slice 2):** toasts use straight single quotes, not curly double quotes ("Deleted 'Birthday list'."); a Private row's label reads "Only you"; the date after "updated" reads "today", "yesterday", "N days ago" (up to 6), then "Wed 9 Sep" (with the year when it isn't this year), in the viewer's zone. The "Your givers in X and Y" label arrives with exchanges (slice 5). Home's "Your wishlists" section is a later slice.

**As Participant, I want to** see all my wishlists and who can see each one, **so that** I can find or start a list.

#### Context

- A. My wishlists. Entry: Wishlists tab (sidebar on desktop), Home.

#### In scope — Dev tasks

- Per list: name with a who-can-see icon (lock "Only you can see this" / globe "Anyone with the link can see this" / attached: "Your givers in X and Y can see this"), then "{N} items · updated {date}". No faces.
- New wishlist (+ icon) → GC-019.
- States:
  - First time (why a list helps your giver): "Make your first wishlist."
  - All my lists deleted: "You don't have any wishlists right now." / "Make one for your next exchange or birthday."
  - Loading; slow: "Taking longer than usual." / Try again.
  - Load error: "We couldn't load your wishlists." / "Something went wrong on our side. Nothing you've added is lost." / Try again.
  - Offline (GC-029); deleted with Undo toast.

#### Edge cases — Non-standard scenarios

- Opening someone else's list (or one that's gone) → "This wishlist is private" / "Only its owner, and their giver in an exchange, can see it." / Go to your wishlists. Never names the owner or the list.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

*None noted.*

#### Content

- "Deleted 'Birthday — 14 March'. Undo" (toasts use straight single quotes; owner 2026-11-05)

### GC-019 · Wishlists: Create / edit list

**Updated 2026-11-05 (Tobechukwu Olih, slice 2):** the delete confirmation title uses straight single quotes ("Delete 'Birthday list'?"). A Private list's delete body is only "It isn't in any exchange, so nothing else changes."; a list visible by link adds "Anyone with the link will see that it's gone." Delete and Undo do not change the list's place in My wishlists (builder decision, accepted by Tobechukwu Olih). Default visibility from Privacy settings (GC-027) arrives in slice 3; until then new lists start Private.

**As Participant, I want to** create or edit a wishlist and choose who can see it, **so that** my list is ready for exchanges or birthdays.

#### Context

- A. New wishlist / Edit list (sheet on mobile, dialog on desktop). Entry: My wishlists, Home. (Ideas added in an exchange don't create a list; see GC-010.)

#### In scope — Dev tasks

- Name (up to 60 characters).
- Who can see it — exactly two options. New lists start Private.
  - Private: hint "Only you, and your giver in any exchange you add it to."
  - Anyone with the link.
- Wishlist date and its reminders: not in v1.
- Edit: rename, change visibility, delete list.
- Delete is a soft delete with an Undo toast ("Deleted '{name}'."); nothing cascades.
- On create → add first item (GC-021).

#### Edge cases — Non-standard scenarios

- Name missing → inline error "Give your list a name so people know what it's for."
- Deleting a list attached to an exchange → see GC-030.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

- Default visibility comes from GC-027.

#### Content

- "Who can see it: Private · Anyone with the link"
- "Only you, and your giver in any exchange you add it to."

### GC-020 · Wishlists: Detail

**Updated 2026-11-05 (Tobechukwu Olih, slice 2):** the Share button is hidden until slice 3. The empty-list prompt drops "Add a link and we'll fill in the name and price." until link import (slice 17). Removing an item shows a spinner on the bin, then "Removed '{name}'." with Undo; Undo puts the row back at once (builder decision, accepted by Tobechukwu Olih) and, if the server refuses, takes it away again with "Couldn't save your change, so we put it back." + Retry. If the bin's remove itself fails, or Undo of a deleted list fails, nothing is put back, so the toast reads "Couldn't save your change." + Retry (Tobechukwu Olih, 2026-11-08). After a removal, focus moves to the next row, else the previous one, else "Add an item" (builder decision, accepted by Tobechukwu Olih). The bin's accessible name is "Remove {item}".

**As Participant, I want to** view and maintain one list, **so that** my list stays current.

#### Context

- A. Wishlist detail (owner). Entry: My wishlists, Home, You're in, exchange detail.

#### In scope — Dev tasks

- Items most recently changed first ("Recently changed first"), each marked Most wanted or Nice to have; name, note, price (₦).
- Add an item; tap an item to edit it; a bin at the end of each row removes it, with a spinner while it works, then "Removed '{name}'." with Undo.
- Delete list, a text button beside Add an item, opens the delete confirmation (GC-019, GC-030).
- Back returns to the page I came from, or Wishlists.
- Share (outline button with the share icon) → GC-022; Edit list (GC-019).
- Prices are exact ₦ amounts; no approximate prices.
- Optimistic updates; on failure roll back with Retry.
- No purchase marks ever shown to the owner.

#### Edge cases — Non-standard scenarios

- Empty list → prompt with example item types.
- Owner edits after a giver viewed it → giver sees "updated".

#### RAIDS — Risks, Assumptions, Issues, Dependencies

*None noted.*

#### Content

- "Couldn't save your change, so we put it back. Retry"

### GC-021 · Wishlists: Add / edit item

**Updated 2026-11-05 (Tobechukwu Olih, slice 2):** slice 2 is manual entry only: the link is stored (with https:// added when missing) and never fetched, and the Link field has no helper text until link import (slice 17); Photo arrives in slice 17. Price is optional; when given it is whole naira from ₦1 to ₦1,000,000,000 (over the limit: "That's over ₦1,000,000,000. Enter a smaller amount."). Priority is required with "Nice to have" preselected (overrides the board). A bad link shows "Check the link. It should start with https://". Toasts use straight single quotes.

**Updated 2026-12-14 (Tobechukwu Olih, reverses the fixed-presets decision above):** when an exchange has a budget range set (GCO-002), an `exchange_ideas` item's price (added from inside that exchange only, GC-010) may not exceed the range's max. The check is server-side, keyed to the item's own list's exchange, never a value the client supplies. Never enforced on a `personal` wishlist item — it isn't tied to any one exchange and may be attached to several with different budgets. An open-ended range ("₦X and above") or no budget at all has no max to exceed, so nothing is capped.

**As Participant, I want to** add an item with a link, price and a note for my giver, **so that** my giver gets exactly the right thing.

#### Context

- A. Add / edit item. Entry: Wishlist detail, Attach wishlist, a newly created wishlist.

#### In scope — Dev tasks

- Fields: Link (optional), What is it?, Price (₦, whole Naira), How much do you want it? (Most wanted / Nice to have), Note for your giver, Photo (optional).
- Limits: item name 120 characters, note 280 characters, price up to ₦1bn in whole Naira. Money is stored as kobo.
- Link import: pasting a link fills the name and ₦ price, but only into fields that are still empty. Fields stay editable while it fetches. Links without https:// are accepted.
- Save closes the sheet and shows a toast "Added '{name}'." with "Add another". Editing shows "Saved '{name}'." The sheet has no remove button; items are removed with the bin on their row (GC-020), which shows "Removed '{name}'." with Undo.
- The main button says "Add to list" on a wishlist and "Add item" for ideas in an exchange (GC-010).

#### Edge cases — Non-standard scenarios

- Link unreadable → "We couldn't get details from this link. Fill them in below."; saving is never blocked.
- Only one of name or price fills from the link → say which one filled.
- Shop price in another currency → price is filled only when the shop gives NGN; otherwise it's left for the person to type.
- Price not a valid ₦ amount.
- Photo upload fails or is too large → saving the item is never blocked.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

- Dependency: image upload and storage for item photos.

#### Content

- "Getting the name and price… You can keep typing."
- "We filled in the name and price from the link. Check they're right."
- "We filled in the name from the link. Check it's right." / "We filled in the price from the link. Check it's right."
- "We couldn't get details from this link. Fill them in below."
- "Added '{name}'." · Add another
- "Saved '{name}'."
- "Removed '{name}'." · Undo

### GC-022 · Wishlists: Share

**Updated 2026-11-08 (Tobechukwu Olih, slice 3):** links are built from a server-only `SITE_URL` per environment (the production domain is not decided). Both the "Anyone with the link" option and "Get a shareable link" make the list shareable, and choosing Private in the sheet turns sharing off. A failed save shows "Couldn't save your change." with Retry; a failed copy selects the link; WhatsApp opens through `wa.me`. The "Link copied" toast appears when the sheet closes (a toast waits while a sheet is open).

**As Participant, I want to** share a wishlist outside an exchange, **so that** friends know what to get me for birthdays.

#### Context

- A. Share wishlist (sheet). Entry: Wishlist detail.

#### In scope — Dev tasks

- Each list has one permanent, random link. It can't be turned off or reset; making the list Private is how sharing stops.
- Visibility choice (Private / Anyone with the link) shown at the point of sharing; the choice saves straight away.
- When Private: "Get a shareable link".
- When Anyone with the link: the link; Copy link → toast "Link copied. Paste it anywhere to share."; Share to WhatsApp.
- WhatsApp message: "Here's my wishlist, "{list name}", on Unwrap. Take a look: {link}"

#### Edge cases — Non-standard scenarios

- List is Private → no link is shown; "Get a shareable link".
- Native share unsupported → copy fallback.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

- Risk (Med): trust in sharing data — always say who can see it.

#### Content

- "Anyone you send the link to can too. They don't need an account."
- "Link copied. Paste it anywhere to share."
- "Here's my wishlist, "{list name}", on Unwrap. Take a look: {link}"

### GC-023 · Wishlists: Shared view

**Updated 2026-12-09 (decided by the owner), two domains:** the shared wishlist (`/w/[shareToken]`) is on the app domain (`app.unwrap.ink`), and share links are built on the app origin. A share link opened on the main website is sent to the same path on the app domain.

**Updated 2026-11-09 (Tobechukwu Olih, S25 boards):** the intro is one sentence ("Four things Amaka would love." / "One thing Amaka would love."); the "Recently changed first" line is removed from the public view (the order is unchanged); rows show the price and the note on their own lines, with priority as a badge ("Most wanted" on the surface/brand-subtle wash, "Nice to have" on grey; owner, 2026-11-09); the desktop column is centred, up to 640px.

**Updated 2026-11-08 (Tobechukwu Olih, slice 3):** the intro uses number words for 2 to 10 and digits above, and reads "One thing {first name} would love." for one item (second sentence dropped 2026-11-09). Rows without a shop link are not tappable. The intro and empty state use the first word of the owner's name; the full name sits beside the avatar. The page title and link preview are generic ("A wishlist on Unwrap"). Every unavailable case answers 404. No extra rate limit in v1. The skeleton board is not used: a loading boundary would turn the 404 into a 200 (builder note, open item 49).

**As Participant, I want to** open a friend's shared wishlist without an account, **so that** I can see what they want.

#### Context

- A. Shared wishlist (viewer). Public page; entry from a shared link.

#### In scope — Dev tasks

- No account needed.
- Owner photo + name, list name, intro line ("Six things Amaka would love."), then one list under the "{N} items" count — each row shows the name, the price on its own line, the owner's note on a third line, and a Most wanted / Nice to have badge on the right (Most wanted on the brand wash); tap → shop link. On desktop the page is one centred column.
- Acquisition: Make a wishlist of your own → sign up.
- Hidden from search engines.

#### Edge cases — Non-standard scenarios

- List private, deleted or link unknown → one answer for all: "This wishlist isn't available" / "Its owner may have made it private. Ask them to send you the link again." Never mention turning off the link.
- Owner hasn't added items yet → "{first name} hasn't added anything yet." / "Check back closer to the date. We'll show items here as soon as {first name} adds them."

#### RAIDS — Risks, Assumptions, Issues, Dependencies

- Risk (Med, v2): birthday use risks duplicate gifts — leave room for a "claim item" mode. Out of scope v1.

#### Content

- "Six things Amaka would love." / "One thing Amaka would love."
- "Make a wishlist of your own"
- "This wishlist isn't available" / "Its owner may have made it private. Ask them to send you the link again."

## Account and system

### GC-024 · Account: Profile

**Updated 2026-12-09 (decided by the owner), two domains:** Log out ends this device's session (shared by both domains) and lands on Landing on the main website.

**Updated 2026-11-04 (Tobechukwu Olih), slice 1:** a minimal Profile is built first: the name and Log out only. Log out ends this device's session only (other devices stay signed in), clears the saved verify state on this device, and lands on Landing.

**Updated 2026-12-06 (decided by Tobechukwu Olih), slice 16:** Profile now shows the editable name (saved with a Save button; up to 50 characters, the counter reads "n/50": the design's "9/40" is a design error), the masked email ("am•••••@gmail.com": two characters, five bullets, the domain), and the rows Account, Notifications and Privacy in that order, then Log out. The photo button waits for slice 17: until then the avatar shows initials with "Until then, people see your initials." There is no Phone row (not in v1). The email note reads "Organisers of your exchanges can see your email. Change it in Account." Wording not yet approved and awaiting the owner: the Save button and its "Name saved." toast, and the load-error line (copy-pending P20, P21).

**As Participant, I want to** edit how I appear to others, **so that** my name and photo stay right.

#### Context

- A. Profile. Entry: avatar in header, the photo prompt (GC-005).

#### In scope — Dev tasks

- Name (editable, 1 to 50 characters; a blank name is refused with the typed text kept), photo (slice 17); masked email, computed on the server so the page never holds the full address; links to Account, Notifications, Privacy (in that order); Log out. (Phone: not in v1, decided 2026-11-03.)

#### Edge cases — Non-standard scenarios

- Upload failed; name required.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

*None noted.*

#### Content

- "Until then, people see your initials."
- "Add a name so your group knows it's you." (a blank name)
- "Organisers of your exchanges can see your email. Change it in Account."

### GC-025 · Account: Settings

**Updated 2026-11-03 (Tobechukwu Olih):** email change only; adding a phone number is not in v1.

**Updated 2026-12-06 (decided by Tobechukwu Olih), slice 16:** built at `/profile/account`. Change email is its own screen (`/profile/account/email`) and the code is entered at `/profile/account/verify`, which reopens after a trip to the email app (10 minutes). The code goes to the NEW address only (hosted "Secure email change" is off), and the email changes only once it is entered; the confirmation is the toast "Email changed to {masked}." An address another account already uses is refused with "That email is already used by another Unwrap account." (this tells a signed-in person that an address has an account; the owner accepted that, 2026-12-05, noted against open item 29). The Account privacy line is now "Used for sign-in codes. Organisers of your exchanges can see your email." because organisers do see addresses (decision 2026-11-15). Wording not yet approved and awaiting the owner: the change-email load and failure lines (copy-pending P21, P19 reuses already-approved lines).

**As Participant, I want to** change my email, **so that** I can keep signing in.

#### Context

- A. Account. Entry: Profile. Sign-in is by one-time code only; no Google sign-in.

#### In scope — Dev tasks

- "Signs in with: Email code".
- Change email → code sent to the new address (Enter the code, the new address shown in full). The email changes only once the code sent to the new address is entered. Queued emails and Participants follow the new address.
- Add or change a phone number: not in v1.
- Delete my account… → GC-028.

#### Edge cases — Non-standard scenarios

- Identifier already in use; verification failed.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

*None noted.*

#### Content

- "Used for sign-in codes. Organisers of your exchanges can see your email."
- "You sign in with {masked} now. We'll send a code to the new address, and your email changes once you enter it."
- "That email is already used by another Unwrap account."
- "That code doesn't match. Check the latest one we sent, or send a new code."
- "Email changed to {masked}."

### GC-026 · Account: Notifications

**Updated 2026-11-22 (decided by Tobechukwu Olih, slice 10 owner decisions Q1 to Q12, docs/tasks/slice-10.md):** the Names are drawn toggle governs both draw emails: E19 (everyone taking part) and E21 (an organiser who only organises). Turning it off stops both; the Activity event is not an email and still appears.

**Updated 2026-11-17 (decided by Tobechukwu Olih, slice 7 owner decisions Q1–Q12, docs/tasks/slice-7.md):** built as `/profile/notifications` (S44), reached from a "Notifications" row on Profile ("Which emails you get") and from the "Choose which emails you get" link under the Activity list (also under the empty state). Only two toggles ship, both on by default: "Names are drawn" (the board's longer line, "Find out who you're buying for. Also sent if names are drawn again or your person changes.") and "Someone joins" ("Only for exchanges you organise."). The Join-by and Event reminder toggles stay hidden until slice 12, and the line "Reminders also show in Activity." waits with them. Each change saves at once and shows the new state before the answer comes back. Lines: "Saved. You won't get {Type} emails." and "Saved. You'll get {Type} emails."; on a failure the box goes back and "We couldn't turn off {Type}, so it's still on. Try again." (or "turn on … still off") shows. Offline, the boxes are disabled and the offline banner shows; nothing is saved offline. "Always sent" lists only emails that exist now: "You can't turn these off: you were removed from an exchange, and sign-in codes." (the cancelled and new-organiser emails join the line when slices 15 and 14 build them). "Someone joins" covers both "{name} joined {exchange}" (E07) and "{name} wants to join {exchange}" (E08), sent to the organiser; "You're in {exchange}" (E09) and "You're no longer in {exchange}" (E12) are always sent. The emails go through an outbox that an Edge Function sends once a minute, each exactly once, and they carry no pair data. Subjects and preview lines not on a board are in docs/copy-pending.md.

**Updated in v1.1:** adds join-by and event reminder emails, and lists the emails that are always sent.

**As Participant, I want to** choose how I'm told about each thing, **so that** I get the reminders I need, not noise.

#### Context

- A. Notifications. Entry: Profile, Activity.

#### In scope — Dev tasks

- v1: email only, four types I can turn off, all on by default:
  - Names are drawn ("Find out who you're buying for."). Covers re-draws and "Your person has changed".
  - Someone joins ("Only for exchanges you organise."). Organisers get "{name} joined {exchange}" / "{name} wants to join {exchange}" emails.
  - Join-by reminder ("If you haven't added a wishlist, we'll remind you the day before joining closes."). Sent 24 hours before join-by, only to people taking part with no list.
  - Event reminder ("We'll remind you the day before gifts are exchanged."). Sent at 9:00 am the day before the gift day, in each person's own time zone, to everyone taking part (updated 2026-11-09, Tobechukwu Olih; was 24 hours before the event time).
- Always sent, can't be turned off: exchange cancelled (GCO-013), you were removed (GCO-007), you're now the organiser (GCO-014), sign-in codes.
- Reminders also appear in Activity (GC-007).
- Not in v1: hint requests (GC-016); push permission status + Send a test (no web push); WhatsApp share reminders.

#### Edge cases — Non-standard scenarios

- Push blocked in browser: not applicable in v1 (no web push).
- Join-by or event date changed after a reminder was scheduled → the reminder moves with it; one already sent isn't resent unless the new date is later.
- Join-by within 24 hours of joining → no join-by reminder.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

- No web push in v1. Reminders go by email and the Activity feed.
- Dependency: scheduled email jobs that follow date edits.

#### Content

- "Find out who you're buying for."
- "If you haven't added a wishlist, we'll remind you the day before joining closes."
- "We'll remind you the day before gifts are exchanged."

### GC-027 · Account: Privacy

**Updated 2026-11-08 (Tobechukwu Olih, slice 3):** only "Default for new wishlists" ships now, reached from a "Privacy" row on the minimal Profile; it saves on change. Saved lines: "Saved. New wishlists start as Anyone with the link." / "Saved. New wishlists start as Private."; failure: "We couldn't save your default, so it's still {the previous choice}. Try again." The data export and "Who sees what" arrive with slice 16. New wishlists start from this default (Private if it cannot be read); Edit list shows the list's own value.

**Updated 2026-12-06 (decided by Tobechukwu Olih), slice 16:** the export and "Who sees what" are built. "Email me my data" emails ONE file, `unwrap-data-YYYY-MM-DD.json`, attached to the email (E25); there is no download link (this overrides the design's expiring link, which the design itself calls an assumption). The file holds the person's profile with their account email, settings, lists (live ones, ideas lists, and deleted ones still attached to an exchange) with their live items, and the exchanges they are in, with ISO 8601 UTC times and the person's time zone stated once. It never holds an assignment, a recipient, a giver, a got-it mark, anyone else's name or address, or an id. At most 3 requests a day; on the 3rd the button is disabled and the page says "You've asked 3 times today. You can ask again tomorrow.", also on load. "Who sees what" has three rows (You, Your giver, Organisers) and the footnote about deleting an attached list. The Organisers row says organisers see addresses, as decided on 2026-11-15. Wording not yet approved and awaiting the owner: the two E25 lines that replace the design's download-link copy, "Your copy is attached." and "It's attached to this email as a JSON file." (copy-pending P24, P25).

**As Participant, I want to** see and control who sees my stuff, **so that** I trust the app with my lists.

#### Context

- A. Privacy. Entry: Profile, Share wishlist.

#### In scope — Dev tasks

- Default visibility for new wishlists (Private or Anyone with the link; starts as Private).
- Read-only "Who sees what" explainer of how secrecy works (You / Your giver / Organisers), with the footnote "If you delete a list that's attached to an exchange, your giver can still see it there."
- Request a copy of my data (emailed, the JSON file attached): my profile, account email, wishlists and items, and the exchanges I'm in — never anyone's draw. Up to 3 requests a day.
- The default applies to new lists made in Wishlists. Ideas added in an exchange (GC-010) are always private to my giver there.

#### Edge cases — Non-standard scenarios

- Save failed.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

*None noted.*

#### Content

- "Organisers: Who has joined, their email address and who has a wishlist, but never who got whom." (replaces "Organisers see who has joined and who has a wishlist, but never who got whom.", which left out the addresses)
- "We'll email a file with your profile, wishlists and exchanges to {masked}. You can ask up to 3 times a day."
- "We'll email your data to {masked}."
- "You've asked 3 times today. You can ask again tomorrow."

### GC-028 · Account: Delete

**Updated 2026-12-09 (decided by the owner), two domains:** after deletion the person lands on Landing on the main website, with the shared session cleared.

**Updated in v1.1:** an organiser of an active exchange hands it over first; it's cancelled only if nobody can take it.

**Updated 2026-12-06 (decided by Tobechukwu Olih), slice 16:** built. The Delete account sheet has one picker per exchange the person organises and someone could take over (every exchange that is not cancelled or complete, including one whose gift day has passed). Delete stays disabled until each has a choice. Nothing is committed until Delete; then everything runs in ONE transaction, so a failure anywhere changes nothing: hand-overs and cancels, leaving every other live exchange (after the draw this sets up the same blind repair as GC-017, and the organiser's email names only the person who left), declining pending join requests silently, soft-deleting every wishlist, scrubbing the person's address from queued mail and invite records, anonymising the profile ("Former member", no photo) and removing the login. The design's flow (a view-only sheet that sends the person to the hand-over screen, then "come back here to delete your account") is NOT built. Cancelled and complete exchanges are left as a record; history shows "Former member". The organiser of a cancelled exchange and the new organiser get the E13 and E14 variants that say the organiser deleted their account, and the person gets E26 "Your account is deleted". The address is free to sign up again, as a new account with no link to the old one. A session token issued before deletion may work for up to an hour for reads the database allows; the app treats an anonymised profile as signed out. Wording not yet approved and awaiting the owner: every line of the in-sheet picker that replaces the design's flow, the future-tense summary lines, the stale-choice error, and the E13/E14 account-deletion variants (copy-pending P1-P8, P22, P23, P28).

**Note 2026-11-04 (Tobechukwu Olih), from slice 1:** `profiles.id` references the sign-in account with no cascade, on purpose: deleting the account has to anonymise the profile first (`anonymised_at`), so the database refuses to delete an account that still has a profile. The delete flow in slice 16 must anonymise, then delete. See the plan, section 5.

**As Participant, I want to** delete my account and understand the consequences, **so that** I can leave cleanly.

#### Context

- A. Delete account (sheet / dialog). Entry: Account.

#### In scope — Dev tasks

- List what's deleted (profile, wishlists) and which exchanges are affected (after the draw, the organiser repairs the pairs blindly as in GC-017; everyone else stays paired).
- If I organise an active exchange → "Choose a new organiser for {exchange}." for each one, in the same sheet (GCO-014 rules): pick from people taking part. The hand-over happens when I press Delete, in the same transaction as the rest, and the new organiser is told.
- If nobody else is taking part → that exchange is cancelled and everyone in it is told.
- On delete: the account is anonymised ("Former member"), wishlists hidden (soft delete), photo and login removed; the anonymised profile stays so others' exchanges and pairs hold together.

#### Edge cases — Non-standard scenarios

- Recipient deletes account after the draw → the same repairs as someone leaving (GC-017).
- Organiser of several active exchanges → one new organiser chosen per exchange before Delete is enabled.
- A chosen person can no longer take over by the time I press Delete (they left) → nothing changes, the sheet refreshes and I choose again.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

- Dependency: GCO-014 Hand over organising.

#### Content

- "Delete your account?"
- "Your profile, wishlists, photo and login are deleted. In exchanges you're in, you'll show as Former member so everyone keeps their person."
- "Your profile, wishlists, photo and login are deleted. You're not in any exchanges, so nobody else is affected." (no exchanges)
- "Choose a new organiser for {exchange}."
- "{First name} will organise {exchange}."
- "{exchange}: names are drawn, so {First name} will fix the pairs. Nobody sees any names."
- "{exchange}, which you organise, will be cancelled because nobody else is in it yet." (only when nobody can take it over)
- "Choose a new organiser for each exchange to delete your account." (under a disabled Delete)

### GC-029 · System: Unavailable & offline

**Updated 2026-11-15 (decided by Tobechukwu Olih, owner decisions 2026-11-14 Q1–Q18):** the removed-person variant is built (Q15): a person the organiser removed who opens the exchange link sees "You're no longer in {exchange}" / "Your wishlist is still yours to use." with Back to Home. Only that person gets the exchange name back; everyone else still sees "This exchange isn't available to you" with no data.

**Updated in v1.1:** adds the removed-person variant.

**As Participant, I want to** get a clear message when something is gone or I'm offline, **so that** I can get back somewhere useful.

#### Context

- A. Not available + offline/error states across Home, Exchanges and Wishlists.

#### In scope — Dev tasks

- Cancelled / deleted / no access → plain reason + Back to Home.
- Removed from an exchange, or left it after handing over as an organiser who wasn't taking part → "You're no longer in {exchange}." + "Your wishlist is still yours to use." + Back to Home.
- Offline → persistent banner; pages already open stay readable (there is no offline cache); no changes can be made or queued while offline (no offline writes in v1). The banner never promises to save changes later. Try again refreshes only once the connection is back.
- Errors stay inline with input kept.

#### Edge cases — Non-standard scenarios

- Deep link from an old notification to a removed item.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

*None noted.*

#### Content

- "You're offline. Pages you've opened stay on screen. Try again"
- "You're no longer in {exchange}."

### GC-030 · Wishlists: Delete an attached list

**Updated in v1.1:** the kept items show as "Your list for this exchange" with a "kept from a list you deleted" subline.

**Updated 2026-12-06 (decided by Tobechukwu Olih), slice 16:** built. The confirmation names every live exchange the list is in (cancelled and complete ones are a record and are not named) and says the items stay; Undo restores the list WITHOUT putting it back in the exchanges when it was empty. A list with no items detaches on delete, so the person counts as "no wishlist" again, and the confirmation says so in its own words (no design: "It has no items, so it comes out of {exchange}. Undo brings the list back, but not into that exchange."). Lists deleted before this change that were empty and still attached were detached once. The title keeps the single quotes this product uses ("Delete 'My Christmas wishlist'?"). Wording not yet approved and awaiting the owner: the empty-attached sentence quoted above and the single-quote title, which follows the 2026-11-05 decision rather than the design's double quotes (copy-pending P17, P18).

**As Participant, I want to** delete a wishlist that is attached to one or more exchanges, **so that** I can tidy up my lists without taking away what my giver relies on.

#### Context

- A. "Delete this list…" on Edit list → destructive confirmation (sheet on mobile, dialog on desktop; main button "Delete list") → My wishlists toast "Deleted '…'. Undo".
- B. Deleting the list does not remove its items from any exchange. The items stay in each exchange on their own, no longer tied to a wishlist.

#### In scope — Dev tasks

- Confirmation names every exchange the list is in and says the items will stay there ("Its {n} items stay in {exchange} and {exchange}, so your givers can still see them. They won't change after this."). A Private list gets only this; a list anyone with the link can see adds "Anyone with the link will see that it's gone."
- On delete: the list leaves My wishlists; its items stay in each exchange exactly as they were at that moment (same name, price, link, note, priority), frozen — nobody can change them.
- Nothing changes for anyone else: the organiser's readiness count stays the same (GCO-006); my giver still sees the items (GC-015) and their "got it" marks stay; no one is notified.
- In exchange detail, Your part shows "Your list for this exchange" with the subline "Kept from a list you deleted. It can't be changed now."
- Undo restores the list and links it back to every exchange. After undo the items follow the list again.
- Attaching a new list before the draw replaces the kept items.

#### Edge cases — Non-standard scenarios

- List in several exchanges at different stages → items stay in all of them.
- List was empty when deleted → nothing stays, so I count as "no wishlist" in that exchange again; Undo doesn't re-attach it. The confirmation says this before I delete.
- Deleted while my giver has the list open → their view doesn't change.
- Complete / past exchanges → items stay as a read-only record.
- Deleting my account (GC-028) → I leave my exchanges, so my items leave with me. This rule doesn't apply.
- Offline → delete can't be done until I'm back online (no offline writes in v1).

#### RAIDS — Risks, Assumptions, Issues, Dependencies

- Privacy: items I deleted stay visible to my giver in the exchange (after the draw). The confirmation must say so plainly; it also qualifies the Privacy and Account copy about deleting wishlists.
- Any future purge of deleted lists must skip attached ones.

#### Content

- "Delete 'My Christmas wishlist'?"
- "Its 6 items stay in Office Secret Santa and Family Christmas 2026, so your givers can still see them."
- Exchange detail: "Your list for this exchange. Kept from a list you deleted. It can't be changed now. 6 items. Your giver will see them after the draw." After the draw: "6 items. Only your giver can see them."

## Organiser stories

Organiser is a participant with all participant abilities, unless they chose "No, just organising" (GCO-003). The ones below are additions.

| ID | Epic / Feature | As Organiser, I want to… | v1.1 |
| --- | --- | --- | --- |
| GCO-001 | Start exchange: Basics | Name a new exchange and add a note for everyone |  |
| GCO-002 | Start exchange: Budget & dates | Set the budget range and the timeline | Updated |
| GCO-003 | Start exchange: Rules & review | Decide whether I take part and who can join, then check everything |  |
| GCO-004 | Start exchange: Created | Get the invite link out straight away | Updated |
| GCO-005 | Invite people | Invite people by WhatsApp, link, email or phone |  |
| GCO-006 | Track readiness | See who has joined and who still needs a wishlist | Updated |
| GCO-007 | Manage participants | Approve or decline join requests and remove people | Updated |
| GCO-008 | Nudge people | Remind people who haven't added a wishlist | Updated |
| GCO-009 | Exclusions | Stop specific pairs drawing each other |  |
| GCO-010 | Edit exchange | Change details or dates after creating | Updated |
| GCO-011 | Draw names | Draw names once, knowing who isn't ready | Updated |
| GCO-012 | Draw complete | Confirm the draw worked without seeing any pair | Updated |
| GCO-013 | Cancel exchange | Cancel an exchange and tell everyone | Updated |
| GCO-014 | Hand over organising | Make someone else the organiser | Updated |
| GCO-015 | Complete exchange | See an exchange wrap up after the event day | Updated |

## Start an exchange

### GCO-001 · Start exchange: Basics

**Updated 2026-11-09 (Tobechukwu Olih):** the note is at most 280 characters; Close with anything entered opens "Discard this exchange?" ("Keep going" / "Discard"); nothing is saved until Start exchange.

**As Organiser, I want to** name a new exchange and add a note for everyone, **so that** I can start quickly.

#### Context

- A. Start exchange, step 1 of 3. Entry: Exchanges list, Home, Home new-user state.

#### In scope — Dev tasks

- Name (up to 40 characters, shown in the invite); optional note.
- Next → GCO-002; leaving with data entered asks to confirm.

#### Edge cases — Non-standard scenarios

- Name missing / too long.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

*None noted.*

#### Content

- "This is what people see in the invite."

### GCO-002 · Start exchange: Budget & dates

**Updated 2026-11-09 (Tobechukwu Olih):** budget labels use "to" everywhere ("₦10,000 to ₦20,000"; the top preset is "Above ₦50,000"). Dates: the join-by moment must be before the gift moment and both in the future, with no minimum or maximum gap; "When joining closes" draws at the join-by time, and "When I choose" closes joining at the end of the join-by day, which must be before the gift day. Errors: "Join by has to be in the future.", "Join by has to be before the gift day.", "The gift day has to be in the future.". The summary ends with "Times are in your time zone ({zone})." using the organiser's browser zone.

**Updated 2026-11-09 (Tobechukwu Olih), later the same day:** the gift time is removed. The gift day is one date field ("Gift day", for example "Sat 12 Dec 2026"; boards Org-Budget-default / -filled / -error). It is set in the organiser's time zone and has passed at the end of that day there. The join-by day must be before the gift day, in both draw modes. Everyone sees the same gift day date. The Draw time (6:00 pm, "Joining closes at this time on the join-by day.") is unchanged.

**Updated in v1.1:** adds an event time (replaced 2026-11-09: date only). Everyone sees dates and times in their own time zone.

**Updated 2026-11-03 (Tobechukwu Olih):** ~~the four budget presets are fixed (see In scope).~~

**Updated 2026-12-14 (Tobechukwu Olih, reverses the decision above):** the four fixed presets are replaced by a free-dragging min/max slider, like an e-commerce price filter, in ₦1,000 steps (the owner's later same-day correction: ~~not stepped~~), floor ₦1,000. Dragging the max handle to the top of the track means open-ended ("₦X and above"), with no fixed ceiling. A "Set a budget" / "No budget" toggle lets the organiser run the exchange with no budget at all; when off, no mention of budget appears anywhere in the exchange for participants, not even the words "no budget" — the clause is dropped entirely. Applies to both Start exchange and Edit exchange (GCO-010), including the after-draw edit state, where budget stays editable. See In scope for the hard price cap on `exchange_ideas` items.

**As Organiser, I want to** set the budget range and the timeline, **so that** everyone knows how much to spend and by when.

#### Context

- A. Start exchange, step 2 of 3.
- B. The organiser sets dates and times in their own time zone. Each moment (join-by, draw time) is fixed once set, and every viewer sees it converted to their own time zone. The gift day is a date in the organiser's time zone; it ends at the end of that day there.

#### In scope — Dev tasks

- Budget per gift: a free-dragging min/max slider, ₦1,000 steps, floor ₦1,000, open-ended at the top of the track ("₦X and above"), or no budget at all via a toggle (decided 2026-12-14 by Tobechukwu Olih, reversing the 2026-11-03 fixed-presets decision).
- When a bounded range is set, an `exchange_ideas` item's price (GC-021, never a `personal` wishlist item's) may not exceed the max — checked server-side against the item's own exchange, never a value the client supplies. An open-ended range or no budget has no max to enforce.
- Join by; gift day (a date, required; no time).
- When are names drawn: when joining closes (default, automatic) or when I choose.
- Draw time (when names are drawn automatically): defaults to 6:00 pm in the organiser's time zone. Joining closes at that time on the join-by day; when the organiser chooses, joining closes at the end of the join-by day.
- Plain-language timeline summary, in the organiser's time zone.

#### Edge cases — Non-standard scenarios

- Dates out of order; gift day in the past; join-by on or after the gift day.
- Participants in other time zones → they see every date and time converted to their own zone, so a date can fall on a different day for them. Countdowns use the same fixed moments.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

- Risk (High): too many dates — draw defaults to join-by to keep one fewer date.
- Dependency: each viewer's time zone, taken from their browser.

#### Content

- "People can join until Fri 27 Nov. We draw names that evening at 6:00 pm. Gifts are exchanged on Sat 19 Dec. Times are in your time zone (WAT)." (board Org-Budget-filled, 2026-11-09; "Here's how it runs:" removed by the owner 2026-11-12)

### GCO-003 · Start exchange: Rules & review

**Updated 2026-11-15 (decided by Tobechukwu Olih, owner decisions 2026-11-14 Q1–Q18):** an exchange that requires approval admits nobody from its link directly: the link's preview is the normal one, the join confirmation offers Ask to join, and the organiser decides each request (GCO-007, Q3). The joining-closed card reads "New people can only ask to join now." (Q16).

**Updated 2026-11-16 (decided by Tobechukwu Olih):** the organiser can see the email address of each person waiting to ask and of each member on Participants (GCO-007). The organiser's review of rules does not change; the setup inventory line "The organiser can see addresses on Participants" arrives with that screen's slice.

**Updated 2026-11-09 (Tobechukwu Olih):** "Are you taking part?" starts on "Yes, I'm in" and "Who can join?" on "Anyone with the link". In the Review, "Names drawn" reads "When you're ready" when the organiser draws. If starting fails, "We couldn't start the exchange. Everything you entered is still here, so you can try again." shows and every input is kept; Start exchange is disabled offline.

**As Organiser, I want to** decide whether I take part and who can join, then check everything, **so that** nothing goes out wrong.

#### Context

- A. Start exchange, step 3 of 3.

#### In scope — Dev tasks

- Are you taking part? (Yes / No, just organising).
- I approve each person before they join (off = anyone with the link joins).
- Review summary with Edit per section; Start exchange → GCO-004.

#### Edge cases — Non-standard scenarios

- Create failed → retry with inputs kept.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

- Exclusions are set after people join (GCO-009).

#### Content

- "Nothing is sent until you tap Start exchange."

### GCO-004 · Start exchange: Created

**Updated 2026-11-13 (decided by Tobechukwu Olih, slice 5 owner decisions Q1 to Q14):** the organiser's exchange page shows Your part with "Your list for this exchange" (to `/exchanges/[id]/my-list`, S49) only when the organiser takes part; the sublines follow the boards ("From '{wishlist}'. {N} items. You can change it until the draw.", "Only for this exchange. {N} items. You can change them until the draw.", "Nothing yet. Add one so your giver has ideas."). S49 has no Skip, Back leaves without a list, and "Choose a different wishlist" is offered once a wishlist is attached. Just organising shows no list row and `/my-list` is "isn't available". People shows faces and names, or "Only you so far. People show here as they join." when alone. Organiser tools shows only Invite people; Edit details, Draw names now, Exclusions, Hand over and Cancel come with their slices.

**Updated 2026-11-09 (Tobechukwu Olih):** the header follows the board: the title, "Only you so far.", then "Created by you on {Mon 2 Nov} · Everyone spends {budget}" (budget labels as in GCO-002). The page has no separate Dates section and no note; "What happens next" ends with "Times are in your time zone ({zone})." in the viewer's zone. The invite link is `{site}/i/<token>`, readable by the organiser only. Controls whose feature is not built yet are hidden: Invite by email (deferred to a later version, see GCO-005), Add your wishlist (slice 5), Organiser tools (slices 5, 10, 13, 15). "Share invite link" on Exchanges goes to the invite section of the exchange page.

**Updated 2026-11-09 (Tobechukwu Olih), later the same day:** the gift day is a date only. "What happens next" step 3 reads "{Sat 12 Dec}." with no time. "Add your wishlist" for an organiser taking part becomes Your part › "Your list for this exchange", which opens S49, its own page. S49 is built with the attach work in slice 5; boards Org-List-* and Exchange-Detail-oattached / -oideas. S49 copy:
- Entry row: "Your list for this exchange" / "Nothing yet. Add one so your giver has ideas."
- Page: H1 "Your list for this exchange", sub "{Family Christmas 2026}". In-app page with Back and the tab bar; Back leaves without a list (no Skip).
- "Pick one of your wishlists, or add a few ideas just for this exchange. Everyone spends ₦10,000 to ₦20,000, so ideas in that range help most."
- "Only your giver will see it, and only after names are drawn."
- Buttons "Choose a wishlist" (primary) and "Add items instead". No wishlists: "You don't have any wishlists yet, so add a few items instead." and Choose is unavailable.
- Item sheet helper: "Your budget here is ₦10,000 to ₦20,000." Ideas: "Your list for this exchange (2)" / "Only for this exchange", Done / Add another item, toast "Added "Ankara tote bag"." with Undo.
- Attach failed: "We couldn't attach "My Christmas wishlist". Nothing has changed, so you can try again."
- Current: "Your giver will see it after the draw. You can change it until then." with "Choose a different wishlist". Choosing another wishlist before the draw replaces the current one.
- Back on the exchange page: toasts "Wishlist attached. Your giver will see it after the draw." / "Your list is ready. Your giver will see it after the draw."; sublines "From "My Christmas wishlist". 6 items. You can change it until the draw." / "Only for this exchange. 2 items. You can change them until the draw."
- A whole wishlist or ideas only; single items from a wishlist are not picked. The organiser sees only their own list, never reservations or pairs.

**Updated in v1.1:** the timeline shows the event time (replaced 2026-11-09: date only).

**As Organiser, I want to** get the invite link out straight away, **so that** my group can start joining.

#### Context

- A. Exchange detail, "just started" state. Start exchange lands on the exchange page itself; while the organiser is the only one in, it leads with the invite link — the job isn't done yet. No separate confirmation screen.
- B. Exchanges shows the same state as an "Only you so far" block with Share invite link and Add your wishlist.

#### In scope — Dev tasks

- Header: "Created by you on {day}. Only you so far. Everyone spends {budget}."
- Invite link; what happens next (people join → names drawn at {draw time} → gift day {date}); Dates with the draw time and the gift day (date only); People "Only you so far"; Organiser tools.
- Share to WhatsApp (main); Copy link; Invite by email (GCO-005; SMS invites not in v1); Add your wishlist (GC-010), not shown when just organising.

#### Edge cases — Non-standard scenarios

- Native share unsupported → copy fallback.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

*None noted.*

#### Content

- "Created by you on Mon 12 Oct. Only you so far. Everyone spends ₦10,000 – ₦20,000."
- Exchanges list: "Only you so far. Share the invite link so people can join by Fri 27 Nov. Names are drawn at 6:00 pm that day."

## Run an exchange

### GCO-005 · Invite people

**Updated 2026-11-17 (decided by Tobechukwu Olih, after the slice 7 review):** Invite by email is deferred to a later version. The Invite people sheet has no email field, "Send invite" or "Invite sent to {email}." toast; invite people with the link, Share to WhatsApp and Copy link. The paragraph below that describes Invite by email is superseded until it returns. The backend is switched off (the database function is closed to every signed-in person); the table and the E06 email template stay unused.

**Updated 2026-11-17 (decided by Tobechukwu Olih, slice 7 owner decisions Q1–Q12, docs/tasks/slice-7.md):** Invite by email is built in the Invite people sheet, under the link: "Invite by email" with the helper "We'll email them the invite link." and a "Send invite" button. On success the sheet closes and the toast reads "Invite sent to {email}.". The organiser may invite up to 20 addresses an hour. The email (E06) greets "Hi there," and names the organiser; the answer is the same whether or not the address has an account, and an invitee with no account is never told whether one exists. Refusals show under the field: "That email looks incomplete. Check the part after the @." (board), and drafted lines for an address already in the exchange, a full exchange, a cancelled or ended exchange, too many invites, and a failed send (docs/copy-pending.md). Offline, the field and button are disabled and the sheet says "You're offline. You can still copy the link you already have." The E06 "Stop invite emails" link is not built (no suppression list in v1), and the board email's budget, join-by (in the invitee's zone with its label, the organiser's zone when they have no account), gift day and the organiser's note lines are shown (2026-11-17, owner). Its "Names drawn" line is left out because it would promise the draw. Queued emails and invites are deleted with their person or exchange.

**Updated 2026-11-15 (decided by Tobechukwu Olih, owner decisions 2026-11-14 Q1–Q18):** on an exchange that requires approval the Invite people sheet adds "You approve each person before they're in." and a waiting note, "{First} is waiting for you to let them in." for one person or "{n} people are waiting for you to let them in." for several. Invite by email still arrives with slice 7. Participants also opens this sheet from "Invite more people".

**Updated 2026-11-13 (decided by Tobechukwu Olih, slice 5 owner decisions Q1 to Q14):** Invite people is built as a sheet from Organiser tools: "People can join until {date}.", the link, Share to WhatsApp, Copy link, Done and Reset link…. Reset link asks "Reset the invite link?" ("The old link stops working straight away. Anyone who hasn't joined yet needs the new one. People already in aren't affected.", Reset link / Keep link); on success the toast reads "Link reset. The old link no longer works." and the new link replaces the old one on screen. Only the organiser can reset it (Q6), and a cancelled or complete exchange refuses. Invite by email, the approval line and "waiting for you to let them in" are not built (slices 6 and 7).

**Updated 2026-11-03 (Tobechukwu Olih):** QR code dropped from v1.

**As Organiser, I want to** invite people by WhatsApp, link, email or phone, **so that** everyone in my group gets in.

#### Context

- A. Invite people (sheet on mobile, dialog on desktop). Entry: Exchange detail, Participants.

#### In scope — Dev tasks

- Join-by reminder; invite link; Share to WhatsApp; Copy link; email + Send (SMS/phone invites: not in v1).
- Waiting-to-join list; reset link if leaked. QR code: not in v1 (decided 2026-11-03 by Tobechukwu Olih).
- Toasts: invite sent / link copied / link reset.

#### Edge cases — Non-standard scenarios

- Invalid email/phone; already a member; invite limit reached (100 people in an exchange, decided 2026-11-03 by Tobechukwu Olih).
- Link forwarded to a stranger → reset link or approval.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

*None noted.*

#### Content

- "People can join until Fri 2 Oct."

### GCO-006 · Track readiness

**Updated 2026-11-19 (decided by Tobechukwu Olih, slice 8):** built on the exchange page and Participants only. Home and the Exchanges-list subtitle wait for the Home slice, and the all-ready alert with Run draw waits for the draw slice. On the exchange page the organiser sees a readiness card (meta "Needs you by {day}", headline "5 of 8 wishlists are in", a face row of the people whose lists are in followed by a dashed circle for each person missing, then "Emeka, Tolu and Ada haven't added theirs.") with a secondary button "Nudge 3 people…" ("Nudge {First}…" for one). The card counts only people taking part, never the organiser when they are just organising. A list the person kept after deleting it counts as in. The card shows who has a list, never its items or reservations.

**Updated 2026-11-15 (decided by Tobechukwu Olih, owner decisions 2026-11-14 Q1–Q18):** the "Needs you now" request block is built on the exchange page and on Exchanges: "{Name} wants to join." / "Approve or decline {first}'s request. People can join until {day}." / **Review request**; for several, "{n} people want to join." with the first names and **Review {n} requests**; after the join-by day the body says "Joining closed on {day}." instead (Q16). The action goes to Participants. The request block comes first, then the invite section or the closed card (Q17). The readiness split ("Still need a wishlist", "Ready"), Nudge and "Join request would make 3" belong to slice 8 (Q18).

**Updated in v1.1:** covers the organiser who isn't taking part; Hand over organising joins the tools; the event step shows its time.

**Updated 2026-12-14 (Tobechukwu Olih, reverses the fixed-presets decision above):** readiness tracking is unchanged by the budget-range/no-budget decision (GCO-002, GC-021) — the "Still need a wishlist" / "Ready" split and each person's wishlist status read exactly as before, with or without a budget set. Only the Nudge action is affected (GCO-008): on a no-budget exchange there is no "Nudge {n} people…" card action here (see board `Org-People-nobudget-m`). Nothing else about readiness changes, since a wishlist has always been optional everywhere.

**As Organiser, I want to** see who has joined and who still needs a wishlist, **so that** I don't have to chase people in the group chat.

#### Context

- A. Organiser blocks on Home, Exchanges and Exchange detail.
- B. An organiser who isn't taking part is never counted in readiness and has no Your part beyond "You're just organising."

#### In scope — Dev tasks

- "5 of 8 wishlists are in" with dashed avatars for missing people, named in the sentence.
- Organiser tools section in exchange detail: Invite people, Exclusions (with a count of pairs, hidden when there are none), Edit details, Draw names now…, Hand over organising…, Cancel exchange…. While a scheduled draw is blocked ("Names couldn't be drawn"), Draw names now… is hidden until it's fixed.
- Join requests on the exchange page: "Needs you now" — "{Name} wants to join." / Review request; several: "{N} people want to join." / Review {N} requests. Keep the block compact.
- Pair repairs after someone leaves or is removed (GC-017) show here as "Needs you now" blocks: Fix the pairs…, Draw all names again…, Invite more people / Cancel exchange (only 2 left), or Give them someone… (after the event).
- Alert when everyone is ready → Run draw.

#### Edge cases — Non-standard scenarios

- Only the organiser so far → invite prompt + minimum-3 reminder.
- Event step shows the gift day (date only since 2026-11-09); people taking part get an event reminder email the day before (GC-026).

#### RAIDS — Risks, Assumptions, Issues, Dependencies

- Organisers are participants too — tools live inside the exchange, not a separate area.

#### Content

- "Emeka, Tolu and Ada haven't added theirs."

### GCO-007 · Manage participants

**Updated 2026-11-19 (decided by Tobechukwu Olih, slice 8):** Participants now has Nudge. "Still need a wishlist ({n})" has a header link "Nudge all {n}…" only when 2 or more people are in it, and each row there shows "Nudge" and "Remove…" side by side, as on the latest board Org-People-default. Nudge all is disabled offline. The Nudge sheet is GCO-008.

**Updated 2026-11-17 (decided by Tobechukwu Olih, slice 7 owner decisions Q1–Q12, docs/tasks/slice-7.md):** the Remove sheet's board sentence is back, now true: "{First} gets a short email at {address} saying they're no longer in it. It doesn't give a reason or say who removed them. Their wishlist stays theirs." (the organiser already reads the address on this page). Approving shows "{First} is in. They've been emailed." The removed person's email (E12) says "You're no longer in {exchange}", gives no reason, does not name the organiser, and cannot be turned off. The approved person's email (E09) "You're in {exchange}" is always sent and names no organiser. An approval email that has not been sent yet is cancelled if the person is removed first. This replaces the slice 6 decision that dropped the email sentences (Q14).

**Updated 2026-11-15 (decided by Tobechukwu Olih, owner decisions 2026-11-14 Q1–Q18):** built before the draw as `/exchanges/[id]/participants` (S30, S31), organiser only; a member or an outsider gets "isn't available" and a signed-out visitor goes to Log in. "Wants to join ({n})" lists each request with the name and "Asked today at {time}" or "Asked {day}, {time}", with Approve and Decline. Approve shows the toast "{first} is in." (the board's email sentence is dropped, Q14); Decline shows nothing and the row goes. "Taking part ({n})" is one list with no "Invited by" and no readiness (Q13). Remove… asks "Remove {first} from {exchange}?" / "{first} will lose access to this exchange. Their wishlist stays theirs." with Remove {first} and Keep, then the toast "{first} was removed from {exchange}." The organiser's own row has no Remove, and removal works only while the exchange is open or joining has closed. A removed person loses every read of the exchange and may ask to be let back in. The page never shows an email, who gives to whom, or list status ("Nobody can see who drew whom, not even you."), and Approve, Decline and Remove are disabled offline. Emails for removal, approval and requests wait for slice 7 (Q14).

**Updated 2026-11-16 (decided by Tobechukwu Olih, owner decisions 2026-11-15 and 2026-11-16, Participants board Org-People-*):** the organiser sees email addresses on Participants. Rows read "{email} · Wishlist added" or "{email} · No wishlist yet" (status means only that a list is attached, never its items or reservations; this reverses Q13 for the status text). The organiser's own row shows the status alone. Long addresses wrap. People are split into "Still need a wishlist ({n})" and "Ready ({n})" (this reverses Q13 for the single list; no Nudge yet, it comes with GCO-008). "Wants to join ({n})" rows read "{email} · Today at {time}" (or "{day}, {time}"), with Approve and Decline (a text button) under the row. With fewer than 3 people a card says "1 more person needed" (with Invite people), or, when approving the one waiting person would make 3, "Approve {first} and you'll have the 3 people needed to draw. People can join until {day}." The toast stays "{first} is in." A person approved in this visit reads "{email} · Joined just now · {status}" until the page is reloaded. "Remove…" is a 14px link. The privacy line has no background. "Invite more people" is a secondary button with a plus icon, hidden when the card shows or when nobody has joined. The back link reads "Go back". Addresses are read by the organiser through a database function that returns none to anyone else; no activity event, email or other screen carries them. The Hand-over and Exclusions pickers, the Nudge sheet and the Remove sheet's email line follow in their own slices.

**Updated in v1.1:** removed people are emailed; removal after the draw uses the blind repairs; adds reopening joining when only 2 are left.

**Updated 2026-12-14 (Tobechukwu Olih, reverses the fixed-presets decision above):** on a no-budget exchange, "Still need a wishlist ({n})" has no "Nudge all {n}…" header link and each row there has no "Nudge" link (Remove… stays). Everything else on this page (addresses, the readiness split, Wants to join, Remove) is unchanged, with or without a budget set.

**Updated 2026-12-01 (slice 14, decided by Tobechukwu Olih, owner answers Q1–Q15):** reopening joining is manual for "When I choose" exchanges — the organiser starts it, it doesn't trigger itself (Q8). The organiser can edit the join-by date while joining is reopened (Q9). A reopen writes an Activity event only; nobody is emailed for it (Q6). Removing someone after the draw runs an inline re-match only through this screen; the full re-draw and after-the-event assignment are reached from the exchange page's repair block, not from here (Q15). Cancel exchange is not built this slice (GCO-013, slice 15), so there is no Cancel option anywhere on this screen, including in the only-2-left card.

**As Organiser, I want to** approve or decline join requests and remove people, **so that** the right people are in.

#### Context

- A. Participants. Entry: Exchange detail "See all".

#### In scope — Dev tasks

- Sections: Wants to join (Approve / Decline), Still need a wishlist (Nudge…), Ready.
- Remove person… (confirms first); Invite more people.
- A removed person gets an email: "You're no longer in {exchange}. Your wishlist is still yours to use." It gives no reason and doesn't name the organiser.
- Never shows who drew whom.
- Only 2 left after the draw (GC-017) → Invite more people… asks for a new join-by (before the event). Joining reopens: the invite link works again, joins follow the approval setting, and everyone taking part is told "Joining is open again until {date}. Names will be drawn again after that." At the new join-by, all names are drawn again (GCO-011). No Cancel option here this slice (Q4/Q13).
- Removing someone after the draw → the same inline rematch as someone leaving, when a rematch is possible (GC-017, Q15). When it isn't, or the remaining repair needs the full re-draw or after-the-event assignment, that is left as a repair block on the exchange page and the Exchanges list row (Q10, Q15).

#### Edge cases — Non-standard scenarios

- Remove blocked mid-draw.
- Removing someone after the draw → the same blind repairs as someone leaving (GC-017); only the rematch runs from this screen (Q15).
- Join request still waiting when names are drawn → it closes, can't be approved, and no longer shows here (GC-012).
- Same person invited twice.
- A removed person uses the invite link again → it arrives in Wants to join for the organiser to approve or decline, even when approval is off (decided 2026-11-03 by Tobechukwu Olih).
- Reopened joining ends with fewer than 3 → the re-draw can't run; the organiser sees "Names couldn't be drawn" (GCO-011).
- While joining is reopened, the organiser can edit the join-by date from Edit exchange; every other locked field stays locked (Q9).

#### RAIDS — Risks, Assumptions, Issues, Dependencies

*None noted.*

#### Content

- "Nobody can see who drew whom, not even you."
- "You're no longer in {exchange}. Your wishlist is still yours to use."

### GCO-008 · Nudge people

**Updated 2026-11-19 (decided by Tobechukwu Olih, slice 8):** built from the exchange-page card and Participants only (Home and Exchanges entries wait for the Home slice). The sheet (a dialog up to 480 wide on desktop) reads "Nudge {n} people?" (a single person: "Nudge {First}?") with their first names, "They'll get this by email:", the message preview, "Anyone nudged in the last 12 hours is skipped.", Send nudge and Cancel. In a manual-draw exchange the message says "Names are drawn when {Organiser} is ready." Rules:

- An organiser can send 20 nudge emails an hour. The limit counts emails, not taps. Nudges that were undone don't count; emails cancelled because the person left or added a list (not_needed) or that had no recipient (no_recipient) do. A send that would go over the limit is refused whole, nothing is sent: "You've sent a lot of nudges in the last hour. Try again later."
- The 12-hour skip counts a nudge from any sender, so two organisers don't both nudge the same person. A send that skips some people goes to the rest, and the toast names only those nudged: "Nudge sent to Emeka, Tolu and Ada." with Undo. If everyone was nudged recently: "Everyone was nudged recently" / "Everyone here was nudged in the last 12 hours. Give them a little time."
- Undo works within 20 seconds, while the emails still wait; after that: "It had already gone out, so it can't be undone." Undo stops every email of that organiser's still waiting in that exchange.
- The nudge email (E10) is always sent and can't be turned off. It names the organiser, links to the exchange, and is cancelled if the person left or added a list before it goes. No activity event is written for a nudge.
- Failure: "We couldn't send the nudge. Nothing was sent, so you can try again."
- Nudge and "Remove…" sit side by side on Participants rows (GCO-007).

**Updated 2026-12-14 (Tobechukwu Olih, reverses the fixed-presets decision above):** the Nudge action itself (the button, the "Nudge {n} people…"/"Nudge all {n}…" links, the readiness Action Card on the exchange page) is removed entirely for a no-budget exchange — not hidden behind a disabled state, not present at all. This is the only part of readiness/nudging the budget decision touches; the tracking in GCO-006 and GCO-007 is unaffected.

**As Organiser, I want to** remind people who haven't added a wishlist, **so that** everyone is ready before the draw.

#### Context

- A. Nudge (confirmation sheet on mobile, dialog on desktop). Entry: Home, Exchanges, Exchange detail and Participants (one person or all).

#### In scope — Dev tasks

- "Nudge 3 people…" opens a confirmation with a message preview → send → undo toast.
- Button busy and disabled against repeats.
- Delivery is by email only: the confirmation says "They'll get this by email:". No WhatsApp sending in v1.
- Nudges everyone taking part who hasn't added a wishlist, except the organiser; anyone nudged in the last 12 hours is skipped. Emails wait 20 seconds so Undo can stop them.
- The email goes out from the database. *Updated 2026-11-16 (decided by Tobechukwu Olih):* the organiser can now see addresses on Participants (GCO-007), and the Nudge sheet says so; the send itself is still made by the database, not the browser.

#### Edge cases — Non-standard scenarios

- Nudge rate-limited: 20 sends an hour per organiser.
- Everyone was nudged in the last 12 hours → "Everyone here was nudged in the last 12 hours. Give them a little time."

#### RAIDS — Risks, Assumptions, Issues, Dependencies

- Rule: anything that notifies other people ends in "…" and confirms first.

#### Content

- "Nudge sent to Emeka, Tolu and Ada. Undo"
- Message: "Amaka is waiting on your wishlist for Family Christmas 2026. Names are drawn Sat 3 Oct."

### GCO-009 · Exclusions

**As Organiser, I want to** stop specific pairs drawing each other, **so that** the draw suits our group (couples, siblings).

#### Context

- A. Exclusions. In v1. Entry: organiser tools; Draw names when a draw is blocked.

#### In scope — Dev tasks

- Pairs list (works both ways); Add a pair; Remove; Save pairs.
- Live check that a fair draw is still possible.
- Add a pair: a sheet with two lists — first person, then second. Pairs only between people taking part.

#### Edge cases — Non-standard scenarios

- Rules make a draw impossible → say which pair to relax ("…Remove Nneka and Obinna, or invite more people.").
- Saving pairs that block a fair draw is allowed, with that warning — more people may join; the draw checks again.
- Fewer than 3 people → "Names need at least 3 people to draw."
- Exclusions are organiser-only; participants never see them. Pairs can't change after the draw.
- Pair repairs and re-draws after the draw (GC-017, GCO-011) respect the saved pairs.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

*None noted.*

#### Content

- "A fair draw is still possible with these pairs."

### GCO-010 · Edit exchange

**Updated in v1.1:** the event time is editable, including after the draw; join-by is editable again while joining is reopened.

**Updated 2026-11-09 (Tobechukwu Olih):** the gift day is a date only. There's no gift time to edit (boards Org-Edit-default / -afterdraw). After the draw, the budget and the gift day can change.

**Updated 2026-12-14 (Tobechukwu Olih, reverses the fixed-presets decision above):** the budget field is the same free-dragging slider and "Set a budget" / "No budget" toggle as Start exchange (GCO-002), before and after the draw. "Tell everyone what changed" (E11) drops the Budget row entirely, the same way every other no-budget screen drops the word "budget", whenever either side of a budget change is no-budget — and when a budget-only change like that is the only thing edited, no email is queued and no activity event is written at all, since there would be nothing in it to read.

**As Organiser, I want to** change details or dates after creating, **so that** I can fix a date without confusing everyone.

#### Context

- A. Edit exchange. Entry: organiser tools.

#### In scope — Dev tasks

- Same fields as the Basics and Budget & dates steps, including the gift day (date only), the draw choice and the draw time (all editable before the draw).
- After the draw only budget and gift day can change.
- While joining is reopened (GCO-007), the join-by date can change too.
- "Tell everyone what changed" — an email to every other member listing what changed (ticked by default). Reminder emails move with the new dates (GC-026).

#### Edge cases — Non-standard scenarios

- Dates out of order; locked field after the draw.
- Event moved earlier than now → not allowed.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

*None noted.*

#### Content

- "After names are drawn, only the budget and gift day can change." (wording to confirm against board Org-Edit-afterdraw, which reads "gift day can change")

## Draw, cancel, hand over, complete

### GCO-011 · Draw names

**Updated 2026-11-22 (decided by Tobechukwu Olih, slice 10 owner decisions Q1 to Q12, docs/tasks/slice-10.md):** the manual draw is built (the scheduled draw, the blocked state, re-draw and blind assignment wait for slices 12 and 14). "Draw names now…" is in Organiser tools while joining is open or closed, in both draw modes (Q2): drawing closes joining at once, the invite link stops working, pending requests close and the invite page says joining closed on the draw day. The sheet shows the people count and the exclusions note, "This can't be undone" and "You won't see who got whom"; with fewer than 3 people taking part the row says "Needs 3 people. {n} more to go." and the sheet says "Not enough people yet". One call of the engine, no retry: if the pairs rule out every fair draw it stops and says so, and nothing is written. A double tap or a second tab does not draw twice. Unsent "your list is missing" nudges are cancelled at the draw (Q12). Pair secrecy holds: the database returns counts only, even when the organiser takes part. Built; signed-in click-through and the board comparison are still owed (docs/progress.md items 117, 118).

**Updated in v1.1:** adds the full re-draw and the blind assignment after the event.

**Updated 2026-12-01 (slice 14, decided by Tobechukwu Olih, owner answers Q1–Q15):** Fix the pairs…, Draw all names again… and Give them someone… are reached from the exchange page's repair block (and the matching Exchanges list row, Q10), not from Participants; Participants keeps only the inline rematch for a removal it can satisfy on its own (Q15). For a "When I choose" exchange, the re-draw after a reopen is manual — the organiser runs it, it never fires on its own (Q8). Give them someone… can refuse with no change made when every remaining person is excluded from the open giver, offering a one-off option to override the exclusions for that assignment (Q12).

#### Context

- A. Draw names (sheet / dialog). Entry: "Draw names now…", Home "everyone's ready". Scheduled draw runs automatically on the set date.
- B. Two follow-up actions use the same engine: Draw all names again… (full re-draw) and Give them someone… (blind assignment after the event). Both confirm first and never show a pair.

#### In scope — Dev tasks

- Show people count, wishlists in, exclusions (Edit); "This can't be undone"; "You won't see who got whom".
- Draw names (celebration button) → short deliberate progress moment → GCO-012.
- Draw is idempotent — safe to retry.
- Full re-draw, used when a blind re-match is impossible (GC-017) or when reopened joining closes (GCO-007): "Draw all names again for {exchange}? Everyone gets a new draw. Some people may get the same person." Only before the event. Got-it marks from the old draw are cleared for anyone whose person changes.
- Blind assignment, used after the event (GC-017): the system picks a person at random, never the giver and never an excluded pair. The confirmation says "Someone will end up with two givers. We won't say who."

#### Edge cases — Non-standard scenarios

- Under 3 people → blocked.
- Exclusions impossible → GCO-009.
- Interrupted / double tap → retry without double draw.
- Scheduled draw fires with people who have no wishlist → it still draws (Draw names warns their givers will have less to go on).
- Scheduled draw can't run (fewer than 3, or exclusions) → it tries once; the organiser is emailed and sees "Names couldn't be drawn" with Change join-by date / Edit exclusions. Changing the join-by date or draw time lets it try again.
- Two people may draw each other. Minimum 3 people.
- Nobody — organisers included — can read the pairs; each giver will see only their own person (GC-014).

#### RAIDS — Risks, Assumptions, Issues, Dependencies

- Risk (High): no admin view of pairs exists anywhere, including repairs and re-draws.

#### Content

- "Draw names for Family Christmas 2026?"
- "Draw all names again for {exchange}?"

### GCO-012 · Draw complete

**Updated 2026-11-22 (decided by Tobechukwu Olih, slice 10 owner decisions Q1 to Q12, docs/tasks/slice-10.md):** built as `/exchanges/[id]/drawn`, organiser only while names are drawn (everyone else gets Not available, Q10). "Everyone told" counts the emails actually queued: "{told} of {n} people, by email" (Q3), because a person can turn Names are drawn emails off. "Reveal who you got" shows only when the organiser takes part. Everyone taking part gets E19 ("Names are drawn"), which names nobody and carries the budget and gift day; an organiser who only organises gets E21, which names nobody and says "Everyone taking part has someone to buy for." (the count line "All {n} people taking part have been told" waits until the email claim carries the queued count, docs/progress.md item 113). Both follow the Names are drawn toggle (GC-026). Built; click-through still owed.

**Updated in v1.1:** adds the re-draw email and the changed-person note.

**As Organiser, I want to** confirm the draw worked without seeing any pair, **so that** I know everyone has been told.

#### Context

- A. Names drawn. Entry: Draw names success; scheduled draw notification; full re-draw success.

#### In scope — Dev tasks

- Everyone told (count); next date; Reveal who you got (if taking part) → GC-014; Back to exchange.
- Everyone in the exchange gets an email that names nobody: "Names are drawn for {exchange}. Open Unwrap to see who you're buying for. Only you will see it."
- After a full re-draw, the same email goes to everyone. People whose person changed get an added line: "Your person has changed." It never names the old or new person.
- After a blind re-match or assignment, only the giver affected is emailed: "Your person for {exchange} has changed. Open Unwrap to see who you're buying for now."

#### Edge cases — Non-standard scenarios

*None noted.*

#### RAIDS — Risks, Assumptions, Issues, Dependencies

*None noted.*

#### Content

- "Nobody can see who got whom, not even you."

### GCO-013 · Cancel exchange

**Updated in v1.1:** offers Hand over organising instead.

**Updated 2026-12-02 (slice 15, decided by Tobechukwu Olih, owner answers Q1–Q14, OC-1 to OC-6, C1):** Cancel exchange… is a button below the Organiser tools list on every organiser state (before the draw, after it, the blocked draw, the never-drawn block, and complete is excluded because nothing can change then); the only-2-left card and the Reopen sheet ("Cancel exchange instead…") reach it too (Q2). The sheet has three bodies: before the draw, after the draw ("The pairs stay unreadable, so nobody will ever see them"), and nobody else joined ("there's nobody to tell"), and "Hand over organising instead" shows only when someone else is taking part. Everyone else is emailed (E13) and there is no Activity event (Q7); pending join requests are declined silently (OC-1). The organiser lands on Exchanges with the toast "{exchange} is cancelled. Everyone was told." A cancelled exchange sits in Past as "Cancelled by {First}." with no reason, because none is stored (Q5). A person who was in it opens "{exchange} was cancelled", naming the canceller's first name (Q12); the organiser sees the same page (OC-3). E15 now ends ", or cancel the exchange" (Q14, OC-6).

**As Organiser, I want to** cancel an exchange and tell everyone, **so that** it ends cleanly.

#### Context

- A. Cancel exchange (sheet / dialog). Entry: "Cancel exchange…", the only-2-left block (GC-017), the never-drawn block (GCO-015).

#### In scope — Dev tasks

- Explain: everyone is told, wishlists stay with owners, can't be undone. No preview of the message in the confirmation.
- Cancel exchange / Keep exchange / Hand over organising instead (GCO-014), shown when at least one other person is taking part.
- Everyone else in the exchange is emailed the cancellation message (below); unsent nudges and scheduled reminders are stopped.
- Cancelling is possible after the draw too; the pairs stay unreadable.

#### Edge cases — Non-standard scenarios

- Participants opening it later → "{exchange} was cancelled" with "{First} cancelled it, and everyone in it was told. Your wishlist is still yours to use." (Q12). Someone who was never in it, or left, gets Not available.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

*None noted.*

#### Content

- "Amaka has cancelled Family Christmas 2026. Your wishlist is still yours to use."

### GCO-014 · Hand over organising

**Updated in v1.1:** in v1. Instant, can't be declined, can be passed on.

**Updated 2026-12-02 (slice 15, decided by Tobechukwu Olih, owner answers Q1–Q14, OC-1 to OC-6, C1):** Entry is the Organiser tools row "Hand over organising…" (shown only when someone else is taking part) and the Cancel sheet's "Hand over organising instead". The picker lists people taking part by name only, with no email: addresses show on Participants only (C1, a deviation from the board). Participants' emails, exclusions and join requests move to the new organiser, and the old organiser loses them (Q4); unsent organiser-only emails for the old organiser (E08, E15, E16) are cancelled (OC-2). The new organiser gets E14 and an Activity row, everyone else (the previous organiser included) gets "{name} is now the organiser" (Q6). An organiser who takes part stays on the exchange page with the toast "{First} is now the organiser. Everyone was told."; one who only organised leaves and lands on Exchanges with "{First} is now the organiser of {exchange}. You've left it." (Q10). The hand-over is refused once the exchange is cancelled or complete.

**As Organiser, I want to** make someone else the organiser, **so that** the exchange continues if I step away or delete my account.

#### Context

- A. Hand over organising (sheet / dialog). Entry: organiser tools "Hand over organising…", Cancel exchange "Hand over organising instead", Delete account "Choose a new organiser".
- B. Available until the exchange is complete. Hand-over gives no access to the draw.

#### In scope — Dev tasks

- Pick from people taking part (not pending requests, not people who left).
- Confirm: "Make {name} the organiser of {exchange}?" The hand-over is instant and can't be declined.
- The new organiser gets organiser tools and an email + Activity item: "You're now the organiser of {exchange}." Everyone else sees "{name} is now the organiser" in Activity. If the new organiser doesn't want the role, they hand it over to someone else the same way.
- The previous organiser, if taking part, stays as a participant. If they weren't taking part, they leave the exchange; the confirmation says "You'll leave {exchange}. {name} will be the organiser."
- Approval setting, exclusions and dates carry over unchanged.

#### Edge cases — Non-standard scenarios

- Nobody else is taking part → Hand over isn't offered; cancel is the only way out.
- New organiser leaves later → they must hand over first (GC-017).
- New organiser deletes their account → GC-028 applies to them.

#### RAIDS — Risks, Assumptions, Issues, Dependencies

- Risk (Low): someone made organiser against their wishes; mitigated by passing it on.

#### Content

- "You're now the organiser of {exchange}."
- "You'll leave {exchange}. {name} will be the organiser."

### GCO-015 · Complete exchange

**Updated in v1.1:** the organiser marks it complete, with an automatic close 7 days after the event; a never-drawn exchange needs a new event date before it can draw.

**Updated 2026-12-02 (slice 15, decided by Tobechukwu Olih, owner answers Q1–Q14, OC-1 to OC-6, C1):** The "Needs you now" card "Gifts were exchanged on {day}" with Mark as complete… appears once the gift day has ended and names were drawn, even while a repair is pending (OC-4, the same as the automatic close). The automatic close, and Mark as complete, also cancel the exchange's unsent emails. A member sees "Gifts were exchanged on {day} / This exchange closes on {day+7}" until then, and Leave is still offered. The complete page drops "You bought for {name}" (Q3, a deliberate deviation from the board: get_my_recipient refuses once complete); Your part is the list row only, Dates show Names drawn and Gifts exchanged, People have no See all, and there are no tools. The never-drawn block ("The event date has passed and names were never drawn." with Set a new event date and Cancel exchange…, and "Waiting for {organiser} to set new dates." for members) is built (Q13, OC-5); its meta and button wording are pending approval.

**As Organiser, I want to** see an exchange wrap up after the event day, **so that** past exchanges are tidy and I can start another.

#### Context

- A. Exchange detail, complete state. Shown as "Complete" in Exchanges.
- B. Only drawn exchanges complete.

#### In scope — Dev tasks

- After the gift day has ended (end of that day in the organiser's time zone; updated 2026-11-09, Tobechukwu Olih), the organiser sees Mark as complete… (confirms first). If not marked, the exchange completes automatically 7 days after the gift day ends.
- Between the event and completion, the exchange stays Active: leaving, pair repairs (GC-017), hand-over and got-it marks still work.
- On completion it moves to Past and is read-only: nothing can be edited, cancelled, left or fixed, and got-it marks can't change.
- Everyone in it gets Activity "{exchange} is complete."
- Exchange page: "Finished / Gifts were exchanged on {event}. / There's nothing left to do here. Your wishlist is still yours to use.", Your part ("Your list for this exchange"; "You bought for {name}" was dropped 2026-12-02, Q3), Dates, People. No tools.
- Start another; keep wishlist.

#### Edge cases — Non-standard scenarios

- Event date changed after completion → not possible; a complete exchange is read-only.
- Never drawn, event passed → stays in Active with a block for the organiser: "The event date has passed and names were never drawn." with Set a new event date (then the draw can run) / Cancel exchange…. Participants see "Waiting for {organiser} to set new dates."

#### RAIDS — Risks, Assumptions, Issues, Dependencies

*None noted.*

#### Content

- "Mark {exchange} as complete?"
- "The event date has passed and names were never drawn."
