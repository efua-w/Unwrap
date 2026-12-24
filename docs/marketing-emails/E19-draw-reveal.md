# E19 — Draw reveal email

Transactional. Sent to every participant when names are drawn for an exchange. Not a marketing email — it is enqueued automatically by the draw function and delivered by the `send-emails` edge function.

---

## Subject

```
Names are drawn for {exchange name}
```

## Preview text

```
Find out who you're buying for. Only you will see it.
```

---

## Body

**Heading:** Names are drawn

Hi {name},

Names have been drawn for {exchange name}. Open Unwrap to see who you're buying for. Only you will see it, not even {organiser name}.

> *If the reader is the organiser, the "not even {name}" clause is omitted.*
> *If the reader's person changed since a previous draw, an extra line is added: "Your person has changed." — no names are revealed.*

**CTA:** Reveal who you got → `https://app.unwrap.ink/exchanges/{id}/reveal`

**Tip:** Tip: make sure nobody's looking over your shoulder.

Happy gifting,
Unwrap

---

You're getting this because you're taking part in {exchange name}.
[Manage email settings](https://app.unwrap.ink/profile/notifications)

---

## Incident — 23 December 2026

Exchange **Alpha Bravo's Secret Santa** (`79179f90-0f0f-4024-9ff3-5f98f51f8826`).

Draw made at **12:35 UTC**. All 10 E19 emails failed with `resend_403` (invalid Resend API key). Each row hit 5 attempts and was cancelled at **13:00 UTC**.

Rows were manually reset at **~21:20 UTC** and all 10 delivered successfully at **21:21 UTC**.

| Recipient | Sent at (UTC) |
|---|---|
| lariemmanuel@outlook.com | 21:21:01 |
| yommyfatusin@gmail.com | 21:21:01 |
| ogbe5x@gmail.com | 21:21:01 |
| ifeihotu@gmail.com | 21:21:01 |
| chiomanjoku2002@gmail.com | 21:21:02 |
| kehindemabel2003@gmail.com | 21:21:02 |
| ajibosetemitopeh2@gmail.com | 21:21:02 |
| okunubi50@gmail.com | 21:21:02 |
| chibuokeprince@gmail.com | 21:21:02 |
| emuesiriogbevire30@gmail.com | 21:21:02 |

**Root cause:** Resend API key was invalid/expired. Fix: rotate the key in Resend and update `RESEND_API_KEY` in Supabase Edge Function secrets.

**Recovery steps used:**
1. Identify failed rows via `private.email_outbox` (`resend_403`, `attempts = 5`, `cancelled_at` set).
2. Reset rows: set `attempts = 0`, `cancelled_at = null`, `claimed_until = null`, `last_error_code = null`, `send_after = now()`.
3. Cron job picked them up on the next tick and delivered all 10.
