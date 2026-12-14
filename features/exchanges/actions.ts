"use server";

import { revalidatePath } from "next/cache";
import { buildInviteUrl } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/validation/wishlist";
import { fieldFromHint, isDrawMode, isHm, parseExchangeInput, type ErrorCode, type ExchangeErrors, type FieldKey } from "@/lib/validation/exchange";
import { isValidBudgetRange, type BudgetRange } from "@/lib/money/budget";
import { isValidTimeZone } from "@/lib/dates/timezone";
import { nextYmd, parseYmd, wallClockIn } from "@/lib/dates/format";
import { instantFromWallClock } from "@/lib/dates/zoned";
import { repairHint } from "./repair";

// Server Action for Start exchange (GCO-001..003). It validates its input, never takes a user id
// (create_exchange reads the caller from the session), and returns a result instead of throwing.
// Authorisation and every rule that needs the clock are the database's (plan §6); this does not
// repeat them.

// R1-7 (reviewer round 1, 2026-12-14): a typed wire shape, not `unknown`, so a caller sending the
// wrong budget shape (the StartExchangeFlow.tsx bug the builder fixed in round 2 — a nested
// `BudgetRange` instead of these two flat fields, silently saving "no budget" every time) fails to
// typecheck instead of silently parsing as null. Matches the flat fields parseExchangeInput's own
// parseBudget reads (lib/validation/exchange.ts), which mirror the database's own flat columns.
// WHY still `unknown` inside parseExchangeInput itself: a Server Action's arguments are plain JSON
// over the wire regardless of this type, so the runtime parse there stays the real validation; this
// type only gives in-repo callers a compile-time check they didn't have before.
export type CreateExchangeInput = {
  name: string;
  note: string;
  budgetMinKobo: number | null;
  budgetMaxKobo: number | null;
  joinByDate: string;
  drawMode: string;
  drawTime: string;
  giftDay: string;
  timeZone: string;
  takingPart: boolean;
  approvalRequired: boolean;
};

export type CreateExchangeResult =
  | { ok: true; id: string }
  | { ok: false; reason: "invalid"; errors: ExchangeErrors }
  | { ok: false; reason: "signed-out" | "failed" };

// WHY 22023: create_exchange refuses bad input with invalid_parameter_value and the field as the hint.
const INVALID_PARAMETER = "22023";

export async function createExchange(input: CreateExchangeInput): Promise<CreateExchangeResult> {
  const parsed = parseExchangeInput(input);
  if (!parsed.ok) {
    return Object.keys(parsed.errors).length > 0 ? { ok: false, reason: "invalid", errors: parsed.errors } : { ok: false, reason: "failed" };
  }
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, reason: "signed-out" };

  const v = parsed.value;
  const { data, error } = await supabase.rpc("create_exchange", {
    p_name: v.name,
    p_note: v.note ?? "",
    // WHY the cast: create_exchange's SQL parameters are nullable integers (null = no budget), but
    // Postgres doesn't expose scalar RPC-parameter nullability, so the generated type is always `number`.
    p_budget_min_kobo: (v.budget?.minKobo ?? null) as number,
    p_budget_max_kobo: (v.budget?.maxKobo ?? null) as number,
    p_join_by_date: v.joinByDate,
    p_draw_mode: v.drawMode,
    p_draw_time: v.drawTime,
    p_gift_day: v.giftDay,
    p_time_zone: v.timeZone,
    p_taking_part: v.takingPart,
    p_approval_required: v.approvalRequired,
  });
  if (error || !data) {
    if (error?.code === INVALID_PARAMETER) {
      const mapped = fieldFromHint(error.hint, v);
      if (mapped) {
        const field: FieldKey = mapped.field;
        const code: ErrorCode = mapped.code;
        return { ok: false, reason: "invalid", errors: { [field]: code } };
      }
    }
    return { ok: false, reason: "failed" };
  }
  revalidatePath("/exchanges");
  return { ok: true, id: data };
}

