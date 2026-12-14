import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { greetingFor } from "../../features/home/greeting.ts";
import { actionCandidates, homeExchangesMode, isPastOnly, nextUp, orderBlocks, pickActions } from "../../features/home/pick.ts";
import { homeRowSub, homeRowTrailing, listCardSub } from "../../features/home/rows.ts";
import type { HomeData, HomeRow } from "../../features/home/types.ts";
import type { MyAssignment } from "../../features/draw/types.ts";
import type { ReadinessRow } from "../../features/participants/types.ts";
import type { ExchangeListItem } from "../../features/exchanges/types.ts";
import { formatShort, formatYmdShort } from "../../lib/dates/format.ts";
import { COLLAPSE_THRESHOLD, initialCollapse, nextCollapsed, type CollapseState } from "../../lib/ui/collapse.ts";

const LAGOS = "Africa/Lagos";
const NOW = new Date("2026-11-20T10:00:00Z");

describe("greetingFor (GC-006, AC-18)", () => {
  // Africa/Lagos is UTC+1 all year.
  const at = (hhmmUtc: string) => new Date(`2026-11-20T${hhmmUtc}:00Z`);
  it("changes at 12:00 and 18:00 in the viewer's zone", () => {
    expect(greetingFor(at("10:59"), LAGOS, "Amaka", "returning")).toBe("Good morning, Amaka.");
    expect(greetingFor(at("11:00"), LAGOS, "Amaka", "returning")).toBe("Good afternoon, Amaka.");
    expect(greetingFor(at("16:59"), LAGOS, "Amaka", "returning")).toBe("Good afternoon, Amaka.");
    expect(greetingFor(at("17:00"), LAGOS, "Amaka", "returning")).toBe("Good evening, Amaka.");
  });
  it("treats midnight as morning and 23:59 as evening (no hour 24)", () => {
    expect(greetingFor(at("23:00"), LAGOS, "Amaka", "returning")).toBe("Good morning, Amaka."); // 00:00 Lagos
    expect(greetingFor(at("22:59"), LAGOS, "Amaka", "returning")).toBe("Good evening, Amaka."); // 23:59 Lagos
  });
  it("reads the same instant differently in different zones", () => {
    const instant = new Date("2026-11-20T18:30:00Z");
    expect(greetingFor(instant, LAGOS, "Amaka", "returning")).toBe("Good evening, Amaka."); // 19:30
    expect(greetingFor(instant, "America/Los_Angeles", "Amaka", "returning")).toBe("Good morning, Amaka."); // 10:30
    expect(greetingFor(instant, "Asia/Tokyo", "Amaka", "returning")).toBe("Good morning, Amaka."); // 03:30 next day
  });
  it("falls back to Lagos for an invalid or empty zone", () => {
    const instant = new Date("2026-11-20T18:30:00Z");
    expect(greetingFor(instant, "Nowhere/Land", "Amaka", "returning")).toBe("Good evening, Amaka.");
    expect(greetingFor(instant, "", "Amaka", "returning")).toBe("Good evening, Amaka.");
  });
  it("welcomes a first visit whatever the time", () => {
    expect(greetingFor(at("23:00"), LAGOS, "Amaka", "first")).toBe("Welcome, Amaka.");
  });
});

describe("short dates", () => {
  it("shows a gift day as stored", () => {
    expect(formatYmdShort("2026-12-19")).toBe("19 Dec");
    expect(formatYmdShort("nonsense")).toBeNull();
  });
  it("shows a draw instant on the viewer's own day", () => {
    const draw = new Date("2026-11-27T05:00:00Z"); // 06:00 Lagos, 21:00 on the 26th in Los Angeles
    expect(formatShort(draw, LAGOS)).toBe("27 Nov");
    expect(formatShort(draw, "America/Los_Angeles")).toBe("26 Nov");
  });
});

