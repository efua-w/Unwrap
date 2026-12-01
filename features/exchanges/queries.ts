import "server-only";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/validation/wishlist";
import { parseMyExchangeList } from "@/features/exchange-list/parse";
import { activeReopen, effectiveJoinBy } from "./join-by";
import { parseRepairStatus } from "./repair";
import type { ExchangeForEdit, ExchangeListItem, MemberExchange, OrganiserExchange, OrganiserRepairStatus, OwnListSummary, PersonLine } from "./types";

// Reads for Exchanges and the exchange page (GC-008, GC-013, GCO-004). Every query runs under the
// signed-in person's Row Level Security, which already limits rows to exchanges they are in.
// WHY public.exchanges_visible and `select *` (audit finding 6, 2026-11-13): the view lists exactly the
// columns signed-in people may read, so the invite token is out by construction and no column string
// here has to match the grants. pgTAP 140 fails if the view and the grants ever disagree.
type VisibleRow = Database["public"]["Views"]["exchanges_visible"]["Row"];
type ExchangeStatus = Database["public"]["Enums"]["exchange_status"];

// WHY: Postgres reports every view column as nullable, but these are NOT NULL columns of
// public.exchanges seen through a plain projection. A null here means the view is broken, so it fails
// loudly instead of rendering a half-empty exchange.
export function fromView(row: VisibleRow) {
  const { id, organiser_id, name, budget_preset, join_by_at, draw_mode, gift_day, approval_required, tint, created_at } = row;
  if (
    id === null || organiser_id === null || name === null || budget_preset === null || join_by_at === null ||
    draw_mode === null || gift_day === null || approval_required === null || tint === null || created_at === null
  ) {
    throw new Error("exchanges_visible returned an incomplete row.");
  }
  return {
    // WHY the later of the two (item 127, GCO-007): after a reopen, joining closes at the reopened moment, so every reader of the
    // join-by (last join day, early-joiner promise, edit form) sees the date that is real.
    id, organiserId: organiser_id, name, note: row.note, budget: budget_preset, joinByAt: effectiveJoinBy(join_by_at, row.reopened_join_by_at),
    reopenedUntil: activeReopen(row.reopened_join_by_at), drawMode: draw_mode,
    drawAt: row.draw_at, giftDay: gift_day, approvalRequired: approval_required, tint, createdAt: created_at,
    isPast: row.cancelled_at !== null || row.completed_at !== null, cancelled: row.cancelled_at !== null,
  };
}

// WHY P0002: get_exchange_invite_token raises no_data_found for "not the organiser", "no such
// exchange" and an outsider alike (migration 20261109104934_exchanges).
const NOT_FOUND = "P0002";

// My exchanges, newest first. People are a count and "do I take part" only: names and who gives to
// whom are never read here (pair secrecy; the organiser never reads assignments).
// WHY the members are embedded per exchange (audit finding 2, 2026-11-13): one separate read of every
// membership row the viewer can see stopped at the API's 1,000-row limit, silently giving wrong counts
// to a person in many exchanges. Embedded, each exchange brings only its own active members (at most
// 100, the exchange size limit). WHY not `exchange_members(count)`: it runs count(*), which needs a
// table-wide grant, and exchange_members has column grants only.
export async function listMyExchanges(viewerId: string): Promise<ExchangeListItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("exchanges_visible")
    .select("*, people:exchange_members(user_id, taking_part, joined_at)")
    .eq("people.state", "active")
    .order("created_at", { ascending: false });
  if (error) throw new Error("Could not read exchanges.");

  return data.map((row) => {
    const exchange = fromView(row);
    return {
      id: exchange.id,
      name: exchange.name,
      tint: exchange.tint,
      joinByAt: exchange.joinByAt,
      drawMode: exchange.drawMode,
      drawAt: exchange.drawAt,
      giftDay: exchange.giftDay,
      approvalRequired: exchange.approvalRequired,
      isOrganiser: exchange.organiserId === viewerId,
      takingPart: row.people.find((m) => m.user_id === viewerId)?.taking_part ?? false,
      peopleCount: row.people.length,
      joinedAt: row.people.find((m) => m.user_id === viewerId)?.joined_at ?? exchange.createdAt,
      createdAt: exchange.createdAt,
      isPast: exchange.isPast,
    };
  });
}