export type ResetInviteResult =
  | { ok: true; inviteUrl: string }
  | { ok: false; reason: "signed-out" | "ended" | "failed" };

// GCO-005 Reset link. The database decides who may (reset_invite_token: organiser only, P0002 for anyone
// else) and refuses a cancelled or complete exchange (22023). WHY the new link is built here and returned:
// it is made from SITE_URL on the server, and goes only to the organiser who asked (token stays
// organiser-only, AC-5).
// Server Action for Edit exchange (GCO-010, slice 13). Validates the input and calls update_exchange.
// WHY same pattern as createExchange: parse first, call the RPC with clean values, map 22023 hints to
// field errors. The database enforces locked-field rules and date order (plan §6).
export type UpdateExchangeInput = {
  name: string;
  note: string;
  /** null = no budget (owner decision 2026-12-14). */
  budget: BudgetRange | null;
  joinByDate: string;
  drawMode: string;
  drawTime: string;
  giftDay: string;
  timeZone: string;
  notify: boolean;
};

export type UpdateExchangeResult =
  | { ok: true }
  | { ok: false; reason: "invalid"; errors: ExchangeErrors }
  | { ok: false; reason: "signed-out" | "not-found" | "locked" | "failed" };

export async function updateExchange(exchangeId: string, input: UpdateExchangeInput): Promise<UpdateExchangeResult> {
  if (!isUuid(exchangeId)) return { ok: false, reason: "not-found" };

  // Basic input sanity (the database enforces the full rules; this only filters obviously bad values).
  const errors: ExchangeErrors = {};
  if (!isValidBudgetRange(input.budget)) errors.budget = "missing";
  if (!parseYmd(input.joinByDate)) errors.joinBy = "missing";
  if (!parseYmd(input.giftDay)) errors.giftDay = "missing";
  const drawMode = isDrawMode(input.drawMode) ? input.drawMode : null;
  if (!drawMode) errors.joinBy = "missing";
  if (drawMode === "at_join_by" && !isHm(input.drawTime)) errors.drawTime = "missing";
  if (Object.keys(errors).length > 0) return { ok: false, reason: "invalid", errors };
  if (!drawMode) return { ok: false, reason: "failed" };
  if (!isValidTimeZone(input.timeZone)) return { ok: false, reason: "failed" };

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, reason: "signed-out" };

  const { error } = await supabase.rpc("update_exchange", {
    p_exchange: exchangeId,
    p_name: input.name,
    p_note: input.note || "",
    // WHY the cast: see createExchange above — same generated-type limitation for nullable budget.
    p_budget_min_kobo: (input.budget?.minKobo ?? null) as number,
    p_budget_max_kobo: (input.budget?.maxKobo ?? null) as number,
    p_join_by_date: input.joinByDate,
    p_draw_mode: drawMode,
    p_draw_time: drawMode === "at_join_by" ? input.drawTime : "00:00",
    p_gift_day: input.giftDay,
    p_time_zone: input.timeZone,
    p_notify: input.notify,
  });

  if (error) {
    if (error.code === INVALID_PARAMETER) {
      if (error.hint === "locked") return { ok: false, reason: "locked" };
      if (error.hint === "closed") return { ok: false, reason: "not-found" };
      const mapped = fieldFromHint(error.hint, {
        joinByDate: input.joinByDate,
        drawMode: drawMode ?? "at_join_by",
        drawTime: input.drawTime,
        giftDay: input.giftDay,
      });
      if (mapped) {
        const field: FieldKey = mapped.field;
        const code: ErrorCode = mapped.code;
        return { ok: false, reason: "invalid", errors: { [field]: code } };
      }
    }
    if (error.code === "P0002") return { ok: false, reason: "not-found" };
    return { ok: false, reason: "failed" };
  }

  revalidatePath(`/exchanges/${exchangeId}`);
  revalidatePath(`/exchanges/${exchangeId}/edit`);
  return { ok: true };
}

