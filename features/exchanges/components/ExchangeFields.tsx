"use client";

// Shared field components for Start exchange and Edit exchange (GCO-001..003, GCO-010).
// Extracted from StartExchangeFlow.tsx so both flows use the same rendering without duplicating layout.
// The create flow passes `locked={false}` (or omits it); the edit form after the draw passes `locked={true}`
// for fields that cannot change (name, note, join-by, draw mode, draw time).

import { BudgetSlider } from "@/components/ui/BudgetSlider";
import { DateField } from "@/components/ui/DateField";
import { Field } from "@/components/ui/Field";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { TimeField12 } from "@/components/ui/TimeField12";
import { localTodayYmd } from "@/lib/dates/calendar";
import { zoneShortName } from "@/lib/dates/format";
import { type BudgetRange } from "@/lib/money/budget";
import { EXCHANGE_NAME_MAX, EXCHANGE_NOTE_MAX, type ExchangeErrors, type FieldKey } from "@/lib/validation/exchange";
import { DRAW_MODE_OPTIONS, EXCHANGE_COPY, errorLine } from "../copy";
import { runSummary } from "../summary";

// The slider's starting range (owner decision 2026-12-14): the default shown on the designs,
// ₦10,000 to ₦20,000, both when the organiser switches "Set a budget" on and as the form's
// initial value (board Org-Budget-default-m: "Set a budget" is the active tab by default).
export const DEFAULT_BUDGET: BudgetRange = { minKobo: 1_000_000, maxKobo: 2_000_000 };

export type ExchangeFieldsState = {
  name: string;
  note: string;
  /** null = no budget (owner decision 2026-12-14: no mention of budget anywhere for participants). */
  budget: BudgetRange | null;
  joinByDate: string;
  giftDay: string;
  drawMode: "at_join_by" | "organiser_chooses";
  drawTime: string;
};

export type ExchangeFieldsSetter = <K extends keyof ExchangeFieldsState>(
  key: K,
  value: ExchangeFieldsState[K],
  clears?: readonly FieldKey[],
) => void;

// Fields whose errors clear together when any one date moves (the same logic as StartExchangeFlow).
export const DATE_FIELDS: readonly FieldKey[] = ["joinBy", "giftDay", "drawTime"];

// Fields in the visual order, for focus-first-error.
export const FOCUS_ORDER: readonly FieldKey[] = ["name", "note", "budget", "joinBy", "giftDay", "drawTime"];

export const INPUT_NAME: Record<FieldKey, string> = {
  name: "name",
  note: "note",
  budget: "budget",
  joinBy: "joinByDate",
  giftDay: "giftDay",
  drawTime: "drawTime",
};

type BasicsProps = {
  form: ExchangeFieldsState;
  set: ExchangeFieldsSetter;
  errors: ExchangeErrors;
  disabled?: boolean;
  /** When true, show name and note as read-only text instead of inputs (after-draw locked state). */
  locked?: boolean;
};

