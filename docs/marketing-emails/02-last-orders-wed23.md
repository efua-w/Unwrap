# 02. Last orders (Wed 23 December)

**Audience:** everyone with an Unwrap account
**Send:** Wednesday 23 December 2026, morning
**Subject:** Last orders. The sleigh is loading.
**Preview text:** Santa's sleigh gets loaded tomorrow night. Make sure your group is on it.

## Links used

| Where | URL |
|---|---|
| Draw names (primary button + text link) | `https://app.unwrap.ink/exchanges` |
| Add my wishlist (secondary button + text link) | `https://app.unwrap.ink/wishlists` |
| Manage email preferences | `https://app.unwrap.ink/profile/notifications` |
| Unsubscribe | `{{{RESEND_UNSUBSCRIBE_URL}}}` |

## Copy notes

- The cue draft said wishlists lock once names are drawn. They do not. A list can be
  attached after the draw, removed, and swapped (GC-010, user stories B/518/519), so that
  line is replaced with the true reason to act now: a giver sees the list the moment the
  draw happens.
- Pair secrecy is used as a selling point, not just a constraint. The organiser never sees
  who got whom, and the email says so.
- Nudging people with an empty list is real (`send_nudge`, Participants page), so it is
  safe to reference.
- No reminders are promised.

## HTML

```html
<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>Last orders. The sleigh is loading.</title>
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
<div style="display:none; max-height:0; overflow:hidden; mso-hide:all;">Santa's sleigh gets loaded tomorrow night. Make sure your group is on it.&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>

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
          <td class="uw-pad uw-h" style="padding:8px 40px 16px; font-family:'Bona Nova', Georgia, Cambria, 'Times New Roman', serif; font-weight:400; font-size:30px; line-height:1.3; color:#191a1c;">The sleigh is loading</td>
        </tr>

        <!-- Greeting -->
        <tr>
          <td class="uw-pad" style="padding:0 40px 16px; font-family:'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size:16px; line-height:1.5; color:#191a1c;">Hi {{{contact.first_name|there}}},</td>
        </tr>

        <!-- Intro -->
        <tr>
          <td class="uw-pad" style="padding:0 40px 24px; font-family:'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size:16px; line-height:1.5; color:#414347;">Christmas is on Friday, which means Santa's sleigh gets loaded tomorrow night and anything still sitting in a group chat is not making it aboard. If your group has not drawn names yet, tonight is the night. Draw now and everyone finds out who they are buying for while the shops are still worth visiting.</td>
        </tr>

        <!-- Divider -->
        <tr>
          <td class="uw-pad" style="padding:0 40px 20px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr><td style="border-top:1px solid #ebebeb;"></td></tr>
            </table>
          </td>
        </tr>

        <!-- Section: Draw names -->
        <tr>
          <td class="uw-pad" style="padding:0 40px 8px; font-family:'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size:11px; font-weight:700; line-height:1.4; letter-spacing:0.08em; color:#6b6b6e; text-transform:uppercase;">Running one this year</td>
        </tr>
        <tr>
          <td class="uw-pad" style="padding:0 40px 16px; font-family:'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size:16px; line-height:1.5; color:#414347;">One tap and the names go out. Everyone gets told privately, and the pairs stay hidden from everybody, you included, so the surprise survives all the way to the day.</td>
        </tr>
        <tr>
          <td class="uw-pad" style="padding:0 40px 8px; font-family:'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size:14px; line-height:1.5; color:#6b6b6e;">A few people still have an empty list? Give them a nudge from Participants before you draw.</td>
        </tr>
        <!-- CTA: Draw names (primary) -->
        <tr>
          <td class="uw-pad" style="padding:8px 40px 16px;">
            <a href="https://app.unwrap.ink/exchanges" target="_blank" style="display:inline-block; background:#191a1c; color:#ffffff; border-radius:999px; padding:14px 24px; font-family:'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size:16px; font-weight:700; line-height:1.5; text-decoration:none;">Draw names</a>
          </td>
        </tr>
        <tr>
          <td class="uw-pad" style="padding:0 40px 24px; font-family:'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size:14px; line-height:1.5; color:#6b6b6e;">Button not working? Paste this link into your browser:<br><a href="https://app.unwrap.ink/exchanges" style="color:#191a1c; word-break:break-all;">https://app.unwrap.ink/exchanges</a></td>
        </tr>

        <!-- Divider -->
        <tr>
          <td class="uw-pad" style="padding:0 40px 20px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr><td style="border-top:1px solid #ebebeb;"></td></tr>
            </table>
          </td>
        </tr>

        <!-- Section: Wishlist -->
        <tr>
          <td class="uw-pad" style="padding:0 40px 8px; font-family:'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size:11px; font-weight:700; line-height:1.4; letter-spacing:0.08em; color:#6b6b6e; text-transform:uppercase;">Just taking part</td>
        </tr>
        <tr>
          <td class="uw-pad" style="padding:0 40px 16px; font-family:'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size:16px; line-height:1.5; color:#414347;">Put a few things on your list before the draw and whoever gets your name sees them the second it happens. You can keep adding right up to the day, so start with three and come back when inspiration strikes.</td>
        </tr>
        <!-- CTA: Add my wishlist (secondary) -->
        <tr>
          <td class="uw-pad" style="padding:8px 40px 16px;">
            <a href="https://app.unwrap.ink/wishlists" target="_blank" style="display:inline-block; background:#ffffff; color:#191a1c; border-radius:999px; padding:13px 24px; border:1px solid #191a1c; font-family:'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size:16px; font-weight:700; line-height:1.5; text-decoration:none;">Add my wishlist</a>
          </td>
        </tr>
        <tr>
          <td class="uw-pad" style="padding:0 40px 24px; font-family:'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size:14px; line-height:1.5; color:#6b6b6e;">Button not working? Paste this link into your browser:<br><a href="https://app.unwrap.ink/wishlists" style="color:#191a1c; word-break:break-all;">https://app.unwrap.ink/wishlists</a></td>
        </tr>

        <!-- Already sorted -->
        <tr>
          <td class="uw-pad" style="padding:0 40px 32px; font-family:'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size:16px; line-height:1.5; color:#414347;">Names drawn and list filled already? You are ahead of the reindeer. Go and enjoy the biscuits.</td>
        </tr>

        <!-- Sign-off -->
        <tr>
          <td class="uw-pad" style="padding:0 40px 32px; font-family:'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size:16px; line-height:1.5; color:#191a1c; border-top:1px solid #ebebeb;">
            <div style="padding-top:24px;">Happy gifting,<br>The Unwrap team</div>
          </td>
        </tr>

      </table>
      <!-- /Card -->

      <!-- Footer -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">
        <tr>
          <td class="uw-pad" style="padding:24px 40px 0; font-family:'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size:14px; line-height:1.5; color:#6b6b6e;">You're getting this because you have an Unwrap account.<br><a href="https://app.unwrap.ink/profile/notifications" style="color:#6b6b6e;">Manage email preferences</a> &nbsp;&middot;&nbsp; <a href="{{{RESEND_UNSUBSCRIBE_URL}}}" style="color:#6b6b6e;">Unsubscribe</a><br>Unwrap &middot; Secret Santa, without the spreadsheet</td>
        </tr>
      </table>
      <!-- /Footer -->

    </td>
  </tr>
</table>
</body>
</html>
```

