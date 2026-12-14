import { isAccountTemplate, isEmailTemplate, type EmailAttachment, type RenderedEmail, type RenderInput } from "../_shared/emails/types.ts";
import { renderEmail } from "../_shared/emails/render.ts";

// One run of the sender (slice 7, AC-13): claim due rows, render, send, write the result back.
// WHY the work is injected: the run is the same under Deno and under Vitest, and a test can prove that an
// outcome goes back as a short code and never as a message. WHY no logging in this file: a row carries an
// address, and a provider's error text can echo it (AC-13). Only counts leave a run.

/** `exportFile` is E25's file, read when the row was claimed (get_data_export); null for every other row. */
export type DueRow = RenderInput & { id: string; attempts: number; exportFile: unknown };

export type SendOutcome = { ok: true } | { ok: false; code: string };

export type Ports = {
  claim: (limit: number) => Promise<unknown[]>;
  /** `null` marks the row sent. Any other value is a short code and keeps the row for a retry. */
  mark: (id: string, errorCode: string | null) => Promise<void>;
  send: (rowId: string, to: string, email: RenderedEmail, attachment?: EmailAttachment) => Promise<SendOutcome>;
  appBaseUrl: string;
};

export type RunSummary = { claimed: number; sent: number; failed: number };

export const CLAIM_LIMIT = 20;

function str(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

function count(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;
}

function kobo(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) ? value : null;
}

function parseNextStep(raw: unknown): DueRow["nextStep"] {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  return { drawn: r.drawn === true, drawAt: str(r.draw_at), wishlistsIn: count(r.wishlists_in), wishlistsOf: count(r.wishlists_of) };
}

// WHY a parse and not a cast: the row comes over the network. Anything unexpected becomes a failed row with a
// code, not a thrown error that would stop the rest of the batch.
export function parseDueRow(raw: unknown): { id: string; row: DueRow | null; code: string } {
  const r = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const id = str(r.id) ?? "";
  const template = str(r.template);
  const toEmail = str(r.to_email);
  const exchangeId = str(r.exchange_id);
  const exchangeName = str(r.exchange_name);
  if (!id) return { id, row: null, code: "bad_row" };
  if (!template || !isEmailTemplate(template)) return { id, row: null, code: "unknown_template" };
  // WHY the exchange is required for every template except the two account emails: a missing exchange on any other row is a broken row.
  const account = isAccountTemplate(template);
  if (!toEmail || (!account && (!exchangeId || !exchangeName))) return { id, row: null, code: "bad_row" };
  return {
    id,
    code: "",
    row: {
      id,
      attempts: typeof r.attempts === "number" ? r.attempts : 0,
      template,
      toEmail,
      toName: str(r.to_name),
      exchangeId: exchangeId ?? "",
      exchangeName: exchangeName ?? "",
      otherName: str(r.other_name),
      inviteToken: str(r.invite_token),
      toTimezone: str(r.to_timezone) ?? "UTC",
      budgetMinKobo: kobo(r.budget_min_kobo),
      budgetMaxKobo: kobo(r.budget_max_kobo),
      joinByAt: str(r.join_by_at),
      giftDay: str(r.gift_day),
      note: str(r.note),
      scheduleMode: str(r.draw_mode),
      scheduleAt: str(r.draw_at),
      peopleCount: typeof r.people_count === "number" ? r.people_count : null,
      revealed: typeof r.revealed === "boolean" ? r.revealed : null,
      // E11 only: array of {field, was, now} describing what changed (never a giver/receiver). A "budget" entry's
      // was/now is a {min, max} kobo object; every other field's is a raw string (DueRow["changes"] above).
      changes: Array.isArray(r.changes) ? (r.changes as DueRow["changes"]) : null,
      // E19 and E16 only (slice 14): the reader's own "person changed" flag and the repair kind. Never who.
      personChanged: typeof r.person_changed === "boolean" ? r.person_changed : null,
      repairKind: str(r.repair_kind),
      // E14 only (slice 15): the "What's next" facts. A moment and two counts, never a name.
      nextStep: parseNextStep(r.next_step),
      // E13 and E14 only (slice 16): the organiser deleted their account. E26 only: exchanges were handed over.
      organiserLeftUnwrap: typeof r.organiser_left_unwrap === "boolean" ? r.organiser_left_unwrap : null,
      handedOver: typeof r.handed_over === "boolean" ? r.handed_over : null,
      exportFile: r.export_file ?? null,
    },
  };
}

// What an export may never contain (GC-027, AC-19, plan invariant 4). WHY a second scan here when the database test already pins it: this is
// the last step before personal data leaves in an email, so a regression in get_data_export blocks the send instead of leaking. Key names only.
const FORBIDDEN_EXPORT_KEY = /(assign|recipient|giver|mark|member|reserv|got_it|address)/i;

function hasForbiddenKey(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(hasForbiddenKey);
  if (typeof value !== "object" || value === null) return false;
  return Object.entries(value).some(([key, inner]) => FORBIDDEN_EXPORT_KEY.test(key) || hasForbiddenKey(inner));
}

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  // WHY chunks: one call with every byte can overflow the argument limit on a large file.
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

// E25's attachment (GC-027, BC5): `unwrap-data-YYYY-MM-DD.json`, the date being when the file was made. Null when the file is missing, is not
// the object get_data_export returns, or holds a key it must never hold: the email is then not sent and the row keeps its retry.
export function buildExportAttachment(raw: unknown): EmailAttachment | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const generated = (raw as Record<string, unknown>).generated_at;
  const day = typeof generated === "string" ? generated.slice(0, 10) : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  if (hasForbiddenKey(raw)) return null;
  return { filename: `unwrap-data-${day}.json`, content: toBase64(`${JSON.stringify(raw, null, 2)}\n`) };
}

export async function runSender(ports: Ports): Promise<RunSummary> {
  const rows = await ports.claim(CLAIM_LIMIT);
  const summary: RunSummary = { claimed: rows.length, sent: 0, failed: 0 };

  for (const raw of rows) {
    const parsed = parseDueRow(raw);
    if (!parsed.id) {
      summary.failed += 1;
      continue;
    }
    let code: string | null = parsed.code || null;
    if (parsed.row) {
      let email: RenderedEmail | null = null;
      try {
        email = renderEmail(parsed.row, ports.appBaseUrl);
      } catch {
        code = "render_failed";
      }
      // E25 is only sent with its file: an email that says "attached" with nothing attached would be worse than a retry.
      const attachment = parsed.row.template === "E25" ? buildExportAttachment(parsed.row.exportFile) : undefined;
      if (email) {
        if (attachment === null) {
          code = "export_failed";
        } else {
          const outcome = await ports.send(parsed.id, parsed.row.toEmail, email, attachment);
          code = outcome.ok ? null : outcome.code;
        }
      }
    }
    try {
      await ports.mark(parsed.id, code);
      if (code === null) summary.sent += 1;
      else summary.failed += 1;
    } catch {
      // WHY counted as failed and not retried here: the lease keeps the row out of the next runs for 10 minutes,
      // and Resend's Idempotency-Key (the row id) stops a second send in that window from reaching the person.
      summary.failed += 1;
    }
  }
  return summary;
}
