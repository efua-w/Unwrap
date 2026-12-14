"use client";

import { X } from "@phosphor-icons/react/dist/ssr";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { useNetworkStatus } from "@/components/layout/NetworkStatusProvider";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { RadioGroup } from "@/components/ui/RadioGroup";
import { Sheet } from "@/components/ui/Sheet";
import { localTodayYmd } from "@/lib/dates/calendar";
import { formatHm, formatYmdDay, wallClockIn } from "@/lib/dates/format";
import { budgetLabel } from "@/lib/money/budget";
import {
  validateBasics,
  validateBudgetAndDates,
  type ExchangeErrors,
  type FieldKey,
} from "@/lib/validation/exchange";
import { createExchange } from "../actions";
import { EXCHANGE_COPY, TAKING_PART_OPTIONS, WHO_CAN_JOIN_OPTIONS } from "../copy";
import {
  BasicsFields,
  DEFAULT_BUDGET,
  DatesFields,
  FOCUS_ORDER,
  INPUT_NAME,
  type ExchangeFieldsSetter,
  type ExchangeFieldsState,
} from "./ExchangeFields";

type Step = 1 | 2 | 3;

// WHY using ExchangeFieldsState (extracted): the create and edit flows share field definitions.
type FormState = ExchangeFieldsState & {
  takingPart: "yes" | "no";
  joinRule: "anyone" | "approve";
};

// GCO-001..003 defaults (owner decision 2026-11-09, item 6): taking part, anyone with the link, a
// 6:00 pm draw, names drawn when joining closes.
const INITIAL: FormState = {
  name: "",
  note: "",
  budget: DEFAULT_BUDGET,
  joinByDate: "",
  giftDay: "",
  drawMode: "at_join_by",
  drawTime: "18:00",
  takingPart: "yes",
  joinRule: "anyone",
};

