import "server-only";
import { initials } from "@/components/ui/initials";
import { fromView } from "@/features/exchanges/queries";
import type { BudgetRange } from "@/lib/money/budget";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/validation/wishlist";
import { parseAssignmentState, parseBlockedReason, parseSummary } from "./format";
import type { AssignmentState, DrawBlockReason, DrawSummary, MyAssignment } from "./types";

// Reads for the draw (GCO-012, GC-013, GC-014). Each is a narrow database function. WHY mapped by a strict parser: the
// organiser's answer is a count and a moment, the giver's is an id and a flag, and neither can carry a person.

// The organiser's read of the current draw, or null when there is none or the caller is not the organiser (the
// database gives both the same empty answer).
export async function getDrawSummary(exchangeId: string): Promise<DrawSummary | null> {
  if (!isUuid(exchangeId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_draw_summary", { p_exchange: exchangeId });
  if (error || !data) throw new Error("Could not read the draw.");
  const row = data[0];
  if (!row) return null;
  const parsed = parseSummary(row);
  if (!parsed) throw new Error("Could not read the draw.");
  return parsed;
}

// Why the scheduled draw could not run, or null when it is not blocked or the caller is not the organiser (the database gives
// every one of those the same empty answer). WHY the only read of the reason: members cannot read the column any more, so a
// member's page never calls this and never knows (owner Q5, slice 12). Throws when the read or the shape fails.
export async function getDrawBlockedReason(exchangeId: string): Promise<DrawBlockReason | null> {
  if (!isUuid(exchangeId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_draw_blocked_reason", { p_exchange: exchangeId });
  if (error) throw new Error("Could not read the draw.");
  const reason = parseBlockedReason(data);
  if (reason === undefined) throw new Error("Could not read the draw.");
  return reason;
}

// The caller's own assignment state: their current assignment (or null for everyone who gives to nobody here: an organiser
// who only organises, a requester, an outsider) and whether they are waiting for a repair (GC-017, slice 14). It holds no
// name: the reveal page fetches that after the person asks.
export async function getMyAssignmentState(exchangeId: string): Promise<AssignmentState> {
  if (!isUuid(exchangeId)) return { assignment: null, waiting: false };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_assignment", { p_exchange: exchangeId });
  if (error || !data) throw new Error("Could not read your assignment.");
  const row = data[0];
  if (!row) return { assignment: null, waiting: false };
  const parsed = parseAssignmentState(row);
  if (!parsed) throw new Error("Could not read your assignment.");
  return parsed;
}

// The current assignment alone, for callers that treat a waiting giver like one with nobody here (Reveal has nothing to open).
export async function getMyAssignment(exchangeId: string): Promise<MyAssignment | null> {
  return (await getMyAssignmentState(exchangeId)).assignment;
}

// What Reveal prints around the person: the exchange's name, budget and gift day. The page is for a giver whose exchange
// is drawn (or whose gift day has passed): a cancelled, missing or not-yet-drawn exchange gives null, which shows S47.
// WHY the state is read here and not assumed from the assignment: a cancelled exchange keeps its assignment rows.
export type RevealExchange = { name: string; budget: BudgetRange | null; giftDay: string };

export async function getRevealExchange(exchangeId: string): Promise<RevealExchange | null> {
  if (!isUuid(exchangeId)) return null;
  const supabase = await createClient();
  const [view, state] = await Promise.all([
    supabase.from("exchanges_visible").select("*").eq("id", exchangeId).maybeSingle(),
    supabase.rpc("exchange_state", { p_exchange: exchangeId }),
  ]);
  if (view.error || state.error) throw new Error("Could not read the exchange.");
  if (!view.data || (state.data !== "drawn" && state.data !== "event_passed")) return null;
  const row = fromView(view.data);
  return { name: row.name, budget: row.budget, giftDay: row.giftDay };
}

// The initials of everyone else taking part, for the circle in the reveal motion (GC-014, D1). WHY get_exchange_people and not
// get_participants: the giver is any active member, and get_participants answers the organiser only (and carries emails);
// get_exchange_people answers every active member with display names and flags, no email, id or pair (AC-34). WHY mapped to
// initials at once: the circle needs two letters per person and nothing that says who gives to whom. The viewer is left out
// (you cannot draw yourself). A failed read gives an empty circle: the motion still works with just the matched person.
export async function getRevealCircle(exchangeId: string): Promise<string[]> {
  if (!isUuid(exchangeId)) return [];
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_exchange_people", { p_exchange: exchangeId });
    if (error || !data) return [];
    return data.filter((p) => p.taking_part && !p.is_me).map((p) => initials(p.display_name));
  } catch {
    return [];
  }
}