export async function resetInviteLink(exchangeId: string): Promise<ResetInviteResult> {
  if (!isUuid(exchangeId)) return { ok: false, reason: "failed" };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, reason: "signed-out" };
  const { data, error } = await supabase.rpc("reset_invite_token", { p_exchange: exchangeId });
  if (error || !data) return { ok: false, reason: error?.code === INVALID_PARAMETER ? "ended" : "failed" };
  revalidatePath(`/exchanges/${exchangeId}`);
  return { ok: true, inviteUrl: await buildInviteUrl(data) };
}

// Leaving and the blind repairs (GC-017, GCO-007, GCO-011; slice 14). WHY ids only and results of kinds and counts: the database
// reads the caller from the session and decides every rule under the exchange lock, and no function returns a giver or a
// receiver, so nothing here can hand the organiser a pair. A refusal comes back as a closed reason, never a database message.
const SIGNED_OUT = "42501";
const NOT_FOUND = "P0002";

export type LeaveResult = { ok: true; drawn: boolean } | { ok: false; reason: "signed-out" | "ended" | "failed" };

export async function leaveExchange(exchangeId: unknown): Promise<LeaveResult> {
  if (typeof exchangeId !== "string" || !isUuid(exchangeId)) return { ok: false, reason: "failed" };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, reason: "signed-out" };
  const { data, error } = await supabase.rpc("leave_exchange", { p_exchange: exchangeId });
  if (error) {
    if (error.code === SIGNED_OUT) return { ok: false, reason: "signed-out" };
    // WHY P0002 reads "ended": not a member any more (a second tap, or removed first) leaves nothing to leave.
    if (error.code === NOT_FOUND || (error.code === INVALID_PARAMETER && repairHint(error.hint) !== "other")) return { ok: false, reason: "ended" };
    return { ok: false, reason: "failed" };
  }
  const row = data?.[0];
  if (!row || typeof row.drawn !== "boolean") return { ok: false, reason: "failed" };
  // WHY the layout: Exchanges, Activity, the tab badge and the exchange page all change when someone leaves.
  revalidatePath("/", "layout");
  return { ok: true, drawn: row.drawn };
}

export type RepairResult =
  | { ok: true; count: number; told?: number }
  | { ok: false; reason: "signed-out" | "nothing" | "none_eligible" | "ended" | "failed" };

function repairFailure(error: { code?: string; hint?: string | null }): RepairResult {
  if (error.code === SIGNED_OUT) return { ok: false, reason: "signed-out" };
  // WHY P0002 reads "ended": the database gives a non-organiser and a missing exchange the same answer.
  if (error.code === NOT_FOUND) return { ok: false, reason: "ended" };
  if (error.code === INVALID_PARAMETER) {
    const hint = repairHint(error.hint);
    if (hint === "nothing" || hint === "none_eligible" || hint === "ended") return { ok: false, reason: hint };
  }
  return { ok: false, reason: "failed" };
}

async function organiserSession() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  return auth.user ? supabase : null;
}

// GC-017 Fix the pairs: the blind re-match. Returns how many people got someone new, never who.
export async function fixPairs(exchangeId: unknown): Promise<RepairResult> {
  if (typeof exchangeId !== "string" || !isUuid(exchangeId)) return { ok: false, reason: "failed" };
  const supabase = await organiserSession();
  if (!supabase) return { ok: false, reason: "signed-out" };
  const { data, error } = await supabase.rpc("fix_pairs", { p_exchange: exchangeId });
  if (error) return repairFailure(error);
  const row = data?.[0];
  if (!row) return { ok: false, reason: "failed" };
  revalidatePath("/", "layout");
  return { ok: true, count: row.people_changed };
}