describe("nextCollapsed (the shrinking tray, AC-22)", () => {
  const MAX = 2000;
  const scrollTo = (state: CollapseState, ...ys: number[]) => ys.reduce((s, y) => nextCollapsed(s, y, MAX), state);
  it("stays expanded under the threshold, collapses at 24 down", () => {
    expect(scrollTo(initialCollapse, 10, 23).collapsed).toBe(false);
    expect(scrollTo(initialCollapse, 10, 10 + COLLAPSE_THRESHOLD).collapsed).toBe(true);
  });
  it("expands after 24 up, not before", () => {
    const down = scrollTo(initialCollapse, 10, 200);
    expect(down.collapsed).toBe(true);
    expect(scrollTo(down, 190).collapsed).toBe(true);
    expect(scrollTo(down, 176).collapsed).toBe(false);
  });
  it("measures from the last direction change", () => {
    const down = scrollTo(initialCollapse, 10, 200);
    // up 10, down again 10: neither crosses 24 from its own anchor
    expect(scrollTo(down, 190, 200).collapsed).toBe(true);
  });
  it("expands at the top and near the bottom", () => {
    const down = scrollTo(initialCollapse, 10, 200);
    expect(scrollTo(down, 0).collapsed).toBe(false);
    expect(scrollTo(down, MAX - COLLAPSE_THRESHOLD).collapsed).toBe(false);
  });
  // WHY (T1-5): expanding at the bottom grows the page, so a small scroll down must not collapse it straight away.
  it("stays open after reaching the bottom until the viewer scrolls up 24", () => {
    const atEnd = scrollTo(initialCollapse, 10, 200, MAX - COLLAPSE_THRESHOLD);
    expect(atEnd).toMatchObject({ collapsed: false, atBottom: true });
    // The page grew, so the viewer is outside the zone again and scrolls down 30.
    const grown = nextCollapsed(atEnd, atEnd.last + 30, MAX + 200);
    expect(grown.collapsed).toBe(false);
    // Up 36 clears the memory; 30 down after that collapses.
    const up = nextCollapsed(grown, grown.last - 36, MAX + 200);
    expect(up.atBottom).toBe(false);
    expect(nextCollapsed(up, up.last + 30, MAX + 200).collapsed).toBe(true);
  });
});

function item(over: Partial<ExchangeListItem> = {}): ExchangeListItem {
  return {
    id: "e1",
    name: "Office Secret Santa",
    budget: { minKobo: 1_000_000, maxKobo: 2_000_000 },
    tint: "sand",
    joinByAt: "2026-11-27T17:00:00Z",
    drawMode: "at_join_by",
    drawAt: "2026-11-27T17:00:00Z",
    giftDay: "2026-12-19",
    approvalRequired: false,
    isOrganiser: false,
    takingPart: true,
    peopleCount: 4,
    createdAt: "2026-11-01T10:00:00Z",
    joinedAt: "2026-11-02T10:00:00Z",
    isPast: false,
    cancelled: false,
    cancelledByFirst: null,
    ...over,
  };
}
function row(over: Partial<HomeRow> = {}, itemOver: Partial<ExchangeListItem> = {}): HomeRow {
  return { item: item(itemOver), state: "open", waiting: [], readiness: null, repair: null, assignment: null, hasList: null, ...over };
}
const A1 = { assignmentId: "a1", revealed: false, personChanged: false };

describe("pickActions (AC-2, AC-3, AC-4)", () => {
  it("gives an organiser who only organises nothing personal", () => {
    const r = row({ state: "drawn", assignment: A1, hasList: false }, { isOrganiser: true, takingPart: false });
    expect(actionCandidates([r], NOW)).toEqual([]);
    expect(pickActions([]).top).toBeNull();
  });
  it("puts an unrevealed draw ahead of a list due tomorrow", () => {
    const drawn = row({ state: "drawn", assignment: A1 }, { id: "e2", name: "Zed" });
    const list = row({ state: "open", hasList: false }, { id: "e3", name: "Amos", drawAt: "2026-11-21T10:00:00Z" });
    const { top, moreCount } = pickActions(actionCandidates([list, drawn], NOW));
    expect(top?.kind).toBe("reveal");
    expect(moreCount).toBe(1);
  });
  it("treats a changed person as due now, naming nothing", () => {
    const r = row({ state: "drawn", assignment: { ...A1, personChanged: true } });
    expect(actionCandidates([r], NOW)[0]?.kind).toBe("changed");
  });
  it("skips a revealed draw and past exchanges", () => {
    expect(actionCandidates([row({ state: "drawn", assignment: { ...A1, revealed: true } })], NOW)).toEqual([]);
    expect(actionCandidates([row({ state: "open", hasList: false }, { isPast: true })], NOW)).toEqual([]);
  });
  it("orders lists by deadline, then by name, and counts the rest", () => {
    const a = row({ hasList: false }, { id: "a", name: "Bravo", drawAt: "2026-11-25T10:00:00Z" });
    const b = row({ hasList: false }, { id: "b", name: "Alpha", drawAt: "2026-11-25T10:00:00Z" });
    const c = row({ hasList: false }, { id: "c", name: "Zulu", drawAt: "2026-11-22T10:00:00Z" });
    const { top, moreCount } = pickActions(actionCandidates([a, b, c], NOW));
    expect(top?.exchangeName).toBe("Zulu");
    expect(moreCount).toBe(2);
    expect(pickActions(actionCandidates([a, b], NOW)).top?.exchangeName).toBe("Alpha");
  });
  it("uses the join-by when the organiser draws by hand", () => {
    const r = row({ hasList: false }, { drawMode: "organiser_chooses", drawAt: null, joinByAt: "2026-11-23T10:00:00Z" });
    expect(actionCandidates([r], NOW)[0]?.dueAt).toBe(new Date("2026-11-23T10:00:00Z").getTime());
  });
});

