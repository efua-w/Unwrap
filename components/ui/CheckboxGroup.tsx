import { Check } from "@phosphor-icons/react/dist/ssr";
import { useId } from "react";
import { Icon } from "./Icon";

export type CheckboxOption<T extends string> = {
  value: T;
  label: string;
  hint?: string;
};

type Props<T extends string> = {
  legend: string;
  options: readonly CheckboxOption<T>[];
  /** The values that are ticked. */
  checked: readonly T[];
  onChange: (value: T, checked: boolean) => void;
  disabled?: boolean;
};

// Board UwRadio kind "check": text LEFT (flex-1), 24×24 rounded visual checkbox RIGHT.
// WHY native checkbox overlays the visual (not sr-only): its focus-ring stays visible to keyboard users.
export function CheckboxGroup<T extends string>({ legend, options, checked, onChange, disabled = false }: Props<T>) {
  const id = useId();
  return (
    <fieldset className="flex min-w-0 flex-col" disabled={disabled}>
      {legend ? <legend className="mb-8 text-body-sm-semibold text-text-default">{legend}</legend> : null}
      {options.map((option, index) => {
        const isChecked = checked.includes(option.value);
        const hintId = option.hint ? `${id}-hint-${index}` : undefined;
        return (
          <label key={option.value} className="flex cursor-pointer items-center gap-12 py-12">
            <span className="flex min-w-0 flex-1 flex-col gap-2">
              <span className="text-body-base-semibold text-text-default">{option.label}</span>
              {option.hint ? (
                <span id={hintId} className="text-body-sm-regular text-text-muted">
                  {option.hint}
                </span>
              ) : null}
            </span>
            {/* WHY relative wrapper: native input sits on top of the visual box so its focus-ring shows
                over the box; aria-hidden on the visual; screen readers use the native input. */}
            <span className="relative size-24 flex-none">
              <input
                type="checkbox"
                value={option.value}
                checked={isChecked}
                onChange={(event) => onChange(option.value, event.target.checked)}
                aria-describedby={hintId}
                className="focus-ring absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
              />
              <span
                aria-hidden="true"
                className={[
                  "flex size-24 items-center justify-center rounded-md border-1-5",
                  isChecked
                    ? "border-surface-inverse bg-surface-inverse"
                    : "border-border-input bg-surface-default",
                ].join(" ")}
              >
                {isChecked ? <Icon icon={Check} size="sm" weight="bold" className="text-text-inverse" /> : null}
              </span>
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
