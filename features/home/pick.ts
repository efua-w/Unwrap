import { drawDatePassed } from "@/features/draw/format";
import { summariseReadiness, type ReadinessSummary } from "@/features/participants/readiness";
import type { OrganiserRepairStatus } from "@/features/exchanges/types";
import { lastJoinDay } from "@/features/exchanges/timeline";
import { formatDay, formatYmdDay, parseYmd } from "@/lib/dates/format";
import type { NextUpKind } from "./copy";
import type { HomeData, HomeRow } from "./types";

// Pure decisions for Home (GC-006): which one card, which blocks (at most two), what is next. No DOM and no reads.

const PRE_DRAW = ["open", "joining_closed"] as const;
export function isPreDraw(row: HomeRow): boolean {
  return row.state !== null && (PRE_DRAW as readonly string[]).includes(row.state);
}
const isDrawnState = (row: HomeRow) => row.state === "drawn" || row.state === "event_passed";

// ---- the one action card ----

export type ActionCandidate =
  | { kind: "reveal" | "changed"; exchangeId: string; exchangeName: string; assignmentId: string; dueAt: number }
  | {
      kind: "wishlist";
      exchangeId: string;
      exchangeName: string;
      dueAt: number;
      drawMode: HomeRow["item"]["drawMode"];
      drawAt: string | null;
    };

/**
 * The things that need THIS person, from rows they take part in. WHY `takingPart` first (R3, pair secrecy): an organiser who
 * only organises gives to nobody, so nothing personal is theirs, and the database returns no assignment for them anyway.
 * (i) names drawn and not revealed: due now. (ii) a changed person: due now. (iii) before the draw with no list attached:
 * due at the draw (automatic) or at the join-by (manual).
 */
export function actionCandidates(rows: readonly HomeRow[], now: Date): ActionCandidate[] {
  const out: ActionCandidate[] = [];
  for (const row of rows) {
    const { item, assignment } = row;
    if (!item.takingPart || item.isPast) continue;
    if (row.state === "drawn" && assignment) {
      if (assignment.personChanged) {
        out.push({ kind: "changed", exchangeId: item.id, exchangeName: item.name, assignmentId: assignment.assignmentId, dueAt: now.getTime() });
      } else if (!assignment.revealed) {
        out.push({ kind: "reveal", exchangeId: item.id, exchangeName: item.name, assignmentId: assignment.assignmentId, dueAt: now.getTime() });
      }
    } else if (isPreDraw(row) && row.hasList === false) {
      const due = item.drawMode === "at_join_by" && item.drawAt ? item.drawAt : item.joinByAt;
      out.push({
        kind: "wishlist",
        exchangeId: item.id,
        exchangeName: item.name,
        dueAt: new Date(due).getTime(),
        drawMode: item.drawMode,
        drawAt: item.drawAt,
      });
    }
  }
  return out;
}

/** The most urgent candidate, and how many others also need the person (the "{n} more need you" line). */
export function pickActions(candidates: readonly ActionCandidate[]): { top: ActionCandidate | null; moreCount: number } {
  const sorted = [...candidates].sort((a, b) => a.dueAt - b.dueAt || a.exchangeName.localeCompare(b.exchangeName));
  const [top] = sorted;
  return { top: top ?? null, moreCount: Math.max(0, sorted.length - 1) };
}

// ---- the blocks (at most two) ----

export type HomeBlock =
  | { kind: "repair"; row: HomeRow; status: OrganiserRepairStatus }
  | { kind: "requests"; row: HomeRow; names: string[] }
  | { kind: "readiness"; row: HomeRow; summary: ReadinessSummary }
  | { kind: "alone"; row: HomeRow };

/**
 * The organiser's blocks, as Exchanges orders them: repairs, then requests, then readiness, then "only you so far"; one block
 * per exchange (a request beats readiness and the invite for the same exchange); two at most (GC-008).
 */