describe("orderBlocks (AC-5)", () => {
  const readiness = [
    { memberId: "m1", name: "Amaka Obi", isMe: true, hasWishlist: true, nudgedRecently: false },
    { memberId: "m2", name: "Emeka Eze", isMe: false, hasWishlist: false, nudgedRecently: false },
  ];
  const org = { isOrganiser: true };
  it("orders repair, requests, readiness, alone, and stops at two", () => {
    const repair = row({ state: "drawn", repair: { kind: "rematch", peopleNeeding: 1, leaverNames: ["X"], giftDay: "2026-12-19", reopenedUntil: null, remainingNames: [] } }, { ...org, id: "r" });
    const req = row({ waiting: ["Tolu"] }, { ...org, id: "q" });
    const ready = row({ readiness }, { ...org, id: "d" });
    const blocks = orderBlocks([ready, req, repair], NOW);
    expect(blocks.map((b) => b.kind)).toEqual(["repair", "requests"]);
  });
  it("shows one block per exchange: requests beat readiness", () => {
    const both = row({ waiting: ["Tolu"], readiness }, { ...org });
    expect(orderBlocks([both], NOW).map((b) => b.kind)).toEqual(["requests"]);
  });
  it("needs another person and a missing list for readiness", () => {
    expect(orderBlocks([row({ readiness: [readiness[0]!] }, org)], NOW)).toEqual([]);
    expect(orderBlocks([row({ readiness: [readiness[0]!, { ...readiness[1]!, hasWishlist: true }] }, org)], NOW)).toEqual([]);
  });
  it("gives members no organiser blocks", () => {
    expect(orderBlocks([row({ waiting: ["Tolu"], readiness })], NOW)).toEqual([]);
  });
  it("shows no readiness/Nudge block for a no-budget exchange (owner decision 2026-12-14)", () => {
    expect(orderBlocks([row({ readiness }, { ...org, budget: null })], NOW)).toEqual([]);
  });
  it("shows the invite block for an organiser who is alone while joining is open", () => {
    expect(orderBlocks([row({}, { ...org, peopleCount: 1 })], NOW).map((b) => b.kind)).toEqual(["alone"]);
  });
});

