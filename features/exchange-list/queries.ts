import "server-only";
import { budgetFromView, fromView } from "@/features/exchanges/queries";
import { listMyWishlists } from "@/features/wishlists/queries";
import { createClient } from "@/lib/supabase/server";
import type { BudgetRange } from "@/lib/money/budget";
import { countOverBudget } from "@/lib/money/budget";
import { isUuid } from "@/lib/validation/wishlist";
import { parseMyExchangeList } from "./parse";
import type { ExchangeListContext, MyExchangeList, MyIdeas, OwnerWishlistSummary } from "./types";

// Reads for Attach list (S11, S49) and You're in (S12). Every read runs under the signed-in person's
// Row Level Security; nothing here takes a user id from the client. The exchange is read through
// exchanges_visible, so the invite token is out by construction.

// One exchange for one of its active members, or null. WHY one answer for every refusal: a missing,
// cancelled, someone else's or already-drawn exchange all give the same "isn't available to you" page
// (GC-029). Open and joining-closed exchanges can be attached to before the draw. `afterDraw` (slice 11, GC-010) also lets
// drawn and gift-day-passed exchanges through, for the list page only: You're in stays a before-the-draw page, so its
// caller leaves it off. WHY the page may open after the draw but the database still decides what a person can change
// (attach only when nothing is attached, Remove wishlist only for a personal list).
export async function getExchangeForList(
  id: string,
  viewerId: string,
  options: { afterDraw?: boolean } = {},
): Promise<ExchangeListContext | null> {
  if (!isUuid(id)) return null;
  const supabase = await createClient();
  const { data: viewRow, error } = await supabase.from("exchanges_visible").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error("Could not read the exchange.");
  const row = viewRow ? fromView(viewRow) : null;
  if (!row || row.cancelled) return null;

  const [member, state] = await Promise.all([
    supabase
      .from("exchange_members")
      .select("taking_part, joined_at")
      .eq("exchange_id", id)
      .eq("user_id", viewerId)
      .eq("state", "active")
      .maybeSingle(),
    supabase.rpc("exchange_state", { p_exchange: id }),
  ]);
  if (member.error || state.error) throw new Error("Could not read the exchange.");
  if (!member.data) return null;
  const drawn = state.data === "drawn" || state.data === "event_passed";
  if (state.data !== "open" && state.data !== "joining_closed" && !(drawn && options.afterDraw)) return null;

  // WHY only for organiser-draws: step 1 of You're in names who will draw. The name comes from
  // get_exchange_people, which answers active members only and gives names, never emails.
  let organiserName: string | null = null;
  if (row.drawMode === "organiser_chooses" && row.organiserId !== viewerId) {
    const people = await supabase.rpc("get_exchange_people", { p_exchange: id });
    if (people.error) throw new Error("Could not read the exchange.");
    organiserName = people.data.find((p) => p.is_organiser)?.display_name ?? null;
  }

  return {
    id: row.id,
    name: row.name,
    tint: row.tint,
    budget: row.budget,
    joinByAt: row.joinByAt,
    drawMode: row.drawMode,
    drawAt: row.drawAt,
    giftDay: row.giftDay,
    approvalRequired: row.approvalRequired,
    isOrganiser: row.organiserId === viewerId,
    takingPart: member.data.taking_part,
    afterDraw: drawn,
    organiserName,
    // WHY GC-011 / R1-4: computed once here so callers never inspect the raw state string.
    joiningClosed: state.data === "joining_closed",
    // WHY R1-2: tick() only queues E23 when the member joined at least 24 h before join-by.
    joinedAt: member.data.joined_at,
  };
}

// The caller's own list in this exchange (GC-010). Null only when the answer is unreadable.
// WHY budget-hint-picker-detail: when budget has a maxKobo, fetch the attached wishlist's item prices and
// compute how many exceed the cap. The count goes into the exchange detail "Your part" subline and the
// You're in page. Only computed for source="wishlist" with a hard max (open-ended = nothing is over).
export async function getMyExchangeList(id: string, budget: BudgetRange | null = null): Promise<MyExchangeList | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_exchange_list", { p_exchange: id });
  if (error) throw new Error("Could not read your list.");
  const parsed = parseMyExchangeList(data);
  if (!parsed) return parsed;
  if (parsed.source === "wishlist" && parsed.wishlistId && budget?.maxKobo !== null && budget?.maxKobo !== undefined) {
    // WHY: a failed read leaves the count at 0, hiding the hint rather than breaking the page — acceptable for a quiet informational badge.
    const { data: items } = await supabase.from("wishlist_items").select("price_kobo").eq("wishlist_id", parsed.wishlistId);
    parsed.overBudgetCount = countOverBudget(budget, (items ?? []).map((i) => i.price_kobo));
  }
  return parsed;
}

