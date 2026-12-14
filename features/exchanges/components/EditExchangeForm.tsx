"use client";

// GCO-010 Edit exchange — the client form (boards S34 Org-Edit-default and Org-Edit-afterdraw).
// Server renders the page (the data is already there); the client part handles state, validation,
// submission and the success toast. Offline, error, busy and no-change states are all covered.

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { useNetworkStatus } from "@/components/layout/NetworkStatusProvider";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { CheckboxGroup } from "@/components/ui/CheckboxGroup";
import { useToast } from "@/components/ui/Toast";
import { localTodayYmd } from "@/lib/dates/calendar";
import { wallClockIn } from "@/lib/dates/format";
import { isValidBudgetRange } from "@/lib/money/budget";
import {
  validateBasics,
  validateBudgetAndDates,
  type ExchangeErrors,
  type FieldKey,
} from "@/lib/validation/exchange";
import { updateExchange } from "../actions";
import { EXCHANGE_COPY } from "../copy";
import type { ExchangeForEdit } from "../types";
import {
  BasicsFields,
  DatesFields,
  FOCUS_ORDER,
  INPUT_NAME,
  type ExchangeFieldsSetter,
  type ExchangeFieldsState,
} from "./ExchangeFields";

type Props = {
  exchangeId: string;
  initial: ExchangeForEdit;
  /** The viewer's zone (from their cookie), used to show join-by time and to validate dates. */
  timeZone: string;
};

// WHY computed here: locked fields are those for which editing is refused after the draw. The state
// at load time determines this, and locking does not change while the form is open.
function isLocked(state: ExchangeForEdit["state"]): boolean {
  return state === "drawn" || state === "event_passed";
}

// Convert ExchangeForEdit (server types) to the form state.
function toFormState(exchange: ExchangeForEdit, timeZone: string): ExchangeFieldsState {
  // WHY the date portion only: joinByAt is a timestamptz, the form field is just the date.
  const joinByDate = exchange.joinByAt
    ? new Date(exchange.joinByAt).toLocaleDateString("en-CA", { timeZone })
    : "";
  // WHY use the stored draw time (HH:MM) only when draw_mode is at_join_by.
  const drawTimeDate = exchange.drawAt ? new Date(exchange.drawAt) : null;
  const drawTimeHm = drawTimeDate
    ? `${String(drawTimeDate.getHours()).padStart(2, "0")}:${String(drawTimeDate.getMinutes()).padStart(2, "0")}`
    : "18:00";
  // WHY fall back to 18:00: the draw time isn't stored separately; derive it from draw_at.
  const drawTime =
    exchange.drawMode === "at_join_by" && drawTimeDate
      ? new Date(exchange.drawAt!).toLocaleTimeString("en-CA", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
          timeZone,
        })
      : "18:00";
  return {
    name: exchange.name,
    note: exchange.note ?? "",
    budget: exchange.budget,
    joinByDate,
    giftDay: exchange.giftDay,
    drawMode: exchange.drawMode,
    drawTime: /^\d{2}:\d{2}$/.test(drawTime) ? drawTime : drawTimeHm,
  };
}

function sameBudget(a: ExchangeFieldsState["budget"], b: ExchangeFieldsState["budget"]): boolean {
  if (a === null || b === null) return a === b;
  return a.minKobo === b.minKobo && a.maxKobo === b.maxKobo;
}

// Deep equality check for two form states (to detect no-change saves).
function isSameState(a: ExchangeFieldsState, b: ExchangeFieldsState): boolean {
  return (
    a.name === b.name &&
    a.note === b.note &&
    sameBudget(a.budget, b.budget) &&
    a.joinByDate === b.joinByDate &&
    a.giftDay === b.giftDay &&
    a.drawMode === b.drawMode &&
    a.drawTime === b.drawTime
  );
}