describe("homeRowSub and homeRowTrailing (AC-9)", () => {
  it("drawn, not revealed", () => {
    const r = row({ state: "drawn", assignment: A1 });
    expect(homeRowSub(r, LAGOS)).toBe("Names are drawn.");
    expect(homeRowTrailing(r, LAGOS, NOW)).toBe("Gifts 19 Dec");
  });
  it("drawn, revealed", () => {
    const r = row({ state: "drawn", assignment: { ...A1, revealed: true } });
    expect(homeRowSub(r, LAGOS)).toBe("You know who you got. Gifts on Sat 19 Dec.");
  });
  it("drawn, not taking part keeps the Exchanges line", () => {
    const r = row({ state: "drawn" }, { takingPart: false, isOrganiser: true });
    expect(homeRowSub(r, LAGOS)).toBe("Names are drawn. Gifts on Sat 19 Dec.");
    expect(homeRowTrailing(r, LAGOS, NOW)).toBe("Gifts 19 Dec");
  });
  it("organiser before the draw, with readiness", () => {
    const readiness = [
      { memberId: "1", name: "Me", isMe: true, hasWishlist: true, nudgedRecently: false },
      { memberId: "2", name: "A", isMe: false, hasWishlist: true, nudgedRecently: false },
      { memberId: "3", name: "B", isMe: false, hasWishlist: false, nudgedRecently: false },
    ];
    const r = row({ readiness }, { isOrganiser: true });
    expect(homeRowSub(r, LAGOS)).toBe("You organise this. 2 of 3 wishlists in.");
    expect(homeRowTrailing(r, LAGOS, NOW)).toBe("Draw 27 Nov");
  });
  it("a member before the draw uses the Exchanges wording and a draw date", () => {
    const r = row({}, { joinedAt: "2026-11-01T10:00:00Z" });
    expect(homeRowSub(r, LAGOS)).toBe("You're in. Names are drawn Fri 27 Nov.");
    expect(homeRowTrailing(r, LAGOS, NOW)).toBe("Draw 27 Nov");
  });
  it("has no trailing date for a manual draw or a draw that has passed", () => {
    expect(homeRowTrailing(row({}, { drawMode: "organiser_chooses", drawAt: null }), LAGOS, NOW)).toBeUndefined();
    expect(homeRowTrailing(row({ state: "joining_closed" }), LAGOS, NOW)).toBeUndefined();
    expect(homeRowTrailing(row({}, { drawAt: "2026-11-01T10:00:00Z" }), LAGOS, NOW)).toBeUndefined();
  });
  it("names the draw day or none on the wishlist card", () => {
    expect(listCardSub(row(), LAGOS)).toBe("Your giver has nothing to go on yet. Names are drawn on Fri 27 Nov.");
    expect(listCardSub(row({}, { drawMode: "organiser_chooses", drawAt: null }), LAGOS)).toBe("Your giver has nothing to go on yet.");
  });
});

describe("nextUp (AC-12)", () => {
  it("picks the soonest moment of any kind and words it for its kind", () => {
    const r = row({}, { joinByAt: "2026-11-25T17:00:00Z", drawAt: "2026-11-27T17:00:00Z", drawMode: "at_join_by" });
    expect(nextUp([r], NOW, LAGOS)).toEqual({ kind: "join", exchangeName: "Office Secret Santa", day: "Wed 25 Nov" });
  });
  it("falls to the draw, then the gift day", () => {
    const drawOnly = row({ state: "joining_closed" }, { joinByAt: "2026-11-10T17:00:00Z", drawAt: "2026-11-27T17:00:00Z" });
    // joining_closed with an automatic draw is "passed": it names no draw day
    expect(nextUp([drawOnly], NOW, LAGOS)?.kind).toBe("gift");
    const drawn = row({ state: "drawn" });
    expect(nextUp([drawn], NOW, LAGOS)).toEqual({ kind: "gift", exchangeName: "Office Secret Santa", day: "Sat 19 Dec" });
  });
  it("is null with nothing ahead", () => {
    expect(nextUp([row({ state: "drawn" }, { giftDay: "2026-11-01" })], NOW, LAGOS)).toBeNull();
    expect(nextUp([], NOW, LAGOS)).toBeNull();
  });
});