export function orderBlocks(rows: readonly HomeRow[], now: Date): HomeBlock[] {
  const mine = rows.filter((r) => r.item.isOrganiser && !r.item.isPast);
  const repairs: HomeBlock[] = mine.flatMap((row) =>
    isDrawnState(row) && row.repair && row.repair.kind !== "reopened" ? [{ kind: "repair" as const, row, status: row.repair }] : [],
  );
  const requests: HomeBlock[] = mine.flatMap((row) => (row.waiting.length > 0 ? [{ kind: "requests" as const, row, names: row.waiting }] : []));
  const readiness: HomeBlock[] = mine.flatMap((row) => {
    // WHY no budget (owner decision 2026-12-14): the Nudge action is removed for a no-budget exchange, and
    // this block exists only to offer it, so no dedicated readiness/Nudge card shows at all.
    if (!isPreDraw(row) || !row.readiness || row.item.budget === null) return [];
    const summary = summariseReadiness(row.readiness);
    // WHY at least one other person and one missing list: otherwise there is nobody to nudge.
    const others = row.readiness.filter((r) => !r.isMe).length;
    return others >= 1 && summary.missing.length > 0 ? [{ kind: "readiness" as const, row, summary }] : [];
  });
  const alone = mine.find(
    (row) => row.item.peopleCount === 1 && row.waiting.length === 0 && new Date(row.item.joinByAt) > now && !isDrawnState(row),
  );
  const ordered: HomeBlock[] = [...repairs, ...requests, ...readiness, ...(alone ? [{ kind: "alone" as const, row: alone }] : [])];
  const seen = new Set<string>();
  const one = ordered.filter((b) => {
    if (seen.has(b.row.item.id)) return false;
    seen.add(b.row.item.id);
    return true;
  });
  return one.slice(0, 2);
}

// ---- what is next ----

export type NextUp = { kind: NextUpKind; exchangeName: string; day: string };

const END_OF_DAY_MS = 86_400_000 - 1;

/**
 * The soonest upcoming moment of any kind: joining closing (while open), the automatic draw, a gift day (to the end of that day).
 * Null when there is none. WHY the day is already worded in the viewer's zone, except the gift day, which shows as stored.
 */
export function nextUp(rows: readonly HomeRow[], now: Date, timeZone: string): NextUp | null {
  const found: Array<{ at: number; value: NextUp }> = [];
  const consider = (at: number, value: NextUp) => {
    if (at > now.getTime()) found.push({ at, value });
  };
  for (const row of rows) {
    const { item } = row;
    if (item.isPast) continue;
    if (row.state === "open") {
      consider(new Date(item.joinByAt).getTime(), { kind: "join", exchangeName: item.name, day: lastJoinDay(item, timeZone) });
    }
    if (isPreDraw(row) && item.drawMode === "at_join_by" && item.drawAt && !drawDatePassed(row.state ?? "", item.drawMode)) {
      consider(new Date(item.drawAt).getTime(), { kind: "draw", exchangeName: item.name, day: formatDay(new Date(item.drawAt), timeZone) });
    }
    const gift = parseYmd(item.giftDay);
    const giftLabel = formatYmdDay(item.giftDay);
    if (gift && giftLabel) {
      const startOfDay = Date.UTC(gift.getUTCFullYear(), gift.getUTCMonth(), gift.getUTCDate());
      consider(startOfDay + END_OF_DAY_MS, { kind: "gift", exchangeName: item.name, day: giftLabel });
    }
  }
  found.sort((a, b) => a.at - b.at);
  return found[0]?.value ?? null;
}

// ---- which exchanges section ----

/**
 * Past exchanges show on Home only when nothing else would (GC-006 state 10; A1 revised, A8): no active exchange and no request,
 * pending or closed. WHY the loader and the page share this: the faces are read for exactly the rows that are shown.
 */
export function isPastOnly(activeCount: number, requestCount: number, pastCount: number): boolean {
  return activeCount === 0 && requestCount === 0 && pastCount > 0;
}

export type ExchangesMode = "error" | "active" | "pastonly" | "none";

export function homeExchangesMode(data: Pick<HomeData, "exchanges" | "requests">): ExchangesMode {
  if (!data.exchanges.ok) return "error";
  const { rows, past } = data.exchanges.value;
  if (rows.length > 0 || data.requests.length > 0) return "active";
  return isPastOnly(rows.length, data.requests.length, past.length) ? "pastonly" : "none";
}
