import { bearerToken, secretsMatch } from "./auth.ts";
import { runSender, type Ports, type SendOutcome } from "./process.ts";
import { cleanBaseUrl } from "../_shared/emails/links.ts";

// The email sender (slice 7; GC-026, GCO-005, GCO-007). Called every minute by pg_cron through pg_net
// (docs/email-sender.md). Deployed with --no-verify-jwt: it checks EMAIL_SENDER_SECRET itself.
// WHY nothing is logged and nothing but counts is returned (AC-13): rows carry addresses, and a provider's
// error text can echo one. A failed send is recorded as a short code on the row (mark_email_result).
//
// Environment, names only (the owner sets the values; docs/email-sender.md):
//   RESEND_API_KEY, APP_BASE_URL, EMAIL_FROM, EMAIL_SENDER_SECRET
// and SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, which the platform provides to every Edge Function.

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Response | Promise<Response>): void;
};

const RESEND_URL = "https://api.resend.com/emails";
const SEND_TIMEOUT_MS = 10_000;

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return json(405, { error: "method" });

  const secret = Deno.env.get("EMAIL_SENDER_SECRET") ?? "";
  if (!secretsMatch(bearerToken(request.headers.get("Authorization")), secret)) return json(401, { error: "unauthorised" });

  const resendKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("EMAIL_FROM");
  const baseRaw = Deno.env.get("APP_BASE_URL");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!resendKey || !from || !baseRaw || !supabaseUrl || !serviceKey) return json(500, { error: "not_configured" });
  let appBaseUrl: string;
  try {
    appBaseUrl = cleanBaseUrl(baseRaw);
  } catch {
    return json(500, { error: "not_configured" });
  }

  const rpc = async (name: string, args: Record<string, unknown>): Promise<unknown> => {
    const response = await fetch(`${supabaseUrl}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
      body: JSON.stringify(args),
    });
    // WHY the status only: the body of a failed call is never read into an error.
    if (!response.ok) throw new Error(`rpc_${response.status}`);
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  };

  const restFirst = async (table: string, query: string): Promise<Record<string, unknown> | null> => {
    try {
      const response = await fetch(`${supabaseUrl}/rest/v1/${table}?${query}&limit=1`, {
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
      });
      if (!response.ok) return null;
      const rows: unknown = await response.json();
      const first = Array.isArray(rows) ? rows[0] : null;
      return typeof first === "object" && first !== null ? (first as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  };

  const ports: Ports = {
    appBaseUrl,
    claim: async (limit) => {
      const rows = await rpc("claim_due_emails", { p_limit: limit });
      if (!Array.isArray(rows)) return [];
      // For E11 rows, fetch the changes payload via get_outbox_payload.
      // WHY separate call: Postgres blocks CREATE OR REPLACE that changes a function's return type,
      // and DROP FUNCTION requires a confirmation the MCP connector cannot pass. The payload is
      // stored in email_outbox.payload by update_exchange and read here via service role (GCO-010).
      return Promise.all(
        rows.map(async (raw) => {
          const r = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
          if (r.template === "E11") {
            const payload = (await rpc("get_outbox_payload", { p_id: r.id })) as Record<string, unknown> | null;
            return { ...r, changes: Array.isArray(payload?.changes) ? payload.changes : null };
          }
          // Slice 14 (GC-017): E19's "your person changed" flag, E16's leaver and E22's budget and gift day. WHY best effort:
          // claim_due_emails does not carry them, and a miss only drops the extra line, name or rows; the email still sends and
          // names nobody it should not. docs/tasks/slice-14.md lists the database follow-up that makes this exact.
          if (r.template === "E19" || r.template === "E16") {
            const payload = (await rpc("get_outbox_payload", { p_id: r.id }).catch(() => null)) as Record<string, unknown> | null;
            if (r.template === "E19") return { ...r, person_changed: payload?.person_changed === true };
            const leaver = typeof payload?.subject_user_id === "string" ? payload.subject_user_id : null;
            const name = leaver ? await restFirst("profiles", `id=eq.${encodeURIComponent(leaver)}&select=display_name`) : null;
            return { ...r, other_name: typeof name?.display_name === "string" ? name.display_name : null };
          }
          // Slice 15 (GCO-014): E14's "What's next" facts were put in the payload when the hand-over happened. WHY best effort:
          // a miss only leaves the row out; the email still sends. Slice 16 (GC-028): E13 and E14 also carry organiser_left_unwrap, set
          // when the organiser deleted their account. A miss reads as the ordinary wording, never as a wrong name.
          if (r.template === "E13" || r.template === "E14") {
            const payload = (await rpc("get_outbox_payload", { p_id: r.id }).catch(() => null)) as Record<string, unknown> | null;
            const left = payload?.organiser_left_unwrap === true;
            return r.template === "E14"
              ? { ...r, next_step: payload?.next_step ?? null, organiser_left_unwrap: left }
              : { ...r, organiser_left_unwrap: left };
          }
          // Slice 16 (GC-027, BC5): E25's file. get_data_export is service role only and builds it for this claimed row's own person. WHY a miss
          // is null and not an error: runSender then does not send and the row keeps its retry.
          if (r.template === "E25") {
            const file = await rpc("get_data_export", { p_outbox: r.id }).catch(() => null);
            return { ...r, export_file: file };
          }
          if (r.template === "E22" && typeof r.exchange_id === "string") {
            const x = await restFirst(
              "exchanges",
              `id=eq.${encodeURIComponent(r.exchange_id)}&select=budget_min_kobo,budget_max_kobo,gift_day`,
            );
            return { ...r, budget_min_kobo: x?.budget_min_kobo ?? null, budget_max_kobo: x?.budget_max_kobo ?? null, gift_day: x?.gift_day ?? null };
          }
          return raw;
        }),
      );
    },
    mark: async (id, errorCode) => {
      await rpc("mark_email_result", { p_id: id, p_error_code: errorCode });
    },
    send: async (rowId, to, email, attachment): Promise<SendOutcome> => {
      try {
        const response = await fetch(RESEND_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${resendKey}`,
            // WHY the row id (AC-13, exactly once): a retry after a lost response is the same send to Resend.
            "Idempotency-Key": rowId,
          },
          body: JSON.stringify({
            from,
            to: [to],
            subject: email.subject,
            html: email.html,
            text: email.text,
            // E25 only (BC5): the person's own export, base64, as Resend takes it. Never logged.
            ...(attachment ? { attachments: [{ filename: attachment.filename, content: attachment.content }] } : {}),
          }),
          signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
        });
        return response.ok ? { ok: true } : { ok: false, code: `resend_${response.status}` };
      } catch {
        return { ok: false, code: "network" };
      }
    },
  };

  try {
    return json(200, await runSender(ports));
  } catch {
    // The claim itself failed: nothing was leased, so the next run tries again.
    return json(500, { error: "claim_failed" });
  }
});