## Plain text version

```text
Subject: Last orders. The sleigh is loading.
Preview text: Santa's sleigh gets loaded tomorrow night. Make sure your group is on it.

---

Unwrap

The sleigh is loading

Hi {{{contact.first_name|there}}},

Christmas is on Friday, which means Santa's sleigh gets loaded tomorrow night and anything
still sitting in a group chat is not making it aboard. If your group has not drawn names
yet, tonight is the night. Draw now and everyone finds out who they are buying for while
the shops are still worth visiting.

RUNNING ONE THIS YEAR
One tap and the names go out. Everyone gets told privately, and the pairs stay hidden from
everybody, you included, so the surprise survives all the way to the day.

A few people still have an empty list? Give them a nudge from Participants before you draw.

Draw names: https://app.unwrap.ink/exchanges

JUST TAKING PART
Put a few things on your list before the draw and whoever gets your name sees them the
second it happens. You can keep adding right up to the day, so start with three and come
back when inspiration strikes.

Add my wishlist: https://app.unwrap.ink/wishlists

Names drawn and list filled already? You are ahead of the reindeer. Go and enjoy the
biscuits.

Happy gifting,
The Unwrap team

---

You're getting this because you have an Unwrap account.
Manage email preferences: https://app.unwrap.ink/profile/notifications
Unsubscribe: {{{RESEND_UNSUBSCRIBE_URL}}}

Unwrap · Secret Santa, without the spreadsheet
```
