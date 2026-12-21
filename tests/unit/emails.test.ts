import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { budgetLabel, type BudgetRange } from "../../lib/money/budget.ts";
import { formatDayTime, zoneShortName, formatDay } from "../../lib/dates/format.ts";
import { budgetText, formatGiftDay, formatMoment } from "../../supabase/functions/_shared/emails/dates.ts";
import { escapeHtml, firstName, oneLine } from "../../supabase/functions/_shared/emails/escape.ts";
import { cleanBaseUrl, exchangeLink, inviteLink, notificationsLink, participantsLink, recipientLink, revealLink } from "../../supabase/functions/_shared/emails/links.ts";
import { renderEmail } from "../../supabase/functions/_shared/emails/render.ts";
import { EMAIL_TEMPLATES, type EmailTemplate, type RenderInput } from "../../supabase/functions/_shared/emails/types.ts";
import { bearerToken, secretsMatch } from "../../supabase/functions/send-emails/auth.ts";
import { buildExportAttachment, parseDueRow, runSender, type Ports } from "../../supabase/functions/send-emails/process.ts";

const BASE = "https://unwrap.ink";
const EX = "0b9d6e0e-6b4b-4a3c-9d57-1d3f6a1d2c11";
const JOIN_BY = "2026-11-27T17:00:00Z";
const TOKEN = "0123456789abcdef0123456789abcdef";

const noOther = (t: EmailTemplate) => ["E09", "E12", "E15", "E21", "E23", "E24", "E25", "E26"].includes(t);
const hasDetails = (t: EmailTemplate) => t === "E06" || t === "E19" || t === "E21" || t === "E22" || t === "E24";

function input(template: EmailTemplate, over: Partial<RenderInput> = {}): RenderInput {
  return {
    template,
    toName: "Tolu Adeyemi",
    toEmail: "tolu@example.com",
    exchangeId: EX,
    exchangeName: "Family Christmas 2026",
    otherName: noOther(template) ? null : "Chidi Okeke",
    inviteToken: template === "E06" ? TOKEN : null,
    toTimezone: "Africa/Lagos",
    budgetMinKobo: hasDetails(template) ? 1_000_000 : null,
    budgetMaxKobo: hasDetails(template) ? 2_000_000 : null,
    joinByAt: template === "E06" || template === "E15" || template === "E23" ? JOIN_BY : null,
    giftDay: hasDetails(template) ? "2026-12-24" : null,
    note: template === "E06" ? "Let's keep it fun this year." : null,
    scheduleMode: template === "E10" ? "at_join_by" : null,
    scheduleAt: template === "E10" ? JOIN_BY : null,
    peopleCount: template === "E21" ? 6 : template === "E15" ? 2 : null,
    revealed: template === "E24" ? false : null,
    changes: template === "E11" ? [] : null,
    ...over,
  };
}