// The caller's ideas for this exchange, attached or kept hidden behind a wishlist (GC-010). WHY the
// owner filter as well as Row Level Security: the query states whose list it means.
export async function getMyIdeas(exchangeId: string, viewerId: string): Promise<MyIdeas> {
  const supabase = await createClient();
  const { data: list, error } = await supabase
    .from("wishlists")
    .select("id")
    .eq("kind", "exchange_ideas")
    .eq("exchange_id", exchangeId)
    .eq("owner_id", viewerId)
    .maybeSingle();
  if (error) throw new Error("Could not read your ideas.");
  if (!list) return { listId: null, items: [] };

  const { data: items, error: itemsError } = await supabase
    .from("wishlist_items")
    .select("id, name, link, price_kobo, priority, note, updated_at")
    .eq("wishlist_id", list.id)
    .order("updated_at", { ascending: false });
  if (itemsError) throw new Error("Could not read your ideas.");
  return {
    listId: list.id,
    items: items.map((item) => ({
      id: item.id,
      name: item.name,
      link: item.link,
      priceKobo: item.price_kobo,
      priority: item.priority,
      note: item.note,
      updatedAt: item.updated_at,
    })),
  };
}

// The exchange's budget alone (GC-021, owner decision 2026-12-14, option B): the hard price cap on an
// exchange_ideas item. Null when the exchange cannot be read or has no budget — either way there is
// nothing to cap against. Never use this for a personal wishlist item: it isn't tied to one exchange.
export async function getExchangeBudget(id: string): Promise<BudgetRange | null> {
  if (!isUuid(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("exchanges_visible")
    .select("budget_min_kobo, budget_max_kobo")
    .eq("id", id)
    .maybeSingle();
  if (error || !data) return null;
  try {
    return budgetFromView(data.budget_min_kobo, data.budget_max_kobo);
  } catch {
    return null;
  }
}

// The person's own personal lists, for the picker and the current row. Ideas lists never appear.
export async function getMyPersonalLists(): Promise<OwnerWishlistSummary[]> {
  return listMyWishlists();
}

// WHY budget-hint-picker-detail: the picker shows how many items in each list exceed the exchange budget.
// One extra query fetches prices for all personal lists in one go (avoids N+1). No-op when no hard max.
export async function getMyPersonalListsWithBudget(budget: BudgetRange | null): Promise<OwnerWishlistSummary[]> {
  const lists = await listMyWishlists();
  if (!budget || budget.maxKobo === null || lists.length === 0) {
    return lists.map((l) => ({ ...l, overBudgetCount: 0 }));
  }
  const supabase = await createClient();
  const listIds = lists.map((l) => l.id);
  const { data: items } = await supabase
    .from("wishlist_items")
    .select("wishlist_id, price_kobo")
    .in("wishlist_id", listIds);
  // WHY: a failed read leaves the count at 0, hiding the hint rather than breaking the page — acceptable for a quiet informational badge.
  const pricesByList = new Map<string, (number | null)[]>();
  for (const listId of listIds) pricesByList.set(listId, []);
  if (items) {
    for (const item of items) {
      pricesByList.get(item.wishlist_id)?.push(item.price_kobo);
    }
  }
  return lists.map((l) => ({ ...l, overBudgetCount: countOverBudget(budget, pricesByList.get(l.id) ?? []) }));
}

// R1-3 (reviewer round 1, 2026-12-14): the price cap must be checked against the exchange the
// ideas LIST actually belongs to, never an exchange id the caller supplies. A caller-supplied id
// (wrong, no-budget, or made up) would otherwise skip the cap entirely even though Row Level
// Security would still allow the write. Read-only, scoped to the caller's own live list by RLS
// (wishlists_select_own_live); returns null for anything that is not that caller's own live
// exchange_ideas list, so a mismatched or forged id never resolves to someone else's budget.
export async function getIdeasListExchangeId(listId: string): Promise<string | null> {
  if (!isUuid(listId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("wishlists").select("exchange_id, kind").eq("id", listId).maybeSingle();
  if (error || !data || data.kind !== "exchange_ideas" || !data.exchange_id) return null;
  return data.exchange_id;
}

// Same guarantee as getIdeasListExchangeId, but starting from the item (updateIdeaItem only has the
// item id, not its list). Two reads, not a join, so each stays under the caller's own RLS exactly
// as the rest of this file does.
export async function getIdeaItemExchangeId(itemId: string): Promise<string | null> {
  if (!isUuid(itemId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("wishlist_items").select("wishlist_id").eq("id", itemId).maybeSingle();
  if (error || !data) return null;
  return getIdeasListExchangeId(data.wishlist_id);
}
