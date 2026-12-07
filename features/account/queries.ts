import "server-only";
import { getHandOverCandidates } from "@/features/exchanges/queries";
import { maskEmail } from "@/lib/format/mask-email";
import type { WishlistVisibility } from "@/lib/validation/wishlist";
import { createClient } from "@/lib/supabase/server";
import type { NotificationSettings } from "./notifications";
import type { DeletionExchange } from "./types";

// GC-027: what a new wishlist starts as. Read under the person's own Row Level Security, so it can
// only ever be their own row.
export async function getDefaultVisibility(): Promise<WishlistVisibility> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error("Not signed in.");
  const { data, error } = await supabase
    .from("user_settings")
    .select("default_wishlist_visibility")
    .eq("user_id", auth.user.id)
    .single();
  if (error) throw new Error("Could not read the default visibility.");
  return data.default_wishlist_visibility;
}

// WHY a fallback: New wishlist must still open when the setting cannot be read, and Private is the
// safe start (GC-027, owner answer 2026-11-08).
export async function getDefaultVisibilityOrPrivate(): Promise<WishlistVisibility> {
  try {
    return await getDefaultVisibility();
  } catch {
    return "private";
  }
}

// GC-026: the four email toggles, under the person's own Row Level Security (their own row only).
export async function getNotificationSettings(): Promise<NotificationSettings> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error("Not signed in.");
  const { data, error } = await supabase
    .from("user_settings")
    .select("notify_names_drawn, notify_someone_joins, notify_join_by_reminder, notify_event_reminder")
    .eq("user_id", auth.user.id)
    .single();
  if (error) throw new Error("Could not read the notification settings.");
  return {
    namesDrawn: data.notify_names_drawn,
    someoneJoins: data.notify_someone_joins,
    joinByReminder: data.notify_join_by_reminder,
    eventReminder: data.notify_event_reminder,
  };
}

// GC-024, GC-025, GC-027: the signed-in person's own address, masked on the server. WHY here and not in a component: the page the
// browser receives holds only the masked text, never the full address (AC-11).
export async function getMaskedEmail(): Promise<string> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user?.email) throw new Error("Could not read the account email.");
  return maskEmail(data.user.email);
}

// GC-027: how many "Email me my data" requests are left today, so the page can show the limit on load without spending one.
// Null when it cannot be read: the button stays usable and the database enforces the limit.
export async function getExportAllowance(): Promise<number | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_data_export_allowance");
  if (error || typeof data !== "number") return null;
  return data;
}

// GC-028: the live exchanges the person is in or organises, for the Delete account sheet, with the people who could take over each one
// they organise. Names and yes/no facts only (see DeletionExchange). Throws when any read fails: a sheet that guesses "you organise
// nothing" would let someone delete believing nothing is affected.
export async function getDeletionPlan(): Promise<DeletionExchange[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_account_deletion_preview");
  if (error || !data) throw new Error("Could not read your exchanges.");
  return Promise.all(
    data.map(async (row): Promise<DeletionExchange> => {
      const candidates = row.you_organise && row.has_candidates ? await getHandOverCandidates(row.exchange_id) : [];
      return {
        exchangeId: row.exchange_id,
        name: row.exchange_name,
        youOrganise: row.you_organise,
        drawn: row.drawn,
        candidates,
        organiserName: row.organiser_name,
      };
    }),
  );
}