// WHY (AC-1, R1, CLAUDE.md core rule): Home must never reach a recipient, a giver or an email. A denylist of function names only
// catches the names someone thought of, so this is an ALLOWLIST: every import in features/home must be on the list below, no file
// there may call the database directly, and the fields of what Home carries are pinned. Adding anything new fails here and makes a
// person decide on purpose.
describe("pair secrecy allowlist (R1, R5, AC-1)", () => {
  function files(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const full = join(dir, name);
      return statSync(full).isDirectory() ? files(full) : /\.tsx?$/.test(name) ? [full] : [];
    });
  }

  // module -> the only names Home may take from it (value or type). Data reads are first; the rest is copy, format and display.
  const ALLOWED: Record<string, readonly string[]> = {
    "@/features/draw/queries": ["getMyAssignment"],
    "@/features/exchanges/queries": ["getExchangePeople", "getExchangeStates", "getRepairStatus", "listMyExchanges", "readOwnList"],
    "@/features/participants/queries": ["getJoinRequests", "getReadiness", "listMyPendingRequests"],
    "@/features/wishlists/queries": ["listMyWishlists"],
    "@/features/draw/copy": ["DRAW_COPY"],
    "@/features/draw/card-dismiss": ["cardKey"],
    "@/features/draw/components/CardDismiss": ["CardReset", "CardGate", "CardDismissButton"],
    "@/features/draw/components/DismissibleActionCard": ["DismissibleActionCard"],
    "@/features/draw/components/DismissRequestButton": ["DismissRequestButton"],
    "@/features/draw/format": ["drawDatePassed"],
    "@/features/draw/types": ["MyAssignment"],
    "@/features/exchanges/components/ExchangeBlock": ["ExchangeBlock"],
    "@/features/exchanges/components/LoadError": ["LoadError"],
    "@/features/exchanges/components/RepairBlock": ["RepairBlock"],
    "@/features/exchanges/copy": ["EXCHANGE_COPY"],
    "@/features/exchanges/repair-copy": ["CHANGED_COPY"],
    "@/features/exchanges/people": ["peopleStackLabel"],
    "@/features/exchanges/row-sub": ["rowSub"],
    "@/features/exchanges/timeline": ["lastJoinDay"],
    "@/features/exchanges/types": ["ExchangeListItem", "OrganiserRepairStatus", "PersonLine"],
    "@/features/joining/copy": ["firstName"],
    "@/features/onboarding/HowItWorks": ["HowItWorks"],
    "@/features/participants/components/JoinRequestBlock": ["JoinRequestBlock"],
    "@/features/participants/components/ReadinessBlock": ["ReadinessBlock"],
    "@/features/participants/readiness": ["summariseReadiness", "ReadinessSummary"],
    "@/features/participants/types": ["MyPendingRequest", "ReadinessRow"],
    "@/features/wishlists/components/VisibilityChip": ["VisibilityChip"],
    "@/features/wishlists/copy": ["itemCountLabel"],
    "@/features/wishlists/types": ["OwnerWishlistSummary"],
    "@/lib/supabase/database.types": ["Database"],
    "react": ["ReactNode"],
  };
  // Whole-module allowances: presentational code with no data of its own.
  const ALLOWED_PREFIXES = ["@/components/", "@/lib/dates/", "@phosphor-icons/react/dist/ssr"];

  type Import = { file: string; source: string; names: string[] };
  function importsOf(file: string): Import[] {
    const text = readFileSync(file, "utf8");
    const found: Import[] = [];
    for (const m of text.matchAll(/^import\s+(?:type\s+)?([\s\S]*?)\s+from\s+["']([^"']+)["'];?/gm)) {
      const clause = m[1] ?? "";
      const names: string[] = [];
      if (clause.includes("*")) names.push("*");
      const braced = /\{([\s\S]*)\}/.exec(clause)?.[1] ?? "";
      const def = clause.replace(/\{[\s\S]*\}/, "").replace(/,/g, "").trim();
      if (def && !def.includes("*")) names.push("default");
      for (const part of braced.split(",")) {
        const name = part.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0]?.trim();
        if (name) names.push(name);
      }
      found.push({ file, source: m[2] ?? "", names });
    }
    return found;
  }

  const all = files("features/home");

  it("finds the folder's files (so the checks below are not vacuous)", () => {
    expect(all.length).toBeGreaterThan(10);
    expect(all.flatMap(importsOf).length).toBeGreaterThan(30);
  });

  it("imports only allowed modules and exports", () => {
    for (const file of all) {
      const text = readFileSync(file, "utf8");
      // Side-effect imports, dynamic imports and require would slip past the parsed list.
      expect(text, file).not.toMatch(/^\s*import\s+["']/m);
      expect(text, file).not.toMatch(/\bimport\s*\(|\brequire\s*\(/);
    }
    for (const { file, source, names } of all.flatMap(importsOf)) {
      if (source.startsWith("./") || source.startsWith("../")) {
        // WHY: a relative path out of the folder would dodge the module list.
        expect(source.startsWith("../") && !/^\.\.\/(copy|greeting|load|pick|rows|types)$/.test(source), `${file}: ${source}`).toBe(false);
        continue;
      }
      if (ALLOWED_PREFIXES.some((p) => source.startsWith(p))) {
        expect(names, `${file}: ${source}`).not.toContain("*");
        continue;
      }
      const allowedNames = ALLOWED[source];
      expect(allowedNames, `${file} imports ${source}, which is not on the allowlist`).toBeDefined();
      for (const name of names) expect(allowedNames, `${file}: ${name} from ${source}`).toContain(name);
    }
  });

  it("never touches the database directly", () => {
    for (const file of all) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(/\.rpc\s*\(|\.from\s*\(|createClient|createServerClient|supabase\/(server|client|admin)/);
    }
  });

  it("carries only the pinned fields on a row, a section, the data, and the viewer's own assignment", () => {
    // Type level: a new or renamed field makes these fail typecheck.
    const rowKeys: Exact<keyof HomeRow, "item" | "state" | "waiting" | "readiness" | "repair" | "assignment" | "hasList"> = true;
    const dataKeys: Exact<keyof HomeData, "exchanges" | "requests" | "wishlists"> = true;
    const assignmentKeys: Exact<keyof MyAssignment, "assignmentId" | "revealed" | "personChanged"> = true;
    const readinessKeys: Exact<keyof ReadinessRow, "memberId" | "name" | "isMe" | "hasWishlist" | "nudgedRecently"> = true;
    expect([rowKeys, dataKeys, assignmentKeys, readinessKeys]).toEqual([true, true, true, true]);
    // Runtime: the same lists read from the source, so the test fails (not just the compiler) when a field is added.
    expect(typeFields("features/home/types.ts", "HomeRow")).toEqual(["assignment", "hasList", "item", "readiness", "repair", "state", "waiting"]);
    expect(typeFields("features/home/types.ts", "HomeData")).toEqual(["exchanges", "requests", "wishlists"]);
    expect(typeFields("features/draw/types.ts", "MyAssignment")).toEqual(["assignmentId", "personChanged", "revealed"]);
    expect(typeFields("features/participants/types.ts", "ReadinessRow")).toEqual(["hasWishlist", "isMe", "memberId", "name", "nudgedRecently"]);
  });
});

type Exact<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;

/** The top-level field names of `export type <name> = { ... }`, sorted. */
function typeFields(path: string, name: string): string[] {
  const text = readFileSync(path, "utf8");
  const start = text.indexOf(`export type ${name} = {`);
  if (start < 0) throw new Error(`${name} not found in ${path}`);
  const open = text.indexOf("{", start);
  let depth = 0;
  let end = open;
  for (; end < text.length; end++) {
    if (text[end] === "{") depth++;
    if (text[end] === "}" && --depth === 0) break;
  }
  const body = text.slice(open + 1, end);
  // Single-line form `{ a: string; b: number }` and multi-line form: split at depth 0 on ; , and newlines.
  const fields: string[] = [];
  let level = 0;
  let current = "";
  for (const ch of body) {
    if ("{[(<".includes(ch)) level++;
    if ("}])>".includes(ch)) level--;
    if (level === 0 && (ch === ";" || ch === "\n" || ch === ",")) {
      fields.push(current);
      current = "";
    } else current += ch;
  }
  fields.push(current);
  return fields
    .map((f) => /^\s*(?:readonly\s+)?(\w+)\??\s*:/.exec(f)?.[1])
    .filter((f): f is string => Boolean(f))
    .sort();
}

function makeMocks() {
  return {
    listMyExchanges: vi.fn(),
    getExchangePeople: vi.fn(),
    getExchangeStates: vi.fn(),
    getRepairStatus: vi.fn(),
    readOwnList: vi.fn(),
    getJoinRequests: vi.fn(),
    getReadiness: vi.fn(),
    listMyPendingRequests: vi.fn(),
    listMyWishlists: vi.fn(),
    getMyAssignment: vi.fn(),
  };
}

async function load(setup: (m: ReturnType<typeof makeMocks>) => void) {
  vi.resetModules();
  const m = makeMocks();
  setup(m);
  vi.doMock("server-only", () => ({}));
  vi.doMock("../../features/exchanges/queries", () => ({
    listMyExchanges: m.listMyExchanges,
    getExchangePeople: m.getExchangePeople,
    getExchangeStates: m.getExchangeStates,
    getRepairStatus: m.getRepairStatus,
    readOwnList: m.readOwnList,
  }));
  vi.doMock("../../features/participants/queries", () => ({
    getJoinRequests: m.getJoinRequests,
    getReadiness: m.getReadiness,
    listMyPendingRequests: m.listMyPendingRequests,
  }));
  vi.doMock("../../features/wishlists/queries", () => ({ listMyWishlists: m.listMyWishlists }));
  vi.doMock("../../features/draw/queries", () => ({ getMyAssignment: m.getMyAssignment }));
  const { loadHome } = await import("../../features/home/load.ts");
  return { m, loadHome };
}

describe("loadHome (waves, failures, takingPart)", () => {
  it("keeps wishlists when exchanges fail, and exchanges when wishlists fail", async () => {
    const a = await load((m) => {
      m.listMyExchanges.mockRejectedValue(new Error("x"));
      m.listMyPendingRequests.mockResolvedValue([]);
      m.listMyWishlists.mockResolvedValue([]);
    });
    const failed = await a.loadHome("u1");
    expect(failed.exchanges.ok).toBe(false);
    expect(failed.wishlists.ok).toBe(true);

    const b = await load((m) => {
      m.listMyExchanges.mockResolvedValue([item()]);
      m.getExchangeStates.mockResolvedValue(new Map([["e1", "open"]]));
      m.listMyPendingRequests.mockRejectedValue(new Error("x"));
      m.listMyWishlists.mockRejectedValue(new Error("x"));
      m.readOwnList.mockRejectedValue(new Error("x"));
    });
    const partial = await b.loadHome("u1");
    expect(partial.exchanges.ok).toBe(true);
    expect(partial.wishlists.ok).toBe(false);
    expect(partial.requests).toEqual([]);
    if (partial.exchanges.ok) expect(partial.exchanges.value.rows[0]?.hasList).toBeNull();
  });

  it("reads no assignment or list for an organiser who is not taking part, and no past exchanges", async () => {
    const { m, loadHome } = await load((m) => {
      m.listMyExchanges.mockResolvedValue([
        item({ id: "drawn", isOrganiser: true, takingPart: false }),
        item({ id: "open", isOrganiser: true, takingPart: false }),
        item({ id: "old", isPast: true }),
      ]);
      m.getExchangeStates.mockResolvedValue(
        new Map([
          ["drawn", "drawn"],
          ["open", "open"],
        ]),
      );
      m.getJoinRequests.mockResolvedValue([]);
      m.getReadiness.mockResolvedValue([]);
      m.getRepairStatus.mockResolvedValue(null);
      m.listMyPendingRequests.mockResolvedValue([]);
      m.listMyWishlists.mockResolvedValue([]);
    });
    const data = await loadHome("u1");
    expect(m.getMyAssignment).not.toHaveBeenCalled();
    expect(m.readOwnList).not.toHaveBeenCalled();
    expect(m.getExchangeStates).toHaveBeenCalledWith(["drawn", "open"]);
    expect(m.getReadiness).toHaveBeenCalledTimes(1);
    expect(m.getRepairStatus).toHaveBeenCalledTimes(1);
    if (data.exchanges.ok) expect(data.exchanges.value.past.map((p) => p.item.id)).toEqual(["old"]);
    // AC-32: with an active exchange, past rows are not read for faces.
    expect(m.getExchangePeople).not.toHaveBeenCalled();
  });

  it("starts every wave-3 read before any of them resolves", async () => {
    const release: Array<() => void> = [];
    const hang = () => new Promise<null>((resolve) => release.push(() => resolve(null)));
    const { m, loadHome } = await load((m) => {
      m.listMyExchanges.mockResolvedValue([item({ id: "a", isOrganiser: true }), item({ id: "b" })]);
      m.getExchangeStates.mockResolvedValue(
        new Map([
          ["a", "open"],
          ["b", "drawn"],
        ]),
      );
      m.getJoinRequests.mockImplementation(hang);
      m.getReadiness.mockImplementation(hang);
      m.readOwnList.mockImplementation(hang);
      m.getMyAssignment.mockImplementation(hang);
      m.listMyPendingRequests.mockResolvedValue([]);
      m.listMyWishlists.mockResolvedValue([]);
    });
    const pending = loadHome("u1");
    await vi.waitFor(() => expect(release.length).toBe(4));
    expect(m.getJoinRequests).toHaveBeenCalledTimes(1);
    expect(m.getReadiness).toHaveBeenCalledTimes(1);
    expect(m.readOwnList).toHaveBeenCalledTimes(1);
    expect(m.getMyAssignment).toHaveBeenCalledTimes(1);
    release.forEach((r) => r());
    await pending;
  });
});


describe("past-only Home (GC-006 state 10, AC-28, AC-30, AC-32, AC-33, AC-34)", () => {
  const past = (id: string, giftDay: string) => item({ id, isPast: true, giftDay });
  async function loadPast(setup: (m: ReturnType<typeof makeMocks>) => void) {
    return load((m) => {
      m.listMyPendingRequests.mockResolvedValue([]);
      m.listMyWishlists.mockResolvedValue([]);
      setup(m);
    });
  }

  it("lists every past exchange, newest gift day first, with names only", async () => {
    const { m, loadHome } = await loadPast((m) => {
      m.listMyExchanges.mockResolvedValue([past("a", "2025-12-19"), past("b", "2025-12-24"), past("c", "2024-12-20")]);
      m.getExchangePeople.mockImplementation(async (id: string) => [{ name: `Person of ${id}`, isOrganiser: true, isMe: false }]);
    });
    const data = await loadHome("u1");
    expect(data.exchanges.ok && data.exchanges.value.past.map((p) => p.item.id)).toEqual(["b", "a", "c"]);
    expect(data.exchanges.ok && data.exchanges.value.past[0]?.people).toEqual([{ name: "Person of b", isOrganiser: true, isMe: false }]);
    expect(m.getExchangePeople).toHaveBeenCalledTimes(3);
  });

  it("reads none of the active-state or pair-adjacent data for past rows (AC-33)", async () => {
    const { m, loadHome } = await loadPast((m) => {
      m.listMyExchanges.mockResolvedValue([past("a", "2025-12-19")]);
      m.getExchangePeople.mockResolvedValue([]);
    });
    await loadHome("u1");
    for (const read of [m.getExchangeStates, m.getReadiness, m.getRepairStatus, m.getJoinRequests, m.getMyAssignment, m.readOwnList]) {
      expect(read).not.toHaveBeenCalled();
    }
  });

  it("keeps the row and drops its faces when the names read fails", async () => {
    const { loadHome } = await loadPast((m) => {
      m.listMyExchanges.mockResolvedValue([past("a", "2025-12-19")]);
      m.getExchangePeople.mockRejectedValue(new Error("x"));
    });
    const data = await loadHome("u1");
    expect(data.exchanges.ok && data.exchanges.value.past).toEqual([{ item: expect.objectContaining({ id: "a" }), people: null }]);
  });

  it("reads no faces when a request is waiting (A8)", async () => {
    const { m, loadHome } = await load((m) => {
      m.listMyExchanges.mockResolvedValue([past("a", "2025-12-19")]);
      m.listMyPendingRequests.mockResolvedValue([{ requestId: "r", status: "pending" }]);
      m.listMyWishlists.mockResolvedValue([]);
    });
    await loadHome("u1");
    expect(m.getExchangePeople).not.toHaveBeenCalled();
  });

  it("decides the mode", () => {
    expect(isPastOnly(0, 0, 1)).toBe(true);
    expect(isPastOnly(1, 0, 1)).toBe(false);
    expect(isPastOnly(0, 1, 1)).toBe(false);
    expect(isPastOnly(0, 0, 0)).toBe(false);
    const ok = (rows: number, pastN: number) => ({
      ok: true as const,
      value: { rows: Array.from({ length: rows }, () => ({}) as HomeRow), past: Array.from({ length: pastN }, () => ({ item: item(), people: null })) },
    });
    const req = [{ requestId: "r", status: "pending" }] as unknown as HomeData["requests"];
    expect(homeExchangesMode({ exchanges: { ok: false }, requests: [] })).toBe("error");
    expect(homeExchangesMode({ exchanges: ok(1, 2), requests: [] })).toBe("active");
    expect(homeExchangesMode({ exchanges: ok(0, 2), requests: req })).toBe("active");
    expect(homeExchangesMode({ exchanges: ok(0, 2), requests: [] })).toBe("pastonly");
    expect(homeExchangesMode({ exchanges: ok(0, 0), requests: [] })).toBe("none");
  });

  it("words a past row as the board does, the same in every zone (AC-29)", async () => {
    const { rowSub } = await import("../../features/exchanges/row-sub.ts");
    const row = past("a", "2025-12-24");
    expect(rowSub(row, LAGOS, undefined)).toBe("Complete. Gifts were exchanged on Wed 24 Dec 2025.");
    expect(rowSub(row, "America/Los_Angeles", undefined)).toBe("Complete. Gifts were exchanged on Wed 24 Dec 2025.");
  });
});
