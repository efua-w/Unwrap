"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { clearEmailChangeCookie, writeEmailChangeCookie } from "@/lib/auth/email-change-cookie";
import { isPlausibleEmail, normaliseEmail } from "@/lib/auth/email";
import { absoluteMainUrl } from "@/lib/site-origins-server";
import { clearVerifyCookie } from "@/lib/auth/verify-cookie";
import { createClient } from "@/lib/supabase/server";
import { isUuid, isVisibility } from "@/lib/validation/wishlist";
import { isNotificationKey, type NotificationKey } from "./notifications";

export type SetDefaultVisibilityResult = { ok: true } | { ok: false; reason: "signed-out" | "failed" };

// GC-027: save the default for new wishlists. WHY the user id is read from the session here and
// never taken from the browser: a client-supplied id would be trusted for nothing (Backend rules);
// Row Level Security also limits the update to the caller's own row.
export async function setDefaultVisibility(value: unknown): Promise<SetDefaultVisibilityResult> {
  if (!isVisibility(value)) return { ok: false, reason: "failed" };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, reason: "signed-out" };

  const { data, error } = await supabase
    .from("user_settings")
    .update({ default_wishlist_visibility: value })
    .eq("user_id", auth.user.id)
    .select("user_id");
  if (error || !data || data.length !== 1) return { ok: false, reason: "failed" };
  revalidatePath("/profile/privacy");
  revalidatePath("/wishlists");
  return { ok: true };
}

// WHY a table of the four writes: only these columns can be switched, whatever key the browser sends.
type NotificationUpdate =
  | { notify_names_drawn: boolean }
  | { notify_someone_joins: boolean }
  | { notify_join_by_reminder: boolean }
  | { notify_event_reminder: boolean };
const NOTIFICATION_COLUMN: Record<NotificationKey, (value: boolean) => NotificationUpdate> = {
  namesDrawn: (v) => ({ notify_names_drawn: v }),
  someoneJoins: (v) => ({ notify_someone_joins: v }),
  joinByReminder: (v) => ({ notify_join_by_reminder: v }),
  eventReminder: (v) => ({ notify_event_reminder: v }),
};

export type SetNotificationResult = { ok: true } | { ok: false; reason: "signed-out" | "failed" };

// GC-026: turn one email on or off. WHY the key is mapped to a column here: only the four columns the person
// may switch can be written, and the user id comes from the session (Backend rules); Row Level Security also
// limits the update to their own row.
export async function setNotificationSetting(key: unknown, value: unknown): Promise<SetNotificationResult> {
  if (!isNotificationKey(key) || typeof value !== "boolean") return { ok: false, reason: "failed" };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, reason: "signed-out" };

  const { data, error } = await supabase
    .from("user_settings")
    .update(NOTIFICATION_COLUMN[key](value))
    .eq("user_id", auth.user.id)
    .select("user_id");
  if (error || !data || data.length !== 1) return { ok: false, reason: "failed" };
  revalidatePath("/profile/notifications");
  return { ok: true };
}

export type RequestExportResult = { ok: true } | { ok: false; reason: "signed-out" | "limit" | "failed" };

// GC-027: "Email me my data". WHY the user id is never taken from the browser: request_data_export reads it from the session. The
// file itself is built later by the sender (get_data_export, service role only), so nothing personal passes through this action.
// WHY P0429 with hint export_limit is its own reason: the page shows the limit state, not a generic failure.
export async function requestDataExport(): Promise<RequestExportResult> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, reason: "signed-out" };
  const { error } = await supabase.rpc("request_data_export");
  if (error) {
    if (error.code === "42501") return { ok: false, reason: "signed-out" };
    if (error.code === "P0429" && error.hint === "export_limit") return { ok: false, reason: "limit" };
    return { ok: false, reason: "failed" };
  }
  revalidatePath("/profile/privacy");
  return { ok: true };
}

export type DeleteAccountResult = { ok: false; reason: "signed-out" | "stale" | "failed" };

// GC-028: delete the account, ONE transaction (BC1). WHY the input is rebuilt here: only {exchange, member} pairs of uuids reach the
// database, whatever the browser sends; the database re-checks every choice (a person who can no longer take over is 22023 not_eligible)
// and refuses a caller who organises an exchange with someone to take over but no choice (handover_required). Success removes the
// login, so the session is ended here and the person lands on Landing; this function then never returns.
// WHY the return type admits void (reviewer R2-2): the success path ends in redirect(), and on the client that resolves the
// promise with undefined rather than never returning. Saying so in the type is what makes the caller's guard checkable.
export async function deleteMyAccount(input: unknown): Promise<DeleteAccountResult | void> {
  const handovers: { exchange: string; member: string }[] = [];
  if (!Array.isArray(input)) return { ok: false, reason: "failed" };
  for (const item of input) {
    const exchange = typeof item === "object" && item !== null ? (item as Record<string, unknown>).exchange : undefined;
    const member = typeof item === "object" && item !== null ? (item as Record<string, unknown>).member : undefined;
    if (typeof exchange !== "string" || !isUuid(exchange) || typeof member !== "string" || !isUuid(member)) {
      return { ok: false, reason: "failed" };
    }
    handovers.push({ exchange, member });
  }
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, reason: "signed-out" };

  const { error } = await supabase.rpc("delete_my_account", { p_handovers: handovers });
  if (error) {
    if (error.code === "42501") return { ok: false, reason: "signed-out" };
    // 22023: a choice that is no longer valid, or an exchange that now needs one. Both mean the sheet is out of date.
    if (error.code === "22023" && (error.hint === "not_eligible" || error.hint === "handover_required" || error.hint === "invalid_handovers")) {
      return { ok: false, reason: "stale" };
    }
    return { ok: false, reason: "failed" };
  }
  // The login is gone, so this only clears the cookies; a refused sign-out (the user no longer exists) changes nothing the person can see.
  try {
    await supabase.auth.signOut({ scope: "local" });
  } catch {
    // Nothing to do: the session cannot be used any more.
  }
  await clearVerifyCookie();
  revalidatePath("/", "layout");
  redirect(await absoluteMainUrl("/"));
}

// GC-025: remembers which address the change-email code went to, so "Enter the code" reopens after a trip to the email app. The browser
// sent the code itself (Supabase counts rate limits per IP; owner decision 2026-11-04); this saves only what the browser cannot, a cookie.
export async function saveEmailChangeState(input: unknown): Promise<{ ok: boolean }> {
  if (typeof input !== "string") return { ok: false };
  const email = normaliseEmail(input);
  if (!isPlausibleEmail(email)) return { ok: false };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false };
  await writeEmailChangeCookie({ v: 1, email, sentAt: Date.now() });
  return { ok: true };
}

// GC-025: the last step of "Enter the code". One response that clears the saved state and goes to Account with the toast flag, so the
// navigation cannot race a separate clear (the same lesson as finishSignIn). The masked address in the toast is read on the server.
export async function finishEmailChange(): Promise<void> {
  await clearEmailChangeCookie();
  revalidatePath("/", "layout");
  redirect("/profile/account?changed=1");
}
