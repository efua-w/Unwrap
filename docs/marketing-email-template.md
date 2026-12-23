# Unwrap Christmas marketing email — December 2026

One-time campaign email. Goal: get existing users to start a wishlist or run a gift exchange before Christmas (25 December 2026).

Send via Resend (or any bulk tool) to your confirmed user list. This is **not** a Supabase Auth template — it goes through your marketing sending tool, not through the Edge Function.

---

## Subject

```
Christmas is one week away — are you sorted?
```

## Preview text

```
Start an exchange or build your wishlist before 25 December.
```

---

## HTML body

Matches the E01/E02 layout: same card, fonts, colours and table structure.

```html
<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>Christmas is one week away — are you sorted?</title>
<link href="https://fonts.googleapis.com/css2?family=Bona+Nova:wght@400;700&amp;family=Plus+Jakarta+Sans:wght@400;700&amp;display=swap" rel="stylesheet">
<style>
  @import url('https://fonts.googleapis.com/css2?family=Bona+Nova:wght@400;700&family=Plus+Jakarta+Sans:wght@400;700&display=swap');
  body { margin: 0; padding: 0; background: #f7f7f7; }
  @media (max-width: 480px) {
    .uw-outer { padding: 16px 8px 24px !important; }
    .uw-pad  { padding-left: 20px !important; padding-right: 20px !important; }
    .uw-h   { font-size: 24px !important; }
    .uw-btn { font-size: 15px !important; }
  }
</style>
</head>
<body style="margin:0; padding:0; background:#f7f7f7;">
<!-- Preview text padding trick so it doesn't bleed into the body -->
<div style="display:none; max-height:0; overflow:hidden; mso-hide:all;">Start an exchange or build your wishlist before 25 December.&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f7f7f7;">
  <tr>
    <td class="uw-outer" align="center" style="padding:32px 24px 32px;">

      <!-- Card -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px; background:#ffffff; border-radius:16px;">

        <!-- Wordmark -->
        <tr>
          <td class="uw-pad" style="padding:32px 40px 16px;">
            <img src="https://unwrap.ink/unwrap-wordmark.svg" alt="Unwrap" width="97" height="38" style="display:block; border:0;">
          </td>
        </tr>

        <!-- Heading -->
        <tr>
          <td class="uw-pad uw-h" style="padding:8px 40px 16px; font-family:'Bona Nova', Georgia, Cambria, 'Times New Roman', serif; font-weight:400; font-size:30px; line-height:1.3; color:#191a1c;">One week to Christmas</td>
        </tr>

        <!-- Hero GIF — host the file publicly and replace the src URL before sending -->
        <tr>
          <td style="padding:0 0 8px;">
            <img src="https://unwrap.ink/emails/christmas-gift.gif" alt="" width="600" style="display:block; width:100%; max-width:600px; border:0; border-radius:0 0 0 0;">
          </td>
        </tr>

        <!-- Greeting -->
        <tr>
          <td class="uw-pad" style="padding:0 40px 16px; font-family:'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size:16px; line-height:1.5; color:#191a1c;">Hi {{first_name}},</td>
        </tr>

        <!-- Body -->
        <tr>
          <td class="uw-pad" style="padding:0 40px 16px; font-family:'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size:16px; line-height:1.5; color:#414347;">Christmas is on Saturday. If your group is still figuring out who buys for whom — Unwrap draws names and keeps the pairs secret, so no one accidentally finds out.</td>
        </tr>
        <tr>
          <td class="uw-pad" style="padding:0 40px 16px; font-family:'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size:16px; line-height:1.5; color:#414347;">And if people ask what you want this year — build a wishlist. Share the link. No awkward guessing.</td>
        </tr>

        <!-- Primary CTA: Start an exchange -->
        <tr>
          <td class="uw-pad" style="padding:8px 40px 8px;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td style="border-radius:12px; background:#191a1c;">
                  <a class="uw-btn" href="https://app.unwrap.ink/exchanges/new" target="_blank" style="display:inline-block; padding:14px 28px; font-family:'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size:16px; font-weight:700; line-height:1.4; color:#ffffff; text-decoration:none; border-radius:12px;">Start a gift exchange</a>
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <!-- Secondary CTA: Build a wishlist -->
        <tr>
          <td class="uw-pad" style="padding:4px 40px 24px;">
            <a href="https://app.unwrap.ink/wishlists/new" target="_blank" style="font-family:'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size:16px; line-height:1.5; color:#191a1c;">Or build a wishlist →</a>
          </td>
        </tr>

        <!-- Sign-off -->
        <tr>
          <td class="uw-pad" style="padding:0 40px 32px; font-family:'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size:16px; line-height:1.5; color:#191a1c;">Happy Christmas,<br>The Unwrap team</td>
        </tr>

      </table>
      <!-- /Card -->

      <!-- Footer -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">
        <tr>
          <td class="uw-pad" style="padding:24px 40px 0; font-family:'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size:14px; line-height:1.5; color:#6b6b6e;">You're getting this because you have an Unwrap account.<br><a href="{{unsubscribe_url}}" style="color:#6b6b6e;">Unsubscribe</a> · Unwrap · Secret Santa, without the spreadsheet</td>
        </tr>
      </table>
      <!-- /Footer -->

    </td>
  </tr>
</table>
</body>
</html>
```

---

## Plain-text version

```
Hi {{first_name}},

Christmas is on Saturday. If your group is still figuring out who buys for whom — Unwrap draws names and keeps the pairs secret, so no one accidentally finds out.

And if people ask what you want this year — build a wishlist. Share the link. No awkward guessing.

Start a gift exchange: https://app.unwrap.ink/exchanges/new

Or build a wishlist: https://app.unwrap.ink/wishlists/new

Happy Christmas,
The Unwrap team

---
You're getting this because you have an Unwrap account.
Unsubscribe: {{unsubscribe_url}}
Unwrap · Secret Santa, without the spreadsheet
```

---

## Notes before sending

- Replace `{{first_name}}` and `{{unsubscribe_url}}` with your sending tool's merge tag syntax (e.g. Resend Broadcasts uses `{{first_name}}`; Mailchimp uses `*|FNAME|*`).
- The CTA URLs point to `app.unwrap.ink`. Update if your app domain differs.
- An unsubscribe link is required for marketing email under CAN-SPAM and similar laws. Wire it up before sending.
- Send time: Thursday 18 December evening (WAT, UTC+1) catches people planning their weekend while there is still time to act before Christmas.