// WHY the token sits beside `exchange`, not inside OrganiserExchange: only the organiser's page
// receives it, to build the invite link (GCO-004). The list and view types never carry it.
export type OrganiserExchangeDetail = { exchange: OrganiserExchange; inviteToken: string };

// One exchange for its organiser, or null when it is missing, cancelled, someone else's, or the
// viewer is only a member. WHY one answer for all of them: the page says "This exchange isn't
// available to you" without confirming the exchange exists (GC-029, S47).
export async function getOrganiserExchange(id: string, viewerId: string): Promise<OrganiserExchangeDetail | null> {
  if (!isUuid(id)) return null;
  const supabase = await createClient();
  const { data: viewRow, error } = await supabase.from("exchanges_visible").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error("Could not read the exchange.");
  const row = viewRow ? fromView(viewRow) : null;
  // WHY cancelled is "not available": cancelling arrives in slice 15, and get_exchange_invite_token
  // does not refuse a cancelled exchange yet (progress open item).
  if (!row || row.organiserId !== viewerId || row.cancelled) return null;

  const [people, state, token] = await Promise.all([
    supabase.rpc("get_exchange_people", { p_exchange: id }),
    supabase.rpc("exchange_state", { p_exchange: id }),
    supabase.rpc("get_exchange_invite_token", { p_exchange: id }),
  ]);
  if (people.error || state.error) throw new Error("Could not read the exchange.");
  // WHY "not available" once complete (slice 12, GCO-015; plan Q9): an exchange closes by itself after the gift day, and its page
  // arrives with slice 15. Until then the organiser gets the same answer a member already gets, not the pre-draw page.
  if (state.data === "complete") return null;
  if (token.error) {
    if (token.error.code === NOT_FOUND) return null;
    throw new Error("Could not read the invite link.");
  }

  const lines = toPersonLines(people.data);
  const takingPart = people.data.find((p) => p.is_me)?.taking_part ?? false;
  // WHY only when taking part: just-organising has no list row (GCO-004 S49).
  const myList = takingPart ? await readOwnList(id) : null;

  return {
    inviteToken: token.data,
    exchange: {
      id: row.id,
      name: row.name,
      note: row.note,
      budget: row.budget,
      tint: row.tint,
      joinByAt: row.joinByAt,
      drawMode: row.drawMode,
      drawAt: row.drawAt,
      giftDay: row.giftDay,
      approvalRequired: row.approvalRequired,
      takingPart,
      peopleCount: people.data.length,
      createdAt: row.createdAt,
      state: state.data,
      isOpen: state.data === "open",
      // WHY drawn and event_passed too (GCO-007 Edge, owner Q15): Remove works after the draw, and requests are decided while reopened.
      canManagePeople: state.data === "open" || state.data === "joining_closed" || state.data === "drawn" || state.data === "event_passed",
      people: lines,
      myList,
      reopenedUntil: row.reopenedUntil,
    },
  };
}

type PeopleRows = Database["public"]["Functions"]["get_exchange_people"]["Returns"];

// WHY no taking_part or ids in the line: faces and names only (GC-013).
function toPersonLines(rows: PeopleRows): PersonLine[] {
  return rows.map((p) => ({ name: p.display_name, isOrganiser: p.is_organiser, isMe: p.is_me }));
}

// The viewer's own list. WHY the strict parser: the answer is list status and nothing else.
async function readOwnList(id: string): Promise<OwnListSummary> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_exchange_list", { p_exchange: id });
  if (error) throw new Error("Could not read your list.");
  const parsed = parseMyExchangeList(data);
  if (!parsed) throw new Error("Could not read your list.");
  return { source: parsed.source, name: parsed.name, itemCount: parsed.itemCount };
}