// GC-017, GCO-011 Draw all names again: a full re-draw. Returns how many people it covered and how many were emailed.
export async function redrawNames(exchangeId: unknown): Promise<RepairResult> {
  if (typeof exchangeId !== "string" || !isUuid(exchangeId)) return { ok: false, reason: "failed" };
  const supabase = await organiserSession();
  if (!supabase) return { ok: false, reason: "signed-out" };
  const { data, error } = await supabase.rpc("redraw_names", { p_exchange: exchangeId });
  if (error) return repairFailure(error);
  const row = data?.[0];
  if (!row) return { ok: false, reason: "failed" };
  revalidatePath("/", "layout");
  return { ok: true, count: row.people_count, told: row.told };
}

// GC-017 Give them someone (after the gift day). `ignoreExclusions` is the one-off override after a "nobody eligible" refusal
// (owner Q12): it is only ever true when the organiser pressed the override control.
export async function giveThemSomeone(exchangeId: unknown, ignoreExclusions: unknown = false): Promise<RepairResult> {
  if (typeof exchangeId !== "string" || !isUuid(exchangeId)) return { ok: false, reason: "failed" };
  const supabase = await organiserSession();
  if (!supabase) return { ok: false, reason: "signed-out" };
  const { data, error } = await supabase.rpc("give_them_someone", {
    p_exchange: exchangeId,
    p_ignore_exclusions: ignoreExclusions === true,
  });
  if (error) return repairFailure(error);
  const row = data?.[0];
  if (!row) return { ok: false, reason: "failed" };
  revalidatePath("/", "layout");
  return { ok: true, count: row.people_changed };
}

export type ReopenResult =
  | { ok: true; told: number; until: string }
  | { ok: false; reason: "signed-out" | "past" | "after_gift_day" | "nothing" | "invalid" | "failed" };

// GCO-007 Reopen joining. WHY the moment is built here: the organiser picks a date in their own zone, and the instant keeps the
// exchange's own time of day (the draw time, or the end of the day for "When I choose"), the same way Start exchange sets it.
// The rules (in the future, before the gift day, only with 2 left) are the database's.
export async function reopenJoining(exchangeId: unknown, joinByDate: unknown, timeZone: unknown): Promise<ReopenResult> {
  if (typeof exchangeId !== "string" || !isUuid(exchangeId)) return { ok: false, reason: "failed" };
  if (typeof joinByDate !== "string" || !parseYmd(joinByDate)) return { ok: false, reason: "invalid" };
  if (typeof timeZone !== "string" || !isValidTimeZone(timeZone)) return { ok: false, reason: "failed" };
  const supabase = await organiserSession();
  if (!supabase) return { ok: false, reason: "signed-out" };

  const { data: view, error: viewError } = await supabase.from("exchanges_visible").select("draw_mode, draw_at").eq("id", exchangeId).maybeSingle();
  if (viewError || !view) return { ok: false, reason: "failed" };
  const at =
    view.draw_mode === "at_join_by" && view.draw_at
      ? instantFromWallClock(joinByDate, wallClockIn(new Date(view.draw_at), timeZone).hm, timeZone)
      : instantFromWallClock(nextYmd(joinByDate) ?? "", "00:00", timeZone);
  if (!at) return { ok: false, reason: "invalid" };

  const { data, error } = await supabase.rpc("reopen_joining", { p_exchange: exchangeId, p_join_by: at.toISOString() });
  if (error) {
    if (error.code === SIGNED_OUT) return { ok: false, reason: "signed-out" };
    if (error.code === NOT_FOUND) return { ok: false, reason: "nothing" };
    if (error.code === INVALID_PARAMETER) {
      const hint = repairHint(error.hint);
      if (hint === "past" || hint === "after_gift_day" || hint === "nothing") return { ok: false, reason: hint };
    }
    return { ok: false, reason: "failed" };
  }
  const row = data?.[0];
  if (!row) return { ok: false, reason: "failed" };
  revalidatePath("/", "layout");
  return { ok: true, told: row.told, until: at.toISOString() };
}