describe("escaping (AC-14)", () => {
  it("escapes the five HTML characters", () => {
    expect(escapeHtml(`<a href="x">Tom & 'Jo'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;Tom &amp; &#39;Jo&#39;&lt;/a&gt;");
  });

  it.each(EMAIL_TEMPLATES)("%s never lets a typed name become markup", (template) => {
    const hostile = `<script>alert(1)</script>"><img src=x>`;
    const { html } = renderEmail(
      input(template, { toName: hostile, exchangeName: hostile, otherName: noOther(template) ? null : hostile }),
      BASE,
    );
    // WHY compared with a plain name: the layout carries its own logo <img>, so the check is that the typed name adds no tag.
    const plain = renderEmail(input(template, { toName: "Ada", exchangeName: "Ada", otherName: noOther(template) ? null : "Ada" }), BASE).html;
    const imgs = (s: string) => s.split("<img").length - 1;
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img src=x>");
    expect(imgs(html)).toBe(imgs(plain));
    expect(html).toContain("&lt;script&gt;");
  });

  it("keeps a subject on one line", () => {
    const { subject } = renderEmail(input("E12", { exchangeName: "Line one\r\nBcc: x@example.com" }), BASE);
    expect(subject).not.toMatch(/[\r\n]/);
    expect(oneLine("  a \n b ")).toBe("a b");
  });

  it("greets by first name", () => {
    expect(firstName("  Tolu   Adeyemi ")).toBe("Tolu");
    expect(renderEmail(input("E12"), BASE).html).toContain("Hi Tolu,");
    expect(renderEmail(input("E12", { toName: null }), BASE).html).toContain("Hi there,");
    expect(renderEmail(input("E06", { toName: "Ignored" }), BASE).html).toContain("Hi there,");
  });
});

describe("E06 details (round 3, owner 2026-11-17)", () => {
  it.each([
    ["Africa/Lagos", "Fri 27 Nov, 6:00 pm WAT"],
    ["Europe/London", "Fri 27 Nov, 5:00 pm GMT"],
    ["America/New_York", "Fri 27 Nov, 12:00 pm GMT-5"],
  ])("shows join-by in %s with its zone label", (zone, expected) => {
    expect(formatMoment(JOIN_BY, zone)).toBe(expected);
    const { html, text } = renderEmail(input("E06", { toTimezone: zone }), BASE);
    expect(html).toContain(expected);
    expect(text).toContain(`Join by: ${expected}`);
  });

  it("moves to the next day for a zone ahead of UTC, and matches the app's own formatter", () => {
    expect(formatMoment(JOIN_BY, "Pacific/Auckland")).toMatch(/^Sat 28 Nov, 6:00 am /);
    for (const zone of ["Africa/Lagos", "Europe/London", "America/New_York", "Asia/Kolkata", "Pacific/Auckland"]) {
      const date = new Date(JOIN_BY);
      expect(formatMoment(JOIN_BY, zone)).toBe(`${formatDayTime(date, zone)} ${zoneShortName(date, zone)}`);
    }
  });

  it("an unknown zone name falls back to UTC instead of failing", () => {
    expect(formatMoment(JOIN_BY, "Not/AZone")).toBe("Fri 27 Nov, 5:00 pm UTC");
  });

  it("shows the gift day as the stored date, whatever the zone", () => {
    expect(formatGiftDay("2026-12-24")).toBe("Thu 24 Dec");
    expect(formatGiftDay("2026-12-24")).toBe(formatDay(new Date(Date.UTC(2026, 11, 24, 12)), "UTC"));
    for (const zone of ["Pacific/Auckland", "America/Los_Angeles"]) {
      expect(renderEmail(input("E06", { toTimezone: zone }), BASE).html).toContain("Thu 24 Dec");
    }
    expect(formatGiftDay("not a date")).toBeNull();
  });

  it("budget labels match the app's", () => {
    const ranges: BudgetRange[] = [
      { minKobo: 500_000, maxKobo: 1_000_000 },
      { minKobo: 1_000_000, maxKobo: 2_000_000 },
      { minKobo: 2_000_000, maxKobo: 5_000_000 },
      { minKobo: 5_000_000, maxKobo: null },
    ];
    for (const range of ranges) expect(budgetText(range.minKobo, range.maxKobo)).toBe(budgetLabel(range));
    expect(budgetText(null, null)).toBeNull();
  });

  it("shows budget, join-by, gift day and the organiser's note, in the board's order", () => {
    const { html } = renderEmail(input("E06"), BASE);
    const at = ["Budget per gift", "₦10,000 to ₦20,000", "Join by", "Fri 27 Nov, 6:00 pm WAT", "Gift day", "Thu 24 Dec", "A note from Chidi", "Let&#39;s keep it fun this year."].map((t) => html.indexOf(t));
    expect(at.every((i) => i > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it("leaves out a row whose value is missing, and a blank note", () => {
    const { html } = renderEmail(input("E06", { budgetMinKobo: null, budgetMaxKobo: null, joinByAt: "garbage", giftDay: null, note: "   " }), BASE);
    for (const label of ["Budget per gift", "Join by", "Gift day", "A note from"]) expect(html).not.toContain(label);
  });

  it("escapes the note and keeps its line breaks", () => {
    const { html } = renderEmail(input("E06", { note: "<b>Hi</b>\nBring snacks" }), BASE);
    expect(html).toContain("&lt;b&gt;Hi&lt;/b&gt;<br>Bring snacks");
    expect(html).not.toContain("<b>Hi");
  });

  it("only E06 carries the details, and nothing promises the draw or a reminder", () => {
    for (const template of ["E07", "E08", "E09", "E12"] as const) {
      const { html } = renderEmail(input(template, { budgetMinKobo: 1_000_000, budgetMaxKobo: 2_000_000, joinByAt: JOIN_BY, giftDay: "2026-12-24", note: "A note" }), BASE);
      expect(html).not.toMatch(/Budget per gift|Join by|Gift day|A note from/);
    }
    for (const out of Object.values(renderEmail(input("E06"), BASE))) {
      expect(out).not.toMatch(/Names drawn|we draw names|remind|draw date|automatically/i);
    }
  });
});

describe("E11 details-changed never renders an empty body (reviewer R1-2, 2026-12-14)", () => {
  // WHY these two cases must drop the row entirely: budgetText(null, *) is null, so a budget turned
  // on (no budget -> a range) or off (a range -> no budget) can never satisfy render.ts's own
  // "label && wasText && nowText" rule. The actual non-send guarantee (no E11 queued, no
  // details_changed event written) lives in update_exchange (DB), covered by
  // supabase/tests/security/410_update_exchange.sql tests 18-21.
  it("budget turned on (no budget -> a range) renders no Budget row", () => {
    const { html, text } = renderEmail(
      input("E11", { changes: [{ field: "budget", was: { min: null, max: null }, now: { min: 1_000_000, max: 2_000_000 } }] }),
      BASE,
    );
    expect(html).not.toContain(">Budget<");
    expect(html).not.toContain("Was");
    expect(text).not.toMatch(/^Budget:/m);
  });

  it("budget turned off (a range -> no budget) renders no Budget row", () => {
    const { html, text } = renderEmail(
      input("E11", { changes: [{ field: "budget", was: { min: 1_000_000, max: 2_000_000 }, now: { min: null, max: null } }] }),
      BASE,
    );
    expect(html).not.toContain(">Budget<");
    expect(html).not.toContain("Was");
    expect(text).not.toMatch(/^Budget:/m);
  });

  it("a real budget-range change (both sides set) still renders its Was/Now row", () => {
    const { html, text } = renderEmail(
      input("E11", { changes: [{ field: "budget", was: { min: 500_000, max: 1_000_000 }, now: { min: 1_000_000, max: 2_000_000 } }] }),
      BASE,
    );
    expect(html).toContain(">Budget<");
    expect(html).toContain("Was ₦5,000 to ₦10,000<br>Now ₦10,000 to ₦20,000");
    expect(text).toContain("Budget: Was ₦5,000 to ₦10,000\nNow ₦10,000 to ₦20,000");
  });

  it("a gift-day change alongside a no-budget-involved budget change still has something to show", () => {
    const { html } = renderEmail(
      input("E11", {
        changes: [
          { field: "budget", was: { min: null, max: null }, now: { min: 1_000_000, max: 2_000_000 } },
          { field: "gift_day", was: "2026-12-20", now: "2026-12-24" },
        ],
      }),
      BASE,
    );
    expect(html).not.toContain(">Budget<");
    expect(html).toContain(">Gift day<");
    expect(html).toContain("Was Sun 20 Dec<br>Now Thu 24 Dec");
  });
});

describe("links (Q5)", () => {
  it("builds each link on the base URL from an existing route", () => {
    expect(inviteLink(BASE, TOKEN)).toBe(`${BASE}/i/${TOKEN}`);
    expect(exchangeLink(BASE, EX)).toBe(`${BASE}/exchanges/${EX}`);
    expect(participantsLink(BASE, EX)).toBe(`${BASE}/exchanges/${EX}/participants`);
    expect(notificationsLink(BASE)).toBe(`${BASE}/profile/notifications`);
  });

  it("drops any path on the base and refuses other schemes", () => {
    expect(cleanBaseUrl("https://unwrap.ink/some/path/")).toBe("https://unwrap.ink");
    expect(() => cleanBaseUrl("javascript:alert(1)")).toThrow();
  });

  it("refuses a malformed id or token", () => {
    expect(() => exchangeLink(BASE, "../../x")).toThrow();
    expect(() => inviteLink(BASE, "abc")).toThrow();
  });

  it("uses the right link in each email", () => {
    expect(renderEmail(input("E06"), BASE).html).toContain(`href="${BASE}/i/${TOKEN}"`);
    expect(renderEmail(input("E07"), BASE).html).toContain(`href="${BASE}/exchanges/${EX}"`);
    expect(renderEmail(input("E08"), BASE).html).toContain(`href="${BASE}/exchanges/${EX}/participants"`);
    expect(renderEmail(input("E09"), BASE).html).toContain(`href="${BASE}/exchanges/${EX}"`);
    expect(renderEmail(input("E12"), BASE).html).not.toContain(`${BASE}/exchanges`);
  });

  it("fails a render with a missing token instead of sending a broken link", () => {
    expect(() => renderEmail(input("E06", { inviteToken: null }), BASE)).toThrow();
  });
});

describe("content (AC-2, AC-3, AC-15)", () => {
  it("has no stop-invites or unsubscribe link (Q6) and no promise of a later slice (Q9)", () => {
    for (const template of EMAIL_TEMPLATES) {
      const { html, text } = renderEmail(input(template), BASE);
      // WHY E10 may say "reminder": its board footer is "{Organiser} sent you a reminder in {exchange}" (the nudge
      // itself); the other templates promise none, and no template links to unsubscribe or settings it lacks.
      const banned = template === "E10" ? /stop invite emails|unsubscribe|auto-?close|Wishlists in/i : /stop invite emails|unsubscribe|reminder|auto-?close|Wishlists in/i;
      for (const out of [html, text]) {
        expect(out).not.toMatch(banned);
      }
    }
  });

  it("E07 and E08 carry the settings link, and E06, E09 and E12 do not", () => {
    const settings = `${BASE}/profile/notifications`;
    expect(renderEmail(input("E07"), BASE).html).toContain(settings);
    expect(renderEmail(input("E08"), BASE).html).toContain(settings);
    for (const template of ["E06", "E09", "E10", "E12"] as const) {
      expect(renderEmail(input(template), BASE).html).not.toContain(settings);
    }
  });

  it("E09 and E12 name no organiser, reason or other person", () => {
    for (const template of ["E09", "E12"] as const) {
      const { html, subject } = renderEmail(input(template, { otherName: "Amaka Obi" }), BASE);
      expect(html + subject).not.toContain("Amaka");
    }
    expect(renderEmail(input("E12"), BASE).html).not.toMatch(/organi[sz]er|removed by/i);
  });

  it("only E06 prints an address, and only the recipient's own", () => {
    for (const template of EMAIL_TEMPLATES) {
      const { html, text } = renderEmail(input(template), BASE);
      const found = [...(html + text).matchAll(/[\w.+-]+@[\w-]+\.[\w.-]+/g)].map((m) => m[0]);
      if (template === "E06") expect(new Set(found)).toEqual(new Set(["tolu@example.com"]));
      else expect(found).toEqual([]);
    }
  });

  it("uses the board subjects", () => {
    expect(renderEmail(input("E06"), BASE).subject).toBe("Chidi invited you to Family Christmas 2026");
    expect(renderEmail(input("E07"), BASE).subject).toBe("Chidi joined Family Christmas 2026");
    expect(renderEmail(input("E08"), BASE).subject).toBe("Chidi wants to join Family Christmas 2026");
    expect(renderEmail(input("E09"), BASE).subject).toBe("You're in Family Christmas 2026");
    expect(renderEmail(input("E12"), BASE).subject).toBe("You're no longer in Family Christmas 2026");
    expect(renderEmail(input("E10"), BASE).subject).toBe("Chidi is waiting on your wishlist");
  });
});

describe("E10 Nudge (GCO-008, board Email-E10)", () => {
  it("is the board's email for an automatic draw, in the recipient's zone", () => {
    const { subject, preview, html, text } = renderEmail(input("E10"), BASE);
    expect(subject).toBe("Chidi is waiting on your wishlist");
    expect(preview).toBe("Add it before names are drawn on Fri 27 Nov, 6:00 pm WAT.");
    for (const out of [html, text]) {
      expect(out).toContain("Add your wishlist for Family Christmas 2026");
      expect(out).toContain("Hi Tolu,");
      expect(out).toContain("Chidi is waiting on your wishlist for Family Christmas 2026. Names are drawn on Fri 27 Nov, 6:00 pm WAT.");
      expect(out).toContain("A wishlist gives whoever draws your name a few ideas, so you get something you&#39;ll actually like. Only they will see it.".replace("&#39;", out === text ? "'" : "&#39;"));
      expect(out).toContain("You&#39;re getting this because Chidi sent you a reminder in Family Christmas 2026.".replace("&#39;", out === text ? "'" : "&#39;"));
    }
    expect(html).toContain("Add my wishlist");
    expect(html).toContain(`${BASE}/exchanges/${EX}`);
  });

  it("says when the organiser is ready for a manual draw, with no day", () => {
    const { preview, html } = renderEmail(input("E10", { scheduleMode: "organiser_chooses", scheduleAt: null }), BASE);
    expect(html).toContain("Names are drawn when Chidi is ready.");
    expect(html).not.toMatch(/Names are drawn on/);
    expect(preview).not.toMatch(/Fri|Nov/);
  });

  it("falls back to 'The organiser' when the name is gone, and never throws on a bad date", () => {
    const { subject, html } = renderEmail(input("E10", { otherName: null, scheduleAt: "garbage" }), BASE);
    expect(subject).toBe("The organiser is waiting on your wishlist");
    expect(html).toContain("Names are drawn when The organiser is ready.");
  });

  it("escapes the organiser's name and the exchange name", () => {
    const { html } = renderEmail(input("E10", { otherName: "<i>Amaka</i> Obi", exchangeName: "<b>X</b>" }), BASE);
    expect(html).not.toContain("<i>Amaka");
    expect(html).not.toContain("<b>X");
  });

  it("has no unsubscribe or settings link and prints no address", () => {
    const { html, text } = renderEmail(input("E10"), BASE);
    expect(html + text).not.toMatch(/unsubscribe|notifications/i);
    expect([...(html + text).matchAll(/[\w.+-]+@[\w-]+\.[\w.-]+/g)]).toEqual([]);
  });

  it("the sender reads the schedule from the claim for E10", () => {
    const parsed = parseDueRow({
      id: "r1", template: "E10", to_email: "tolu@example.com", to_name: "Tolu Adeyemi", to_timezone: "Africa/Lagos",
      exchange_id: EX, exchange_name: "Family Christmas 2026", other_name: "Chidi Okeke", attempts: 0,
      draw_mode: "at_join_by", draw_at: JOIN_BY,
    });
    expect(parsed.row?.scheduleMode).toBe("at_join_by");
    expect(parsed.row?.scheduleAt).toBe(JOIN_BY);
  });
});

describe("E19 and E21 Names are drawn (GCO-012, boards Email-E19 and Email-E21)", () => {
  it("E19 is the board's email and links to Reveal", () => {
    const { subject, preview, html, text } = renderEmail(input("E19"), BASE);
    expect(subject).toBe("Names are drawn for Family Christmas 2026");
    expect(preview).toBe("Find out who you're buying for. Only you will see it.");
    expect(html).toContain("Names have been drawn for Family Christmas 2026. Open Unwrap to see who you&#39;re buying for. Only you will see it, not even Chidi.");
    expect(html).toContain("Budget per gift");
    expect(html).toContain("Thu 24 Dec");
    expect(html).toContain("Reveal who you got");
    expect(html).toContain(`href="${revealLink(BASE, EX)}"`);
    expect(html).toContain("Tip: make sure nobody&#39;s looking over your shoulder.");
    expect(html).toContain(`${BASE}/profile/notifications`);
    expect(text).toContain("Reveal who you got: " + revealLink(BASE, EX));
  });

  it("E19 to the organiser says only 'Only you will see it.'", () => {
    const { html } = renderEmail(input("E19", { toName: "Chidi Okeke", otherName: "Chidi Okeke" }), BASE);
    expect(html).toContain("Only you will see it.");
    expect(html).not.toContain("not even");
  });

  it("E21 links to the exchange and never claims a count of people told", () => {
    const { subject, preview, html } = renderEmail(input("E21"), BASE);
    expect(subject).toBe("Names are drawn for Family Christmas 2026");
    expect(preview).toBe("Everyone has someone to buy for.");
    expect(html).toContain("Everyone taking part has someone to buy for.");
    expect(html).not.toContain("have been told");
    expect(html).not.toContain("All 6 people");
    expect(html).toContain("Nobody can see who got whom, not even you.");
    expect(html).toContain("View exchange");
    expect(html).toContain(`href="${exchangeLink(BASE, EX)}"`);
    expect(html).not.toContain("/reveal");
  });

  it("E21 reads the same without a count", () => {
    const { html } = renderEmail(input("E21", { peopleCount: null }), BASE);
    expect(html).toContain("Everyone taking part has someone to buy for.");
  });

  it("the sender reads the people count from the claim", () => {
    const parsed = parseDueRow({
      id: "r1", template: "E21", to_email: "chidi@example.com", to_name: "Chidi Okeke", to_timezone: "Africa/Lagos",
      exchange_id: EX, exchange_name: "Family Christmas 2026", attempts: 0, budget_min_kobo: 1_000_000, budget_max_kobo: 2_000_000, gift_day: "2026-12-24",
      people_count: 6,
    });
    expect(parsed.row?.peopleCount).toBe(6);
    expect(parsed.row?.budgetMinKobo).toBe(1_000_000);
    expect(parsed.row?.budgetMaxKobo).toBe(2_000_000);
  });
});

describe("E15, E23 and E24 (slice 12; boards Email-E15, -E23, -E24)", () => {
  const FORGE = "Forged Person";
  // WHY: the layout escapes an apostrophe as &#39;, so compare the readable text.
  const readable = (html: string) => html.replace(/&#39;/g, "'");

  it("E15 for too few people is the board's body, in the organiser's zone, without a retry promise", () => {
    const { subject, preview, html, text } = renderEmail(input("E15"), BASE);
    expect(subject).toBe("Names couldn't be drawn for Family Christmas 2026");
    expect(preview).toBe("No names were drawn.");
    for (const out of [readable(html), text]) {
      expect(out).toContain("We couldn't draw names");
      expect(out).toContain("Hi Tolu,");
      expect(out).toContain(
        "We tried to draw names for Family Christmas 2026 at Fri 27 Nov, 6:00 pm WAT, but couldn't. Only 2 people are taking part, and a draw needs at least 3.",
      );
      expect(out).not.toMatch(/try again|we'll try|later/i);
    }
    expect(html).toContain(`href="${exchangeLink(BASE, EX)}"`);
    expect(html).toContain("View exchange");
  });

  it("E15 switches on the count: 3 or more means the exclusions wording", () => {
    const { html, text } = renderEmail(input("E15", { peopleCount: 3 }), BASE);
    expect(readable(html)).toContain("With the exclusion pairs you set, there's no way to give everyone a person.");
    expect(html).toContain("Fix the draw");
    expect(html).not.toMatch(/Only \d|at least 3/);
    expect(text).not.toContain("Only 3");
  });

  it("E15 reads well for nobody, one person and an unknown count or time", () => {
    expect(renderEmail(input("E15", { peopleCount: 0 }), BASE).html).toContain("Nobody is taking part, and a draw needs at least 3 people.");
    expect(renderEmail(input("E15", { peopleCount: 1 }), BASE).html).toContain("Only 1 person is taking part, and a draw needs at least 3.");
    expect(renderEmail(input("E15", { peopleCount: null }), BASE).html).toContain("Not enough people are taking part");
    expect(readable(renderEmail(input("E15", { joinByAt: "garbage" }), BASE).html)).toContain(
      "We tried to draw names for Family Christmas 2026, but couldn't.",
    );
  });

  it("E15 is always sent: no settings or unsubscribe link, and it shows the draw time in the reader's own zone", () => {
    const { html, text } = renderEmail(input("E15", { toTimezone: "Europe/London" }), BASE);
    expect(html + text).not.toMatch(/notifications|unsubscribe|Manage email settings/i);
    expect(html).toContain("Fri 27 Nov, 5:00 pm GMT");
  });

  it("E23 is the board's email: join-by in the reader's zone with its label, link to the exchange, settings link", () => {
    const { subject, preview, html, text } = renderEmail(input("E23"), BASE);
    const out = readable(html);
    expect(subject).toBe("Add your wishlist before tomorrow");
    expect(preview).toBe("Joining for Family Christmas 2026 closes Fri 27 Nov, 6:00 pm WAT.");
    expect(out).toContain("One day left to add your wishlist");
    expect(out).toContain("Joining for Family Christmas 2026 closes on Fri 27 Nov, 6:00 pm WAT, and you haven't added a wishlist yet.");
    expect(out).toContain("Add a few ideas so whoever draws your name knows what you'd like. It takes a minute, and only they will see it.");
    expect(out).toContain("Add my wishlist");
    expect(out).toContain(`href="${exchangeLink(BASE, EX)}"`);
    expect(out).toContain("You're getting this because you're taking part in Family Christmas 2026 and haven't added a wishlist.");
    expect(out).toContain(`${BASE}/profile/notifications`);
    expect(text).toContain("Manage email settings: " + notificationsLink(BASE));
  });

  it("E23 shows the join-by moment in each reader's zone", () => {
    expect(renderEmail(input("E23", { toTimezone: "America/New_York" }), BASE).html).toContain("Fri 27 Nov, 12:00 pm GMT-5");
    expect(renderEmail(input("E23", { toTimezone: "Pacific/Auckland" }), BASE).html).toMatch(/Sat 28 Nov, 6:00 am /);
    expect(readable(renderEmail(input("E23", { joinByAt: null }), BASE).html)).toContain("closes soon, and you haven't");
  });

  it("E24 shows the gift day as stored and the budget, whatever the zone", () => {
    for (const zone of ["Pacific/Auckland", "America/Los_Angeles", "Africa/Lagos"]) {
      const { subject, preview, html } = renderEmail(input("E24", { toTimezone: zone }), BASE);
      expect(subject).toBe("Gifts are exchanged tomorrow");
      expect(preview).toBe("Family Christmas 2026 is on Thu 24 Dec.");
      expect(readable(html)).toContain("It's nearly gift day");
      expect(html).toContain("Family Christmas 2026 is tomorrow, Thu 24 Dec. Time to make sure your gift is ready.");
      expect(html).toContain("₦10,000 to ₦20,000");
      expect(html).toContain(">Thu 24 Dec<");
    }
  });

  it("E24 sends a person who has opened who they got to the wishlist, anyone else to Reveal", () => {
    const seen = renderEmail(input("E24", { revealed: true }), BASE);
    expect(seen.html).toContain("View their wishlist");
    expect(seen.html).toContain(`href="${recipientLink(BASE, EX)}"`);
    expect(seen.html).not.toContain("Reveal who you got");
    for (const revealed of [false, null]) {
      const unseen = renderEmail(input("E24", { revealed }), BASE);
      expect(unseen.html).toContain("Reveal who you got");
      expect(unseen.html).toContain(`href="${revealLink(BASE, EX)}"`);
      expect(unseen.html).not.toContain("View their wishlist");
    }
  });

  it("E24 carries a settings link and says nothing about who gives to whom", () => {
    const { html, text, subject, preview } = renderEmail(input("E24", { revealed: true }), BASE);
    expect(html).toContain(`${BASE}/profile/notifications`);
    for (const out of [html, text, subject, preview]) expect(out).not.toMatch(/buying for|you got [A-Z]|your person/i);
  });

  it("a hostile other name never reaches E15, E23 or E24: the only person in them is the reader", () => {
    for (const template of ["E15", "E23", "E24"] as const) {
      const out = renderEmail(input(template, { otherName: FORGE }), BASE);
      for (const part of Object.values(out)) expect(part).not.toContain(FORGE);
    }
  });

  it("the sender reads the new claim columns, and all three codes are known (no unknown_template)", () => {
    const row = {
      id: "r1", to_email: "tolu@example.com", to_name: "Tolu Adeyemi", to_timezone: "Africa/Lagos", exchange_id: EX,
      exchange_name: "Family Christmas 2026", attempts: 0,
    };
    for (const template of ["E15", "E23", "E24"]) expect(parseDueRow({ ...row, template }).code).toBe("");
    expect(parseDueRow({ ...row, template: "E24", revealed: true, gift_day: "2026-12-24", budget_min_kobo: 1_000_000, budget_max_kobo: 2_000_000 }).row).toMatchObject({
      revealed: true, giftDay: "2026-12-24", budgetMinKobo: 1_000_000, budgetMaxKobo: 2_000_000,
    });
    expect(parseDueRow({ ...row, template: "E15", people_count: 2, join_by_at: JOIN_BY }).row).toMatchObject({ peopleCount: 2, joinByAt: JOIN_BY });
    expect(parseDueRow({ ...row, template: "E24", revealed: "yes" }).row?.revealed).toBeNull();
  });

  it("the codes match the database check on email_outbox.template", () => {
    // WHY the later migration (slice 16): account_emails drops and recreates the constraint to add E25 and E26.
    // The last file that defines the constraint is the source of truth.
    const sql = readFileSync("supabase/migrations/20261205023408_account_emails.sql", "utf8");
    const check = /check \(template in \(([^)]*)\)\)/.exec(sql)?.[1] ?? "";
    const codes = [...check.matchAll(/'(E\d+)'/g)].map((m) => m[1]).sort();
    expect(codes).toEqual([...EMAIL_TEMPLATES].sort());
  });

  it("a sender run sends each of them", async () => {
    const dbRow = (id: string, template: string) => ({
      id, template, to_email: "tolu@example.com", to_name: "Tolu Adeyemi", to_timezone: "Africa/Lagos", exchange_id: EX,
      exchange_name: "Family Christmas 2026", attempts: 0, join_by_at: JOIN_BY, gift_day: "2026-12-24", budget_min_kobo: 1_000_000, budget_max_kobo: 2_000_000,
      people_count: 2, revealed: false,
    });
    const marks: Array<[string, string | null]> = [];
    const summary = await runSender({
      appBaseUrl: BASE,
      claim: async () => [dbRow("a", "E15"), dbRow("b", "E23"), dbRow("c", "E24")],
      mark: async (id, code) => {
        marks.push([id, code]);
      },
      send: async () => ({ ok: true }),
    });
    expect(summary).toEqual({ claimed: 3, sent: 3, failed: 0 });
    expect(marks.every(([, code]) => code === null)).toBe(true);
  });
});

describe("the input type has no field for hidden data (AC-2)", () => {
  const source = readFileSync("supabase/functions/_shared/emails/types.ts", "utf8");
  const typeBody = source.slice(source.indexOf("export type RenderInput"), source.indexOf("export type RenderedEmail"));
  // WHY only the field lines: the type's comments explain what is absent, so they name those words.
  const fields = [...typeBody.matchAll(/^ {2}(\w+):/gm)].map((m) => m[1] ?? "");

  it("names no pair, giver, receiver, reservation, assignment, draw or wishlist field", () => {
    expect(fields.length).toBeGreaterThan(0);
    for (const field of fields) expect(field).not.toMatch(/giver|receiver|recipient|assign|reserv|pair|draw|item|wishlist/i);
  });

  it("has exactly one address field, the recipient's", () => {
    expect(fields.filter((f) => /email|address/i.test(f))).toEqual(["toEmail"]);
  });
});

describe("sender auth", () => {
  it("accepts only the exact shared secret", () => {
    expect(bearerToken("Bearer abc")).toBe("abc");
    expect(bearerToken("abc")).toBeNull();
    expect(bearerToken(null)).toBeNull();
    expect(secretsMatch("long-secret", "long-secret")).toBe(true);
    expect(secretsMatch("long-secreT", "long-secret")).toBe(false);
    expect(secretsMatch("long", "long-secret")).toBe(false);
    expect(secretsMatch(null, "long-secret")).toBe(false);
    expect(secretsMatch("", "")).toBe(false);
  });
});

describe("a sender run (AC-13)", () => {
  const dbRow = (id: string, over: Record<string, unknown> = {}) => ({
    id,
    template: "E07",
    to_email: "tolu@example.com",
    to_name: "Tolu Adeyemi",
    to_timezone: "Africa/Lagos",
    exchange_id: EX,
    exchange_name: "Family Christmas 2026",
    other_name: "Chidi Okeke",
    invite_token: null,
    attempts: 0,
    ...over,
  });

  function ports(rows: unknown[], send: Ports["send"]) {
    const marks: Array<[string, string | null]> = [];
    const p: Ports = {
      appBaseUrl: BASE,
      claim: async () => rows,
      mark: async (id, code) => {
        marks.push([id, code]);
      },
      send,
    };
    return { p, marks };
  }

  it("sends each claimed row once with its id and marks it sent", async () => {
    const calls: Array<{ id: string; to: string }> = [];
    const { p, marks } = ports([dbRow("r1"), dbRow("r2", { template: "E12", other_name: null })], async (id, to) => {
      calls.push({ id, to });
      return { ok: true };
    });
    const summary = await runSender(p);
    expect(summary).toEqual({ claimed: 2, sent: 2, failed: 0 });
    expect(calls).toEqual([
      { id: "r1", to: "tolu@example.com" },
      { id: "r2", to: "tolu@example.com" },
    ]);
    expect(marks).toEqual([
      ["r1", null],
      ["r2", null],
    ]);
  });

  it("writes a failure back as a short code only, and carries on", async () => {
    const { p, marks } = ports([dbRow("r1"), dbRow("r2")], async (id) => (id === "r1" ? { ok: false, code: "resend_429" } : { ok: true }));
    const summary = await runSender(p);
    expect(summary).toEqual({ claimed: 2, sent: 1, failed: 1 });
    expect(marks).toEqual([
      ["r1", "resend_429"],
      ["r2", null],
    ]);
    expect(JSON.stringify(summary)).not.toContain("@");
  });

  it("fails an unknown template or a bad row without sending", async () => {
    let sends = 0;
    const { p, marks } = ports(
      [dbRow("r1", { template: "E99" }), dbRow("r2", { exchange_name: null }), dbRow("r3", { template: "E06", invite_token: null })],
      async () => {
        sends += 1;
        return { ok: true };
      },
    );
    await runSender(p);
    expect(sends).toBe(0);
    expect(marks).toEqual([
      ["r1", "unknown_template"],
      ["r2", "bad_row"],
      ["r3", "render_failed"],
    ]);
  });

  it("does not stop the batch when writing a result back fails", async () => {
    const sent: string[] = [];
    const p: Ports = {
      appBaseUrl: BASE,
      claim: async () => [dbRow("r1"), dbRow("r2")],
      mark: async (id) => {
        if (id === "r1") throw new Error("rpc_500");
      },
      send: async (id) => {
        sent.push(id);
        return { ok: true };
      },
    };
    expect(await runSender(p)).toEqual({ claimed: 2, sent: 1, failed: 1 });
    expect(sent).toEqual(["r1", "r2"]);
  });

  it("parses the claim columns", () => {
    expect(parseDueRow(dbRow("r1")).row).toMatchObject({ id: "r1", template: "E07", toName: "Tolu Adeyemi", otherName: "Chidi Okeke", toTimezone: "Africa/Lagos", budgetMinKobo: null, budgetMaxKobo: null });
    expect(
      parseDueRow(dbRow("r2", { template: "E06", invite_token: TOKEN, budget_min_kobo: 500_000, budget_max_kobo: 1_000_000, join_by_at: JOIN_BY, gift_day: "2026-12-24", note: "Hi" })).row,
    ).toMatchObject({ budgetMinKobo: 500_000, budgetMaxKobo: 1_000_000, joinByAt: JOIN_BY, giftDay: "2026-12-24", note: "Hi" });
    expect(parseDueRow(null).row).toBeNull();
  });
});

describe("E16, E22 and the E19 changed line (GC-017, GCO-012, slice 14; boards Email-E16, Email-E22, Email-E19)", () => {
  it("E16 is the board's email to the organiser and names only the person who left", () => {
    const { subject, preview, html } = renderEmail(input("E16", { toName: "Ada Obi", otherName: "Emeka Eze", repairKind: "rematch" }), BASE);
    expect(subject).toBe("Emeka left Family Christmas 2026");
    expect(preview).toBe("Someone needs a new person to buy for.");
    expect(html).toContain("Someone needs a new person");
    expect(html).toContain("Hi Ada,");
    expect(html).toContain("Emeka has left Family Christmas 2026, so one person no longer has someone to buy for.");
    expect(html).toContain("Confirm a new match and we&#39;ll pair them with the person who lost their giver. You won&#39;t see who gets whom.");
    expect(html).toContain("You&#39;re getting this because you&#39;re organising Family Christmas 2026.");
    expect(html).toContain(`href="${exchangeLink(BASE, EX)}"`);
    expect(html).not.toContain(`${BASE}/profile/notifications`);
  });

  it.each([
    ["rematch", "Fix the pairs"],
    ["redraw", "Draw all names again"],
    ["assign", "Give them someone"],
    ["only_two", "Choose what to do"],
    [null, "Choose what to do"],
  ] as const)("E16 button for %s reads %s", (kind, label) => {
    expect(renderEmail(input("E16", { repairKind: kind }), BASE).html).toContain(`>${label}<`);
  });

  it("E16 falls back to 'Someone' when the leaver's name is missing", () => {
    expect(renderEmail(input("E16", { otherName: null }), BASE).subject).toBe("Someone left Family Christmas 2026");
  });

  it("E22 is the board's email to the one giver, naming nobody", () => {
    const { subject, preview, html, text } = renderEmail(input("E22", { otherName: null }), BASE);
    expect(subject).toBe("Your person for Family Christmas 2026 has changed");
    expect(preview).toBe("Open Unwrap to see who you're buying for now.");
    expect(html).toContain("You have a new person");
    expect(html).toContain("The group in Family Christmas 2026 changed, so you&#39;ve been given someone new to buy for.");
    expect(html).toContain("Open Unwrap to see who it is. Only you will see it.");
    expect(html).toContain("Budget per gift");
    expect(html).toContain("Thu 24 Dec");
    expect(html).toContain("Reveal who you got");
    expect(html).toContain(`href="${revealLink(BASE, EX)}"`);
    expect(html).toContain("You&#39;re getting this because you&#39;re taking part in Family Christmas 2026.");
    expect(html).not.toContain(`${BASE}/profile/notifications`);
    expect(text).toContain("Reveal who you got: " + revealLink(BASE, EX));
  });

  it("E19 adds 'Your person has changed.' only for the reader whose person changed", () => {
    expect(renderEmail(input("E19", { personChanged: true }), BASE).html).toContain("Your person has changed.");
    expect(renderEmail(input("E19", { personChanged: false }), BASE).html).not.toContain("Your person has changed.");
    expect(renderEmail(input("E19", { personChanged: null }), BASE).html).not.toContain("Your person has changed.");
  });

  it("the sender reads the changed flag and the repair kind, and anything else is null", () => {
    const row = {
      id: "a", template: "E19", to_email: "tolu@example.com", to_name: "Tolu", to_timezone: "Africa/Lagos", exchange_id: EX,
      exchange_name: "Family Christmas 2026",
    };
    expect(parseDueRow({ ...row, person_changed: true }).row?.personChanged).toBe(true);
    expect(parseDueRow({ ...row, person_changed: "yes" }).row?.personChanged).toBeNull();
    expect(parseDueRow({ ...row, template: "E16", repair_kind: "redraw" }).row?.repairKind).toBe("redraw");
    expect(parseDueRow({ ...row, template: "E16" }).row?.repairKind).toBeNull();
  });
});

describe("E13, E14 and the E15 cancel line (GCO-013, GCO-014, slice 15; boards Email-E13, Email-E14, Email-E15)", () => {
  const readable = (html: string) => html.replace(/&#39;/g, "'");
  const STEP = { drawn: false, drawAt: JOIN_BY, wishlistsIn: 3, wishlistsOf: 5 };

  it("E13 is the board's email: no button, no settings link, names the organiser only", () => {
    const { subject, preview, html, text } = renderEmail(input("E13"), BASE);
    expect(subject).toBe("Family Christmas 2026 has been cancelled");
    expect(preview).toBe("Your wishlist is still yours to use.");
    for (const out of [readable(html), text]) {
      expect(out).toContain("Family Christmas 2026 is cancelled");
      expect(out).toContain("Hi Tolu,");
      expect(out).toContain("Chidi has cancelled Family Christmas 2026.");
      expect(out).toContain("There's nothing you need to do, and you won't get any more emails about it. Your wishlist is still yours to use.");
      expect(out).toContain("All the best,");
      expect(out).toContain("You're getting this because you were in Family Christmas 2026.");
    }
    expect(html).not.toContain("<a ");
    expect(html + text).not.toMatch(/notifications|unsubscribe|Manage email settings|Button not working/i);
  });

  it("E13 reads well when the organiser's name is missing", () => {
    expect(readable(renderEmail(input("E13", { otherName: null }), BASE).html)).toContain("The organiser has cancelled Family Christmas 2026.");
  });

  it("E14 is the board's email to the new organiser, with the draw moment in their zone and the counts", () => {
    const { subject, preview, html, text } = renderEmail(input("E14", { nextStep: STEP }), BASE);
    expect(subject).toBe("You're now the organiser of Family Christmas 2026");
    expect(preview).toBe("You can invite people, edit dates and draw names.");
    for (const out of [readable(html), text]) {
      expect(out).toContain("You're the organiser now");
      expect(out).toContain("Hi Tolu,");
      expect(out).toContain("Chidi has made you the organiser of Family Christmas 2026.");
      expect(out).toContain("You can now invite people, approve requests, edit the dates and draw names. You still can't see who got whom. Nobody can.");
      expect(out).toContain("What's next");
      expect(out).toContain("Names are drawn on Fri 27 Nov at 6:00 pm WAT. 3 of 5 wishlists are in.");
      expect(out).toContain("Rather not organise it? You can hand it to someone else who's taking part, from the exchange page.");
      expect(out).toContain("Happy gifting,");
      expect(out).toContain("You're getting this because you're now organising Family Christmas 2026.");
    }
    expect(html).toContain("View exchange");
    expect(html).toContain(`href="${exchangeLink(BASE, EX)}"`);
    expect(html).not.toContain(`${BASE}/profile/notifications`);
    expect(readable(renderEmail(input("E14", { nextStep: STEP, toTimezone: "Europe/London" }), BASE).html)).toContain("Fri 27 Nov at 5:00 pm GMT");
  });

  it.each([
    ["no facts", null],
    ["no draw moment (organiser chooses)", { ...STEP, drawAt: null }],
    ["names already drawn", { ...STEP, drawn: true }],
  ] as const)("E14 leaves the What's next row out for %s", (_name, nextStep) => {
    const { html, text } = renderEmail(input("E14", { nextStep }), BASE);
    expect(html + text).not.toContain("What's next");
    expect(html + text).not.toContain("wishlists are in");
  });

  it("E15 restores only the cancel clause, with no retry promise (owner OC-6)", () => {
    expect(readable(renderEmail(input("E15"), BASE).html)).toContain("Open the exchange to see where things stand, or cancel the exchange.");
    expect(readable(renderEmail(input("E15", { peopleCount: 3 }), BASE).html)).toContain(
      "To fix it, remove a pair, then draw names yourself from the exchange page, or cancel the exchange.",
    );
    expect(renderEmail(input("E15"), BASE).html).not.toMatch(/try again|we'll try/i);
  });

  it("the sender reads E14's next_step strictly and anything else is null", () => {
    const row = { id: "a", template: "E14", to_email: "tolu@example.com", to_name: "Tolu", to_timezone: "Africa/Lagos", exchange_id: EX, exchange_name: "Family Christmas 2026" };
    expect(parseDueRow({ ...row, next_step: { drawn: false, draw_at: JOIN_BY, wishlists_in: 3, wishlists_of: 5 } }).row?.nextStep).toEqual(STEP);
    expect(parseDueRow({ ...row, next_step: { wishlists_in: -1, wishlists_of: "5" } }).row?.nextStep).toEqual({ drawn: false, drawAt: null, wishlistsIn: null, wishlistsOf: null });
    expect(parseDueRow({ ...row, next_step: "x" }).row?.nextStep).toBeNull();
    expect(parseDueRow(row).row?.nextStep).toBeNull();
    for (const template of ["E13", "E14"]) expect(parseDueRow({ ...row, template }).code).toBe("");
  });
});

describe("E25, E26 and the account-deletion variants of E13 and E14 (GC-027, GC-028, slice 16; boards Email-E25, Email-E26)", () => {
  const exportJson = {
    generated_at: "2026-12-06T09:30:00Z",
    time_zone: "Africa/Lagos",
    profile: { display_name: "Ada", email: "ada@example.test", joined_at: "2026-10-01T10:00:00Z" },
    settings: { default_wishlist_visibility: "private", notify_names_drawn: true },
    wishlists: [{ name: "Birthday", kind: "personal", visibility: "private", deleted: false, items: [{ name: "Kettle", priority: "most_wanted" }] }],
    exchanges: [{ name: "Family", you_organise: false, status: "drawn", state: "active" }],
  };
  const row = (id: string, over: Record<string, unknown> = {}) => ({
    id,
    template: "E25",
    to_email: "ada@example.test",
    to_name: "Ada Obi",
    to_timezone: "Africa/Lagos",
    exchange_id: null,
    exchange_name: null,
    attempts: 0,
    export_file: exportJson,
    ...over,
  });

  it("E25 follows the board with the file attached: no link, button or expiry (BC5)", () => {
    const { subject, preview, html, text } = renderEmail(input("E25", { toName: "Ada Obi", exchangeId: "", exchangeName: "" }), BASE);
    expect(subject).toBe("Your Unwrap data is ready");
    expect(preview).toBe("Your copy is attached.");
    expect(html).toContain("Hi Ada,");
    expect(html).toContain("Your data is ready");
    expect(html).toContain(
      "Here&#39;s the copy of your data you asked for. It has your profile, account email, wishlists and items, and the exchanges you&#39;re in. It never includes who anyone drew.",
    );
    expect(html).toContain("It&#39;s attached to this email as a JSON file.");
    expect(html).toContain("Didn&#39;t ask for this? Reply to this email and we&#39;ll look into it.");
    expect(html).toContain("Thanks,");
    expect(html).toContain("You&#39;re getting this because you asked for a copy of your Unwrap data.");
    const body = html.replace(/href="https:\/\/fonts[^"]*"/, "");
    for (const forbidden of ["Download my data", "download link", "7 days", "link_expiry", "Button not working", "href="]) {
      expect(body).not.toContain(forbidden);
      expect(text).not.toContain(forbidden);
    }
    expect(html).not.toContain("Manage email settings");
  });

  it("E26 follows the board, with the handed-over line only when it applies", () => {
    const plain = renderEmail(input("E26", { toName: null, exchangeId: "", exchangeName: "" }), BASE);
    expect(plain.subject).toBe("Your Unwrap account has been deleted");
    expect(plain.preview).toBe("Thanks for being part of it.");
    expect(plain.html).toContain("Your account is deleted");
    expect(plain.html).toContain("Hi there,");
    expect(plain.html).toContain("As you asked, we&#39;ve deleted your Unwrap account. Your profile, photo and wishlists are gone, and you can&#39;t log in any more.");
    expect(plain.html).toContain("they&#39;ll see you as &quot;Former member&quot;");
    expect(plain.html).toContain("All the best,");
    expect(plain.html).toContain("You&#39;re getting this because you deleted your Unwrap account.");
    expect(plain.html).not.toContain("new organisers");
    expect(plain.html).not.toContain("Button not working");
    const handed = renderEmail(input("E26", { toName: null, handedOver: true, exchangeId: "", exchangeName: "" }), BASE);
    expect(handed.html).toContain("The exchanges you organised now have new organisers.");
  });

  it("E13 and E14 keep their wording and name nobody as the person who deleted their account", () => {
    const e13 = renderEmail(input("E13", { organiserLeftUnwrap: true, otherName: "Former member" }), BASE);
    expect(e13.html).toContain("The organiser of Family Christmas 2026 deleted their Unwrap account, so it has been cancelled.");
    expect(e13.html).not.toContain("Former member");
    expect(e13.html).toContain("There&#39;s nothing you need to do");
    const e14 = renderEmail(input("E14", { organiserLeftUnwrap: true, otherName: "Former member" }), BASE);
    expect(e14.html).toContain("The previous organiser of Family Christmas 2026 deleted their Unwrap account and chose you to take over.");
    expect(e14.html).not.toContain("Former member");
    expect(e14.html).toContain("Rather not organise it?");
    // The ordinary wording is untouched.
    expect(renderEmail(input("E13"), BASE).html).toContain("Chidi has cancelled Family Christmas 2026.");
    expect(renderEmail(input("E14", { organiserLeftUnwrap: false }), BASE).html).toContain("Chidi has made you the organiser of Family Christmas 2026.");
  });

  it("the sender accepts an exchange-less row for E25 and E26 only", () => {
    expect(parseDueRow(row("a")).row).toMatchObject({ template: "E25", exchangeId: "", exchangeName: "" });
    expect(parseDueRow(row("b", { template: "E26", export_file: null })).row).toMatchObject({ template: "E26", exchangeId: "" });
    // Every exchange template still refuses a missing exchange.
    for (const template of EMAIL_TEMPLATES.filter((t) => t !== "E25" && t !== "E26")) {
      const parsed = parseDueRow(row("c", { template, to_name: "Ada", other_name: "Chidi" }));
      expect(parsed.row, template).toBeNull();
      expect(parsed.code, template).toBe("bad_row");
    }
  });

  it("parses the account-deletion flags", () => {
    expect(parseDueRow(row("a", { template: "E13", exchange_id: EX, exchange_name: "X", organiser_left_unwrap: true, export_file: null })).row).toMatchObject({
      organiserLeftUnwrap: true,
    });
    expect(parseDueRow(row("b", { template: "E26", handed_over: true, export_file: null })).row).toMatchObject({ handedOver: true });
    expect(parseDueRow(row("c", { template: "E13", exchange_id: EX, exchange_name: "X", export_file: null })).row).toMatchObject({ organiserLeftUnwrap: null });
  });

  it("builds the attachment: unwrap-data-DATE.json, base64 of valid JSON, with no forbidden key", () => {
    const attachment = buildExportAttachment(exportJson);
    expect(attachment?.filename).toBe("unwrap-data-2026-12-06.json");
    const decoded = JSON.parse(Buffer.from(attachment?.content ?? "", "base64").toString("utf8")) as Record<string, unknown>;
    expect(decoded).toEqual(exportJson);
    const keys: string[] = [];
    const walk = (v: unknown) => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (typeof v === "object" && v !== null)
        for (const [k, inner] of Object.entries(v)) {
          keys.push(k);
          walk(inner);
        }
    };
    walk(decoded);
    expect(keys.filter((k) => /assign|recipient|giver|mark|member|reserv|got_it|address/i.test(k))).toEqual([]);
  });

  it("keeps non-ASCII text intact in the attachment", () => {
    const attachment = buildExportAttachment({ ...exportJson, profile: { ...exportJson.profile, display_name: "Ọlá Adéwálé 🎁" } });
    const decoded = JSON.parse(Buffer.from(attachment?.content ?? "", "base64").toString("utf8")) as { profile: { display_name: string } };
    expect(decoded.profile.display_name).toBe("Ọlá Adéwálé 🎁");
  });

  it("refuses a file that is missing, malformed, undated or holds a forbidden key", () => {
    expect(buildExportAttachment(null)).toBeNull();
    expect(buildExportAttachment([])).toBeNull();
    expect(buildExportAttachment({ ...exportJson, generated_at: "yesterday" })).toBeNull();
    expect(buildExportAttachment({ ...exportJson, assignments: [] })).toBeNull();
    expect(buildExportAttachment({ ...exportJson, exchanges: [{ name: "X", recipient: "Ada" }] })).toBeNull();
    expect(buildExportAttachment({ ...exportJson, wishlists: [{ items: [{ got_it: true }] }] })).toBeNull();
  });

  it("a run sends E25 with its attachment, E26 without one, and does not send an E25 with no file", async () => {
    const sends: Array<{ id: string; filename: string | null }> = [];
    const marks: Array<[string, string | null]> = [];
    const summary = await runSender({
      appBaseUrl: BASE,
      claim: async () => [row("a"), row("b", { template: "E26", export_file: null }), row("c", { export_file: null })],
      mark: async (id, code) => {
        marks.push([id, code]);
      },
      send: async (id, _to, _email, attachment) => {
        sends.push({ id, filename: attachment?.filename ?? null });
        return { ok: true };
      },
    });
    expect(summary).toEqual({ claimed: 3, sent: 2, failed: 1 });
    expect(sends).toEqual([
      { id: "a", filename: "unwrap-data-2026-12-06.json" },
      { id: "b", filename: null },
    ]);
    expect(marks).toEqual([
      ["a", null],
      ["b", null],
      ["c", "export_failed"],
    ]);
  });
});
