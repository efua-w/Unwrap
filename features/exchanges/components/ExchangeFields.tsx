"use client";

// Shared field components for Start exchange and Edit exchange (GCO-001..003, GCO-010).
// Extracted from StartExchangeFlow.tsx so both flows use the same rendering without duplicating layout.
// The create flow passes `locked={false}` (or omits it); the edit form after the draw passes `locked={true}`
// for fields that cannot change (name, note, join-by, draw mode, draw time).

import { DateField } from "@/components/ui/DateField";
import { Field } from "@/components/ui/Field";
import { RadioGroup, type RadioOption } from "@/components/ui/RadioGroup";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { TimeField12 } from "@/components/ui/TimeField12";
import { zoneShortName } from "@/lib/dates/format";
import { BUDGET_PRESETS, budgetLabel, type BudgetPreset } from "@/lib/money/budget";
import { EXCHANGE_NAME_MAX, EXCHANGE_NOTE_MAX, type ExchangeErrors, type FieldKey } from "@/lib/validation/exchange";
import { DRAW_MODE_OPTIONS, EXCHANGE_COPY, errorLine } from "../copy";
import { runSummary } from "../summary";

export type ExchangeFieldsState = {
  name: string;
  note: string;
  budget: BudgetPreset | "";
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

export const BUDGET_OPTIONS: readonly RadioOption<BudgetPreset>[] = BUDGET_PRESETS.map((value) => ({
  value,
  label: budgetLabel(value),
}));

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
    // WHY read-only text (Q10, owner decision 2026-11-29): after the draw, locked fields are shown
    // read-only, not hidden, so the organiser sees what they can't change.
    return (
      <div className="flex flex-col gap-20">
        <dl className="flex flex-col gap-16">
          <div>
            <dt className="text-body-sm-regular text-text-muted">{copy.nameLabel}</dt>
            <dd className="text-body-base-medium text-text-default">{form.name}</dd>
          </div>
          {form.note ? (
            <div>
              <dt className="text-body-sm-regular text-text-muted">{copy.noteLabel}</dt>
              <dd className="text-body-base-regular text-text-default">{form.note}</dd>
            </div>
          ) : null}
        </dl>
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
};

// S27 Org-Budget-* dates fields: budget, join-by, draw mode, draw time, gift day. Used in steps 2 and
// the edit page. After the draw, `lockedDates=true` renders join-by/draw-mode/draw-time read-only.
export function DatesFields({ form, set, errors, timeZone, minDay, showSummary, disabled, lockedDates }: DatesProps) {
  const copy = EXCHANGE_COPY.flow.dates;
  const summary = showSummary ? runSummary(form) : null;
  const err = (field: FieldKey) => (errors[field] ? errorLine(field, errors[field]) : undefined);

  return (
    <div className="flex flex-col gap-32">
      <RadioGroup
        legend={copy.budgetLegend}
        name="budget"
        options={BUDGET_OPTIONS}
        value={form.budget}
        onChange={(value) => set("budget", value, ["budget"])}
        error={err("budget")}
        disabled={disabled}
      />
      <div className="flex flex-col gap-20">
        <div className="grid grid-cols-1 gap-20 md:grid-cols-2 md:items-start md:gap-16">
          {lockedDates ? (
            // After the draw: join-by is shown read-only (Q10, locked fields visible but not editable).
            // The gift day IS editable, so it stays a DateField.
            <div className="flex flex-col gap-8">
              <span className="text-body-sm-regular text-text-muted">{copy.joinBy}</span>
              <span className="text-body-base-medium text-text-default">{form.joinByDate}</span>
            </div>
          ) : (
            <DateField
              label={copy.joinBy}
              name="joinByDate"
              min={minDay}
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
        {lockedDates ? (
          // After the draw: draw mode and draw time shown read-only.
          <div className="flex flex-col gap-8">
            <span className="text-body-sm-regular text-text-muted">{copy.drawLegend}</span>
            <span className="text-body-base-medium text-text-default">
              {form.drawMode === "at_join_by" ? copy.drawAuto : copy.drawManual}
              {form.drawMode === "at_join_by" ? ` · ${copy.drawTime} ${form.drawTime}` : ""}
            </span>
          </div>
        ) : (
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