// S26 Org-Basics-*, S27 Org-Budget-*, S28 Org-Review-* (GCO-001, GCO-002, GCO-003). Three steps in
// one form; nothing is written until Start exchange (the Review says so). Dates and times are
// wall-clock values in the organiser's browser zone; the database turns them into instants.
export function StartExchangeFlow() {
  const router = useRouter();
  const { online, reportNetworkError } = useNetworkStatus();
  const [step, setStep] = useState<Step>(1);
  const [form, setForm] = useState<FormState>(INITIAL);
  const [errors, setErrors] = useState<ExchangeErrors>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const formRef = useRef<HTMLFormElement | null>(null);
  const firstRender = useRef(true);
  // WHY from the browser (owner decision, planner round 2): the organiser's own zone fixes what
  // "6:00 pm" and "the end of the join-by day" mean. Only read once the person is interacting.
  const timeZone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone, []);

  // WHY: a new step is a new page for a screen reader and starts at the top on a phone.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
    document.getElementById("main")?.focus();
  }, [step]);

  function set<K extends keyof FormState>(key: K, value: FormState[K], clears: readonly FieldKey[] = []) {
    setForm((current) => ({ ...current, [key]: value }));
    if (clears.length > 0) {
      setErrors((current) => {
        const next = { ...current };
        for (const field of clears) delete next[field];
        return next;
      });
    }
  }

  function focusFirstError(next: ExchangeErrors) {
    const field = FOCUS_ORDER.find((key) => next[key]);
    if (!field) return;
    formRef.current?.querySelector<HTMLElement>(`[name="${INPUT_NAME[field]}"]`)?.focus();
  }

  function touched(): boolean {
    const textTouched = [form.name, form.note, form.joinByDate, form.giftDay].some((v) => v.trim() !== "");
    const budgetTouched =
      form.budget === null || form.budget.minKobo !== DEFAULT_BUDGET.minKobo || form.budget.maxKobo !== DEFAULT_BUDGET.maxKobo;
    return textTouched || budgetTouched;
  }

  function close() {
    if (busy) return;
    if (touched()) setConfirmDiscard(true);
    else router.push("/exchanges");
  }

  async function submit() {
    if (busy || !online) return;
    setFailed(false);
    setBusy(true);
    let leaving = false;
    try {
      const result = await createExchange({
        name: form.name,
        note: form.note,
        // WHY flat fields, not a nested `budget`: parseExchangeInput's parseBudget reads
        // budgetMinKobo/budgetMaxKobo (the same shape the database's own flat columns use), not a
        // BudgetRange object. A bug here silently sent `budget: form.budget`, which parseBudget could
        // not read, so every exchange saved with no budget regardless of what the slider showed.
        budgetMinKobo: form.budget?.minKobo ?? null,
        budgetMaxKobo: form.budget?.maxKobo ?? null,
        joinByDate: form.joinByDate,
        drawMode: form.drawMode,
        drawTime: form.drawTime,
        giftDay: form.giftDay,
        timeZone,
        takingPart: form.takingPart === "yes",
        approvalRequired: form.joinRule === "approve",
      });
      if (result.ok) {
        // WHY replace: Back from the new exchange must not return to a filled-in form.
        leaving = true;
        router.replace(`/exchanges/${result.id}`);
        return;
      }
      if (result.reason === "signed-out") {
        leaving = true;
        return router.replace(`/login?next=${encodeURIComponent("/exchanges/new")}`);
      }
      if (result.reason === "invalid") {
        // WHY: only a race gets here (a moment that passed while the person was reviewing); put the
        // line on its field and go back to the step that has it. The inputs are kept.
        setErrors(result.errors);
        setStep(result.errors.name || result.errors.note ? 1 : 2);
        return;
      }
      setFailed(true);
    } catch {
      // A Server Action that cannot reach the server throws (GC-029: no offline writes).
      reportNetworkError();
      setFailed(true);
    } finally {
      // WHY not while leaving: the button must stay busy until the new page arrives, so a second tap cannot create a second exchange.
      if (!leaving) setBusy(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    formRef.current = event.currentTarget;
    if (busy) return;
    if (step === 1) {
      const found = validateBasics(form.name, form.note);
      setErrors(found);
      if (Object.keys(found).length > 0) return focusFirstError(found);
      setStep(2);
      return;
    }
    if (step === 2) {
      const found = validateBudgetAndDates(
        {
          budget: form.budget,
          joinByDate: form.joinByDate,
          drawMode: form.drawMode,
          drawTime: form.drawTime,
          giftDay: form.giftDay,
        },
        wallClockIn(new Date(), timeZone),
      );
      setErrors(found);
      if (Object.keys(found).length > 0) return focusFirstError(found);
      setStep(3);
      return;
    }
    void submit();
  }

  const goTo = (next: Step) => {
    setErrors({});
    setFailed(false);
    setStep(next);
  };

  const copy = EXCHANGE_COPY.flow;

  return (
    <>
      <AuthFrame
        title={step === 1 ? copy.basics.title : step === 2 ? copy.dates.title : copy.rules.title}
        intro={step === 1 ? copy.basics.intro : step === 2 ? copy.dates.intro : undefined}
        eyebrow={copy.eyebrow(step)}
        headerAction={<Button variant="icon" icon={X} label={copy.close} onClick={close} />}
        onSubmit={handleSubmit}
        footer={
          <>
            <Button type="submit" fullWidth busy={step === 3 && busy} disabled={step === 3 && !online}>
              {step === 3 ? copy.start : copy.next}
            </Button>
            {step > 1 ? (
              <Button variant="text" fullWidth disabled={busy} onClick={() => goTo((step - 1) as Step)}>
                {copy.back}
              </Button>
            ) : null}
          </>
        }
      >
        {step === 1 ? (
          <BasicsFields form={form} set={set as ExchangeFieldsSetter} errors={errors} />
        ) : step === 2 ? (
          <DatesStep form={form} set={set} errors={errors} timeZone={timeZone} showSummary={Object.keys(errors).length === 0} />
        ) : (
          <div className="flex flex-col gap-32">
            <RadioGroup
              legend={copy.rules.partLegend}
              name="takingPart"
              options={TAKING_PART_OPTIONS}
              value={form.takingPart}
              onChange={(value) => set("takingPart", value)}
              disabled={busy || !online}
            />
            <RadioGroup
              legend={copy.rules.joinLegend}
              name="joinRule"
              options={WHO_CAN_JOIN_OPTIONS}
              value={form.joinRule}
              onChange={(value) => set("joinRule", value)}
              disabled={busy || !online}
            />
            <Review form={form} onEditDetails={() => goTo(1)} onEditDates={() => goTo(2)} disabled={busy} />
            <p className="text-body-sm-regular text-text-muted">{copy.rules.nothingSent}</p>
            {failed ? <Alert variant="error">{copy.failed}</Alert> : null}
          </div>
        )}
      </AuthFrame>
      <Sheet
        open={confirmDiscard}
        onClose={() => setConfirmDiscard(false)}
        variant="destructive"
        title={copy.discard.title}
        description={copy.discard.body}
        footer={
          <>
            <Button variant="destructive" fullWidth onClick={() => router.push("/exchanges")}>
              {copy.discard.cta}
            </Button>
            <Button variant="text" fullWidth onClick={() => setConfirmDiscard(false)}>
              {copy.discard.cancel}
            </Button>
          </>
        }
      />
    </>
  );
}

type StepProps = {
  form: FormState;
  set: <K extends keyof FormState>(key: K, value: FormState[K], clears?: readonly FieldKey[]) => void;
  errors: ExchangeErrors;
};

function DatesStep({
  form,
  set,
  errors,
  timeZone,
  showSummary,
}: StepProps & { timeZone: string; showSummary: boolean }) {
  // WHY: past days cannot be picked (owner decision 2026-11-12); today stays pickable. The validation still guards the server.
  const [minDay] = useState(() => localTodayYmd());
  // WHY a wrapper: FormState extends ExchangeFieldsState but includes extra keys (takingPart, joinRule).
  // The DatesFields setter only touches ExchangeFieldsState keys, so casting is safe.
  const datesSet: ExchangeFieldsSetter = (key, value, clears) => {
    set(key as keyof FormState, value as FormState[keyof FormState], clears);
  };
  return (
    <DatesFields
      form={form}
      set={datesSet}
      errors={errors}
      timeZone={timeZone}
      minDay={minDay}
      showSummary={showSummary}
    />
  );
}

function Review({
  form,
  onEditDetails,
  onEditDates,
  disabled,
}: {
  form: FormState;
  onEditDetails: () => void;
  onEditDates: () => void;
  disabled: boolean;
}) {
  const copy = EXCHANGE_COPY.flow.rules;
  const joinDay = formatYmdDay(form.joinByDate) ?? "";
  const auto = form.drawMode === "at_join_by";
  const autoMoment = `${joinDay}, ${formatHm(form.drawTime) ?? ""}`;
  const rows: Array<[string, string]> = [
    [copy.name, form.name.trim()],
    ...(form.note.trim() === "" ? [] : ([[copy.note, form.note.trim()]] as Array<[string, string]>)),
    [copy.budget, budgetLabel(form.budget) ?? EXCHANGE_COPY.flow.dates.budgetToggleOff],
    [copy.joinBy, auto ? autoMoment : copy.endOfDay(joinDay)],
    [copy.namesDrawn, auto ? autoMoment : copy.whenReady],
    [copy.gifts, formatYmdDay(form.giftDay) ?? ""],
  ];
  return (
    <section aria-labelledby="review-heading" className="flex flex-col gap-16 rounded-2xl bg-surface-subtle p-20">
      <h2 id="review-heading" className="text-heading-4">
        {copy.checkTitle}
      </h2>
      <dl className="flex flex-col gap-12">
        {rows.map(([label, value]) => (
          <div key={label} className="flex flex-col gap-2">
            <dt className="text-body-sm-regular text-text-muted">{label}</dt>
            <dd className="break-words text-body-base-medium text-text-default">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-x-24">
        <Button variant="link" disabled={disabled} onClick={onEditDetails}>
          {copy.editDetails}
        </Button>
        <Button variant="link" disabled={disabled} onClick={onEditDates}>
          {copy.editDates}
        </Button>
      </div>
    </section>
  );
}
