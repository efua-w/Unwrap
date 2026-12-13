import { getMyAssignment } from "@/features/draw/queries";
import { getExchangePeople, getExchangeStates, getRepairStatus, listMyExchanges, readOwnList } from "@/features/exchanges/queries";
import { getJoinRequests, getReadiness, listMyPendingRequests } from "@/features/participants/queries";
import { listMyWishlists } from "@/features/wishlists/queries";
import { isPastOnly } from "./pick";
import type { ExchangeStatus, HomePastRow, HomeData, HomeRow, HomeSection } from "./types";

// Everything Home reads, in three waves (GC-006). No new database objects: every read is one Exchanges already makes.
//
// WHY (pair secrecy, R1, R5): this file never calls get_my_recipient, open_recipient_list or getJoinRequestsWithEmail. The only
// assignment read is get_my_assignment, the viewer's OWN row, id and flags, no name. HomeData has no field for a recipient, a pair,
// a giver or an email address.
//
// Cost: wave 1 is 3 reads, wave 2 is one per active exchange, wave 3 is at most 3 per active exchange, all started together.
// Worst case about 4N + 4 calls (past-only: one names read per past exchange instead) in 3 sequential round trips, whatever N is. Each extra read has its own catch, so a failed one
// loses only its card, block or sub line, never a section.

async function section<T>(read: () => Promise<T>): Promise<HomeSection<T>> {
  try {
    return { ok: true, value: await read() };
  } catch {
    return { ok: false };
  }
}

const PRE_DRAW: readonly ExchangeStatus[] = ["open", "joining_closed"];

export async function loadHome(viewerId: string): Promise<HomeData> {
  // Wave 1. Requests are an extra: when they fail Home shows none.
  const [exchanges, requests, wishlists] = await Promise.all([
    section(() => listMyExchanges(viewerId)),
    listMyPendingRequests().catch(() => []),
    section(() => listMyWishlists()),
  ]);
  if (!exchanges.ok) return { exchanges: { ok: false }, requests, wishlists };

  // A1 (revised, GC-006 state 10): Home shows active exchanges, and past ones only when there is nothing else to show.
  const active = exchanges.value.filter((item) => !item.isPast);
  // WHY gift day descending: the board lists the most recent first; a YYYY-MM-DD string sorts as a date.
  const pastItems = exchanges.value.filter((item) => item.isPast).sort((a, b) => b.giftDay.localeCompare(a.giftDay));
  // WHY faces only for past-only: that is the one state that shows past rows, so no other state pays for the reads (AC-33). One
  // names-only read per row, in one wave, each with its own catch: a failed read costs that row its faces, never the row.
  const past: HomePastRow[] = await Promise.all(
    pastItems.map(async (item) => ({
      item,
      people: isPastOnly(active.length, requests.length, pastItems.length) ? await getExchangePeople(item.id).catch(() => null) : null,
    })),
  );

  // Wave 2.
  const states = active.length > 0 ? await getExchangeStates(active.map((i) => i.id)).catch(() => new Map<string, ExchangeStatus>()) : new Map<string, ExchangeStatus>();

  // Wave 3: one Promise.all, each read with its own catch.
  const reads = active.map((item) => {
    const state = states.get(item.id) ?? null;
    const pre = state !== null && PRE_DRAW.includes(state);
    const drawn = state === "drawn";
    const repairable = state === "drawn" || state === "event_passed";
    return Promise.all([
      item.isOrganiser ? getJoinRequests(item.id).then((r) => r.map((x) => x.name)).catch(() => []) : Promise.resolve([] as string[]),
      item.isOrganiser && pre ? getReadiness(item.id).catch(() => null) : Promise.resolve(null),
      item.isOrganiser && repairable ? getRepairStatus(item.id).catch(() => null) : Promise.resolve(null),
      // WHY takingPart: an organiser who only organises gives to nobody (R3).
      item.takingPart && drawn ? getMyAssignment(item.id).catch(() => null) : Promise.resolve(null),
      item.takingPart && pre ? readOwnList(item.id).then((l) => l.source !== "none").catch(() => null) : Promise.resolve(null),
    ]);
  });
  const extras = await Promise.all(reads);
  const rows: HomeRow[] = active.map((item, i) => {
    const [waiting, readiness, repair, assignment, hasList] = extras[i] ?? [[], null, null, null, null];
    return { item, state: states.get(item.id) ?? null, waiting, readiness, repair, assignment, hasList };
  });

  return { exchanges: { ok: true, value: { rows, past } }, requests, wishlists };
}