// S34 Org-Edit-default and Org-Edit-afterdraw (GCO-010, slice 13). Single page with the basics and
// dates/budget fields. After the draw, locked fields are shown read-only (Q10, owner 2026-11-29).
export function EditExchangeForm({ exchangeId, initial, timeZone }: Props) {
  const router = useRouter();
  const toast = useToast();
  const { online, reportNetworkError } = useNetworkStatus();
  const copy = EXCHANGE_COPY.edit;
  const locked = isLocked(initial.state);

  const initialForm = useMemo(() => toFormState(initial, timeZone), [initial, timeZone]);
  const [form, setForm] = useState<ExchangeFieldsState>(initialForm);
  const [errors, setErrors] = useState<ExchangeErrors>({});
  const [notify, setNotify] = useState(true); // WHY ticked by default (Q6, owner 2026-11-29)
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const formRef = useRef<HTMLFormElement | null>(null);
  // WHY today is computed once: it shouldn't change while the form is open.
  const [minDay] = useState(() => localTodayYmd());

  // WHY disabled when nothing changed: saves a round-trip and no toast is needed.
  const unchanged = isSameState(form, initialForm);

  function set<K extends keyof ExchangeFieldsState>(
    key: K,
    value: ExchangeFieldsState[K],
    clears: readonly FieldKey[] = [],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
    if (clears.length > 0) {
      setErrors((current) => {
        const next = { ...current };
        for (const field of clears) delete next[field];
        return next;
      });
    }
  }

  const datesSet: ExchangeFieldsSetter = set;

  function focusFirstError(next: ExchangeErrors) {
    const field = FOCUS_ORDER.find((key) => next[key]);
    if (!field) return;
    formRef.current?.querySelector<HTMLElement>(`[name="${INPUT_NAME[field]}"]`)?.focus();
  }

  async function submit() {
    if (busy || !online || unchanged) return;
    setFailed(false);
    setBusy(true);
    let leaving = false;
    try {
      const result = await updateExchange(exchangeId, {
        name: form.name,
        note: form.note,
        budget: form.budget,
        joinByDate: form.joinByDate,
        drawMode: form.drawMode,
        drawTime: form.drawTime,
        giftDay: form.giftDay,
        timeZone,
        notify,
      });
      if (result.ok) {
        leaving = true;
        toast.show({ message: copy.successToast });
        router.push(`/exchanges/${exchangeId}`);
        return;
      }
      if (result.reason === "signed-out") {
        leaving = true;
        return router.replace(`/login?next=${encodeURIComponent(`/exchanges/${exchangeId}/edit`)}`);
      }
      if (result.reason === "not-found") {
        leaving = true;
        return router.replace(`/exchanges/${exchangeId}`);
      }
      if (result.reason === "invalid") {
        setErrors(result.errors);
        return;
      }
      setFailed(true);
    } catch {
      reportNetworkError();
      setFailed(true);
    } finally {
      if (!leaving) setBusy(false);
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    formRef.current = e.currentTarget;
    if (busy || unchanged) return;

    // Client-side validation — the server validates again; this gives inline feedback first.
    const basicsErrors = locked ? {} : validateBasics(form.name, form.note);
    const datesErrors =
      locked
        ? // After draw: only validate the unlocked fields (budget and gift day).
          isValidBudgetRange(form.budget)
          ? form.giftDay
            ? // WHY (GCO-010, owner Q9): while joining is reopened the join-by is editable; the database checks it is ahead and before the gift day.
              initial.joinByReopened && !form.joinByDate
              ? { joinBy: "missing" as const }
              : {}
            : { giftDay: "missing" as const }
          : { budget: "missing" as const }
        : validateBudgetAndDates(
            {
              budget: form.budget,
              joinByDate: form.joinByDate,
              drawMode: form.drawMode,
              drawTime: form.drawTime,
              giftDay: form.giftDay,
            },
            wallClockIn(new Date(), timeZone),
          );
    const all: ExchangeErrors = { ...basicsErrors, ...datesErrors };
    setErrors(all);
    if (Object.keys(all).length > 0) return focusFirstError(all);

    void submit();
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-32 pb-32">
      {locked ? (
        <p className="text-body-base-regular text-text-muted">{copy.lockedNotice}</p>
      ) : null}

      {/* Basics section */}
      <BasicsFields form={form} set={set} errors={errors} disabled={busy || !online} locked={locked} />

      {/* Budget and dates section */}
      <DatesFields
        form={form}
        set={datesSet}
        errors={errors}
        timeZone={timeZone}
        minDay={locked ? undefined : minDay}
        disabled={busy || !online}
        lockedDates={locked}
        joinByEditable={locked && initial.joinByReopened}
      />

      {/* Notify toggle */}
      <CheckboxGroup
        legend=""
        options={[{ value: "notify", label: copy.notify, hint: copy.notifyHint }]}
        checked={notify ? ["notify"] : []}
        onChange={(_, checked) => setNotify(checked)}
        disabled={busy || !online}
      />

      {/* Errors */}
      {failed ? <Alert variant="error">{copy.saveError}</Alert> : null}
      {!online ? <Alert variant="error">{copy.offlineError}</Alert> : null}

      {/* Actions — mobile: Save full-width; desktop: Save auto-width + Cancel beside it */}
      <div className="flex flex-col gap-8 md:flex-row md:items-center">
        <Button
          type="submit"
          fullWidth
          busy={busy}
          disabled={!online || unchanged}
          className="md:w-auto md:flex-none"
        >
          {copy.save}
        </Button>
        <Button
          variant="text"
          disabled={busy}
          href={`/exchanges/${exchangeId}`}
          className="max-md:hidden"
        >
          {copy.cancel}
        </Button>
      </div>
    </form>
  );
}