// S26 Org-Basics-* basics fields: name and note. Used in steps 1 and the edit page.
export function BasicsFields({ form, set, errors, disabled, locked }: BasicsProps) {
  const copy = EXCHANGE_COPY.flow.basics;
  const err = (field: FieldKey) => (errors[field] ? errorLine(field, errors[field]) : undefined);

  if (locked) {
    // WHY disabled inputs not hidden (Q10, owner 2026-11-29): after the draw locked fields are shown
    // so the organiser can see what they can't change. Design (Org-Edit-afterdraw) shows disabled inputs.
    return (
      <div className="flex flex-col gap-20">
        <Field
          label={copy.nameLabel}
          name="name"
          helper={copy.nameHelper}
          maxLength={EXCHANGE_NAME_MAX}
          value={form.name}
          disabled
        />
        {form.note ? (
          <Field
            label={copy.noteLabel}
            name="note"
            multiline
            maxLength={EXCHANGE_NOTE_MAX}
            value={form.note}
            disabled
          />
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-20">
      <Field
        label={copy.nameLabel}
        name="name"
        autoComplete="off"
        placeholder={copy.namePlaceholder}
        helper={copy.nameHelper}
        maxLength={EXCHANGE_NAME_MAX}
        error={err("name")}
        value={form.name}
        onChange={(e) => set("name", e.target.value, ["name"])}
        disabled={disabled}
      />
      <Field
        label={copy.noteLabel}
        name="note"
        multiline
        placeholder={copy.notePlaceholder}
        maxLength={EXCHANGE_NOTE_MAX}
        error={err("note")}
        value={form.note}
        onChange={(e) => set("note", e.target.value, ["note"])}
        disabled={disabled}
      />
    </div>
  );
}

type DatesProps = {
  form: ExchangeFieldsState;
  set: ExchangeFieldsSetter;
  errors: ExchangeErrors;
  timeZone: string;
  /** Earliest date the user can pick. Omit when in locked-dates mode (after-draw: gift day has no minimum). */
  minDay?: string;
  showSummary?: boolean;
  disabled?: boolean;
  /** When true, show join-by, draw mode and draw time as read-only text (after-draw locked state). */
  lockedDates?: boolean;
  /** With `lockedDates`: the join-by stays editable while joining is reopened after the draw (GCO-010, owner Q9). Draw mode and time stay read-only. */
  joinByEditable?: boolean;
};

// S27 Org-Budget-* dates fields: budget, join-by, draw mode, draw time, gift day. Used in steps 2 and
// the edit page. After the draw, `lockedDates=true` renders join-by/draw-mode/draw-time read-only.
export function DatesFields({ form, set, errors, timeZone, minDay, showSummary, disabled, lockedDates, joinByEditable = false }: DatesProps) {
  const copy = EXCHANGE_COPY.flow.dates;
  const summary = showSummary ? runSummary(form) : null;
  const err = (field: FieldKey) => (errors[field] ? errorLine(field, errors[field]) : undefined);

  return (
    <div className="flex flex-col gap-32">
      <div className="flex flex-col gap-8">
        <SegmentedTabs
          kind="choice"
          legend={copy.budgetToggleLegend}
          name="budgetToggle"
          compact
          options={[
            { value: "on", label: copy.budgetToggleOn },
            { value: "off", label: copy.budgetToggleOff },
          ]}
          value={form.budget === null ? "off" : "on"}
          onChange={(value) => set("budget", value === "off" ? null : DEFAULT_BUDGET, ["budget"])}
          disabled={disabled}
        />
        {form.budget === null ? (
          <p className="text-body-sm-regular text-text-muted">{copy.noBudgetHelper}</p>
        ) : (
          <BudgetSlider
            label={copy.budgetLegend}
            name={INPUT_NAME.budget}
            value={form.budget}
            onChange={(value) => set("budget", value, ["budget"])}
            error={err("budget")}
            disabled={disabled}
          />
        )}
      </div>
      <div className="flex flex-col gap-20">
        <div className="grid grid-cols-1 gap-20 md:grid-cols-2 md:items-start md:gap-16">
          {lockedDates && !joinByEditable ? (
            // After the draw: join-by is shown disabled (Q10, design Org-Edit-afterdraw).
            <DateField
              label={copy.joinBy}
              name="joinByDate"
              value={form.joinByDate}
              onChange={() => {}}
              disabled
            />
          ) : (
            <DateField
              label={copy.joinBy}
              name="joinByDate"
              min={minDay ?? (joinByEditable ? localTodayYmd() : undefined)}
              error={err("joinBy")}
              value={form.joinByDate}
              onChange={(ymd) => set("joinByDate", ymd, DATE_FIELDS)}
              disabled={disabled}
            />
          )}
          <DateField
            label={copy.giftDay}
            name="giftDay"
            min={lockedDates ? undefined : minDay}
            error={err("giftDay")}
            value={form.giftDay}
            onChange={(ymd) => set("giftDay", ymd, DATE_FIELDS)}
            disabled={disabled}
          />
        </div>
        {lockedDates ? null : (
          <>
            <SegmentedTabs
              kind="choice"
              legend={copy.drawLegend}
              name="drawMode"
              options={DRAW_MODE_OPTIONS}
              value={form.drawMode}
              onChange={(value) => set("drawMode", value, DATE_FIELDS)}
              disabled={disabled}
            />
            {form.drawMode === "at_join_by" ? (
              <TimeField12
                label={copy.drawTime}
                name="drawTime"
                helper={copy.drawTimeHelper}
                error={err("drawTime")}
                value={form.drawTime}
                onChange={(hm) => set("drawTime", hm, DATE_FIELDS)}
                disabled={disabled}
              />
            ) : null}
          </>
        )}
      </div>
      {summary ? (
        <section aria-label={copy.summaryLabel} className="flex flex-col gap-8 rounded-xl bg-surface-subtle p-16">
          <p className="text-body-base-regular text-text-default">{summary}</p>
          <p className="text-body-sm-regular text-text-muted">{copy.zoneLine(zoneShortName(new Date(), timeZone))}</p>
        </section>
      ) : null}
    </div>
  );
}
