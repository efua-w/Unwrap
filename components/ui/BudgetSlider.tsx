"use client";

import { WarningCircle } from "@phosphor-icons/react/dist/ssr";
import { useId } from "react";
import { formatNaira } from "@/lib/money/naira";
import { BUDGET_SLIDER_MAX_KOBO, BUDGET_SLIDER_MIN_KOBO, type BudgetRange } from "@/lib/money/budget";
import { cx } from "./cx";
import { Icon } from "./Icon";

type Props = {
  label: string;
  value: BudgetRange;
  onChange: (value: BudgetRange) => void;
  disabled?: boolean;
  helper?: string;
  error?: string;
  /** R1-4: lets a form's focus-on-error find this control by name, the same convention Field and
   * DateField already use (see ExchangeFields.tsx's INPUT_NAME/FOCUS_ORDER). */
  name?: string;
};

// WHY ₦1,000 steps (owner decision 2026-12-14): free-dragging per the owner's "like an e-commerce
// platform" direction, without landing on fractions of a kobo.
const STEP_KOBO = 100_000;

// Board UwSlider: two overlaid native <input type="range"> handles. Each positions its own thumb
// and keeps full keyboard support (arrow keys, Home/End) for free; only the thumb is styled, with
// the input's own track hidden, so a separate div (below) can draw the single visible track/fill.
const THUMB = cx(
  "pointer-events-none absolute inset-x-0 top-1/2 h-20 w-full -translate-y-1/2 appearance-none bg-transparent",
  "[&::-webkit-slider-runnable-track]:bg-transparent [&::-moz-range-track]:bg-transparent",
  "[&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:appearance-none",
  "[&::-webkit-slider-thumb]:size-20 [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:rounded-full",
  "[&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-border-emphasis [&::-webkit-slider-thumb]:bg-surface-default",
  "[&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:size-20 [&::-moz-range-thumb]:cursor-pointer",
  "[&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-border-emphasis",
  "[&::-moz-range-thumb]:bg-surface-default",
  "disabled:[&::-webkit-slider-thumb]:cursor-not-allowed disabled:[&::-webkit-slider-thumb]:border-border-strong",
  "disabled:[&::-moz-range-thumb]:cursor-not-allowed disabled:[&::-moz-range-thumb]:border-border-strong",
  "focus-visible:[&::-webkit-slider-thumb]:outline focus-visible:[&::-webkit-slider-thumb]:outline-2",
  "focus-visible:[&::-webkit-slider-thumb]:outline-border-focus focus-visible:[&::-moz-range-thumb]:outline",
  "focus-visible:[&::-moz-range-thumb]:outline-2 focus-visible:[&::-moz-range-thumb]:outline-border-focus",
);

// S27 Org-Budget-* budget range: a free-dragging min/max slider (owner decision 2026-12-14,
// replacing the four fixed presets). Dragging the max handle to the top of the track stores
// `maxKobo: null` — open-ended, "₦X and above" — matching the board's "₦50,000+" top label.
export function BudgetSlider({ label, value, onChange, disabled, helper, error, name }: Props) {
  const id = useId();
  const labelId = `${id}-label`;
  const errorId = `${id}-error`;
  const hasError = Boolean(error);
  const min = BUDGET_SLIDER_MIN_KOBO;
  const max = BUDGET_SLIDER_MAX_KOBO;
  const low = value.minKobo;
  const high = value.maxKobo ?? max;
  const span = Math.max(1, max - min);
  const pct = (n: number) => Math.min(100, Math.max(0, ((n - min) / span) * 100));
  const leftPct = pct(low);
  const rightPct = pct(high);
  // WHY swap z-index by position: once the handles are close together, whichever one is "behind"
  // becomes undraggable unless it is brought to the front of the pair.
  const lowOnTop = leftPct > 50;
  // R1-4: a screen reader must hear the same formatted naira value the visible label above the
  // slider already shows, never the raw kobo integer the native <input type="range"> stores.
  const lowValueText = formatNaira(low);
  const highValueText = value.maxKobo === null ? `${formatNaira(low)} and above` : formatNaira(high);

  function onLowChange(next: number) {
    onChange({ minKobo: Math.min(next, high), maxKobo: value.maxKobo });
  }
  function onHighChange(next: number) {
    const clamped = Math.max(next, low);
    onChange({ minKobo: value.minKobo, maxKobo: clamped >= max ? null : clamped });
  }

  return (
    // R1-4: role="group" + aria-labelledby (not fieldset/legend) keeps the label-to-value 2px gap the
    // board specifies; a <legend> must be the fieldset's first child, which would force it to share
    // the outer 12px gap with every other row instead.
    <div className="flex flex-col gap-12" role="group" aria-labelledby={labelId}>
      <div className="flex flex-col gap-2">
        <span id={labelId} className={cx("text-body-sm-semibold", disabled ? "text-text-muted" : "text-text-default")}>
          {label}
        </span>
        <span className={cx("text-body-lg-semibold", disabled ? "text-text-disabled" : "text-text-default")}>
          {value.maxKobo === null ? `${formatNaira(low)} and above` : `${formatNaira(low)} to ${formatNaira(high)}`}
        </span>
      </div>
      <div className="relative flex h-20 items-center">
        <div className="absolute inset-x-0 h-4 rounded-full bg-border-subtle" />
        <div
          className={cx("absolute h-4 rounded-full", disabled ? "bg-surface-disabled" : "bg-surface-inverse")}
          style={{ left: `${leftPct}%`, width: `${Math.max(0, rightPct - leftPct)}%` }} // tokens-allow: continuous slider fill position, computed from the live range, not a static token
        />
        <input
          type="range"
          name={name}
          aria-label={`${label} minimum`}
          aria-valuetext={lowValueText}
          aria-describedby={hasError ? errorId : undefined}
          aria-invalid={hasError || undefined}
          min={min}
          max={max}
          step={STEP_KOBO}
          value={low}
          disabled={disabled}
          onChange={(e) => onLowChange(Number(e.target.value))}
          className={cx(THUMB, lowOnTop ? "z-20" : "z-10")}
        />
        <input
          type="range"
          aria-label={value.maxKobo === null ? `${label} maximum, and above` : `${label} maximum`}
          aria-valuetext={highValueText}
          aria-describedby={hasError ? errorId : undefined}
          aria-invalid={hasError || undefined}
          min={min}
          max={max}
          step={STEP_KOBO}
          value={high}
          disabled={disabled}
          onChange={(e) => onHighChange(Number(e.target.value))}
          className={cx(THUMB, lowOnTop ? "z-10" : "z-20")}
        />
      </div>
      <div className="flex justify-between text-body-sm-regular text-text-muted">
        <span>{formatNaira(min)}</span>
        <span>{formatNaira(max)}+</span>
      </div>
      {helper ? <p className="text-body-sm-regular text-text-muted">{helper}</p> : null}
      {error ? (
        <p id={errorId} role="alert" className="flex items-start gap-8 text-body-sm-regular text-text-error">
          <Icon icon={WarningCircle} size="sm" weight="fill" className="mt-2" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}