// One exchange for an active member who is not the organiser, before or after the draw, or null. WHY one answer:
// missing, cancelled, not a member, left and removed all give "isn't available to you" (GC-029). The states after
// the draw (event passed, complete) arrive with slice 15.
export async function getMemberExchange(id: string, viewerId: string): Promise<MemberExchange | null> {
  if (!isUuid(id)) return null;
  const supabase = await createClient();
  const { data: viewRow, error } = await supabase.from("exchanges_visible").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error("Could not read the exchange.");
  const row = viewRow ? fromView(viewRow) : null;
  if (!row || row.cancelled || row.organiserId === viewerId) return null;

  const [people, state] = await Promise.all([
    supabase.rpc("get_exchange_people", { p_exchange: id }),
    supabase.rpc("exchange_state", { p_exchange: id }),
  ]);
  if (people.error || state.error) throw new Error("Could not read the exchange.");
  // WHY: get_exchange_people answers active members only, so an empty or me-less answer is "not a member".
  const lines = toPersonLines(people.data);
  if (!lines.some((p) => p.isMe)) return null;
  if (state.data !== "open" && state.data !== "joining_closed" && state.data !== "drawn") return null;
  const organiser = lines.find((p) => p.isOrganiser);
  if (!organiser) throw new Error("Could not read the exchange.");

  return {
    id: row.id,
    name: row.name,
    note: row.note,
    budget: row.budget,
    tint: row.tint,
    joinByAt: row.joinByAt,
    drawMode: row.drawMode,
    drawAt: row.drawAt,
    giftDay: row.giftDay,
    approvalRequired: row.approvalRequired,
    organiserName: organiser.name,
    people: lines,
    myList: await readOwnList(id),
    state: state.data,
    reopenedUntil: row.reopenedUntil,
  };
}

// One exchange for its organiser's edit page (GCO-010, slice 13). Returns null when the exchange is
// missing, cancelled, complete, or the viewer is not the organiser (AC-1). WHY no assignment, token,
// or member data: the edit form never reads them (pair secrecy; plan §6).
export async function getExchangeForEdit(id: string, viewerId: string): Promise<ExchangeForEdit | null> {
  if (!isUuid(id)) return null;
  const supabase = await createClient();
  const { data: viewRow, error } = await supabase.from("exchanges_visible").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error("Could not read the exchange.");
  const row = viewRow ? fromView(viewRow) : null;
  if (!row || row.organiserId !== viewerId || row.cancelled) return null;

  const { data: stateData, error: stateError } = await supabase.rpc("exchange_state", { p_exchange: id });
  if (stateError) throw new Error("Could not read the exchange.");
  // WHY same as getOrganiserExchange: a complete exchange is "not available" for editing (invariant 12).
  if (!stateData || stateData === "complete") return null;

  return {
    id: row.id,
    name: row.name,
    note: row.note ?? null,
    budget: row.budget,
    joinByAt: row.joinByAt,
    drawMode: row.drawMode,
    drawAt: row.drawAt ?? null,
    giftDay: row.giftDay,
    state: stateData,
    joinByReopened: row.reopenedUntil !== null,
  };
}

// What the organiser has to repair after someone left (GC-017, GCO-007, GCO-011), or null when nothing is needed or the caller is
// not the organiser (the database gives both the same empty answer). WHY a strict parser: the answer is a kind, a count, names and
// dates, and never a giver or a receiver. Throws when the read or the shape fails.
export async function getRepairStatus(exchangeId: string): Promise<OrganiserRepairStatus | null> {
  if (!isUuid(exchangeId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_repair_status", { p_exchange: exchangeId });
  if (error || !data) throw new Error("Could not read the repair status.");
  const row = data[0];
  if (!row) return null;
  const parsed = parseRepairStatus(row);
  if (!parsed) throw new Error("Could not read the repair status.");
  return parsed;
}

// The calculated status of each exchange, for the Exchanges rows after the draw (GC-008). WHY one call each: the status
// is computed in the database (plan §3) and no view carries it. An exchange whose status cannot be read is left out, so
// its row shows as it did before the draw rather than failing the page.
export async function getExchangeStates(ids: readonly string[]): Promise<Map<string, ExchangeStatus>> {
  const supabase = await createClient();
  const answers = await Promise.all(
    ids.map(async (id) => {
      const { data, error } = await supabase.rpc("exchange_state", { p_exchange: id });
      return error || !data ? null : ([id, data] as const);
    }),
  );
  return new Map(answers.filter((a): a is readonly [string, ExchangeStatus] => a !== null));
}