// Cancel, hand over and complete (GCO-013, GCO-014, GCO-015; slice 15). WHY ids only: the database reads the caller from the session,
// locks the exchange and decides every rule (who may, which states). WHY the results are closed reasons and counts: no function returns a
// giver, a receiver or an address, and a refusal never carries a database message. "ended" is the exchange being cancelled or complete
// already (a second tap, or another device first), which the page shows after a refresh.
export type CancelResult = { ok: true; told: number } | { ok: false; reason: "signed-out" | "ended" | "failed" };

export async function cancelExchange(exchangeId: unknown): Promise<CancelResult> {
  if (typeof exchangeId !== "string" || !isUuid(exchangeId)) return { ok: false, reason: "failed" };
  const supabase = await organiserSession();
  if (!supabase) return { ok: false, reason: "signed-out" };
  const { data, error } = await supabase.rpc("cancel_exchange", { p_exchange: exchangeId });
  if (error) {
    if (error.code === SIGNED_OUT) return { ok: false, reason: "signed-out" };
    if (error.code === NOT_FOUND || (error.code === INVALID_PARAMETER && repairHint(error.hint) === "ended")) return { ok: false, reason: "ended" };
    return { ok: false, reason: "failed" };
  }
  const row = data?.[0];
  if (!row || typeof row.told !== "number") return { ok: false, reason: "failed" };
  revalidatePath("/", "layout");
  return { ok: true, told: row.told };
}

export type HandOverResult =
  | { ok: true; leftExchange: boolean }
  | { ok: false; reason: "signed-out" | "ended" | "not_eligible" | "failed" };

// `memberId` is the chosen person's membership row: a target only. WHY the caller is never sent: hand_over_organiser takes the organiser from
// the session and refuses anyone else (P0002), so a forged id gives nothing.
export async function handOverOrganiser(exchangeId: unknown, memberId: unknown): Promise<HandOverResult> {
  if (typeof exchangeId !== "string" || !isUuid(exchangeId) || typeof memberId !== "string" || !isUuid(memberId)) {
    return { ok: false, reason: "failed" };
  }
  const supabase = await organiserSession();
  if (!supabase) return { ok: false, reason: "signed-out" };
  const { data, error } = await supabase.rpc("hand_over_organiser", { p_exchange: exchangeId, p_member: memberId });
  if (error) {
    if (error.code === SIGNED_OUT) return { ok: false, reason: "signed-out" };
    if (error.code === NOT_FOUND) return { ok: false, reason: "ended" };
    if (error.code === INVALID_PARAMETER) {
      if (error.hint === "not_eligible") return { ok: false, reason: "not_eligible" };
      if (repairHint(error.hint) === "ended") return { ok: false, reason: "ended" };
    }
    return { ok: false, reason: "failed" };
  }
  const row = data?.[0];
  if (!row || typeof row.left_exchange !== "boolean") return { ok: false, reason: "failed" };
  revalidatePath("/", "layout");
  return { ok: true, leftExchange: row.left_exchange };
}

export type CompleteResult = { ok: true } | { ok: false; reason: "signed-out" | "not_passed" | "ended" | "failed" };

export async function completeExchange(exchangeId: unknown): Promise<CompleteResult> {
  if (typeof exchangeId !== "string" || !isUuid(exchangeId)) return { ok: false, reason: "failed" };
  const supabase = await organiserSession();
  if (!supabase) return { ok: false, reason: "signed-out" };
  const { error } = await supabase.rpc("complete_exchange", { p_exchange: exchangeId });
  if (error) {
    if (error.code === SIGNED_OUT) return { ok: false, reason: "signed-out" };
    if (error.code === NOT_FOUND) return { ok: false, reason: "ended" };
    if (error.code === INVALID_PARAMETER) {
      if (error.hint === "not_passed") return { ok: false, reason: "not_passed" };
      // WHY not_drawn reads "ended": a never-drawn exchange has no Mark as complete (it has Set a new event date), so the page is out of date.
      if (error.hint === "not_drawn" || repairHint(error.hint) === "ended") return { ok: false, reason: "ended" };
    }
    return { ok: false, reason: "failed" };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
