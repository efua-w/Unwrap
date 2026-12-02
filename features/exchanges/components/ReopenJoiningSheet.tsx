"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useNetworkStatus } from "@/components/layout/NetworkStatusProvider";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { DateField } from "@/components/ui/DateField";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { DRAW_COPY } from "@/features/draw/copy";
import { firstName } from "@/features/joining/copy";
import { localTodayYmd } from "@/lib/dates/calendar";
import { formatDay, formatYmdDay } from "@/lib/dates/format";
import { reopenJoining } from "../actions";
import { CANCEL_COPY } from "../finish-copy";
import { REOPEN_COPY } from "../repair-copy";

type Props = {
  open: boolean;
  onClose: () => void;
  exchangeId: string;
  /** "2026-12-12": the sheet's helper says the new date has to come before it. */
  giftDay: string;
  /** Display names of the people still in, the viewer excluded: "Only you and {name}". */
  otherNames: readonly string[];
  /** The organiser takes part: the intro says "you". */
  takingPart: boolean;
  /** The viewer's zone: the date the organiser picks, and the date in the toast, are in it. */
  timeZone: string;
  /** Closes this sheet and opens Cancel exchange (board Org-Reopen-default: "Cancel exchange instead…"). */
  onCancelInstead: () => void;
};

// GCO-007 Reopen joining (S38; boards Org-Reopen-default, -filled, -done). Only 2 people are left, so names cannot be drawn.
// "Cancel exchange instead…" hands over to the Cancel sheet (slice 15, GCO-013). WHY the database decides again: it checks
// that only 2 are left, that the date is ahead and before the gift day, and refuses otherwise, which maps to a line under the field.
export function ReopenJoiningSheet({ open, onClose, exchangeId, giftDay, otherNames, takingPart, timeZone, onCancelInstead }: Props) {
  const router = useRouter();
  const toast = useToast();
  const { online, reportNetworkError } = useNetworkStatus();
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const gift = formatYmdDay(giftDay) ?? "";
  const [first, second] = otherNames.map(firstName);
  const a = takingPart ? "you" : (first ?? "");
  const b = takingPart ? (first ?? "") : (second ?? "");
  const picked = date ? (formatYmdDay(date) ?? "") : "the date you pick";

  function close() {
    setError(null);
    setFailure(null);
    onClose();
  }

  async function submit() {
    if (busy || !online) return;
    if (!date) {
      setError(REOPEN_COPY.past);
      return;
    }
    setError(null);
    setFailure(null);
    setBusy(true);
    try {
      const result = await reopenJoining(exchangeId, date, timeZone);
      if (result.ok) {
        setBusy(false);
        const when = formatDay(new Date(result.until), timeZone);
        const told = result.told === 1 && first ? REOPEN_COPY.toast(when, first) : REOPEN_COPY.toastMany(when, result.told);
        toast.show({ message: told });
        close();
        router.refresh();
        return;
      }
      setBusy(false);
      if (result.reason === "signed-out") return router.replace(`/login?next=${encodeURIComponent(`/exchanges/${exchangeId}`)}`);
      if (result.reason === "past" || result.reason === "invalid") return setError(REOPEN_COPY.past);
      if (result.reason === "after_gift_day") return setError(REOPEN_COPY.afterGiftDay);
      if (result.reason === "nothing") {
        setFailure(REOPEN_COPY.ended);
        router.refresh();
        return;
      }
      setFailure(REOPEN_COPY.failed);
    } catch {
      setBusy(false);
      reportNetworkError();
    }
  }

  return (
    <Sheet
      open={open}
      onClose={close}
      variant="form"
      busy={busy}
      title={REOPEN_COPY.title}
      description={REOPEN_COPY.intro(a, b)}
      footer={
        <>
          {online ? null : <p className="text-body-sm-regular text-text-secondary">{REOPEN_COPY.offline}</p>}
          <Button fullWidth busy={busy} disabled={!online} onClick={submit}>
            {REOPEN_COPY.confirm}
          </Button>
          <Button variant="destructive-text" fullWidth disabled={busy} onClick={onCancelInstead}>
            {CANCEL_COPY.insteadAction}
          </Button>
          <Button variant="text" fullWidth disabled={busy} onClick={close}>
            {DRAW_COPY.notNow}
          </Button>
        </>
      }
    >
      <DateField
        label={REOPEN_COPY.dateLabel}
        name="reopenJoinBy"
        value={date}
        min={localTodayYmd()}
        helper={REOPEN_COPY.dateHelper(gift)}
        error={error ?? undefined}
        onChange={(ymd) => {
          setDate(ymd);
          setError(null);
        }}
        disabled={busy}
      />
      <section aria-labelledby="reopen-next" className="flex flex-col gap-12">
        <h3 id="reopen-next" className="text-body-base-semibold">
          {REOPEN_COPY.nextTitle}
        </h3>
        <ol className="flex flex-col gap-12">
          {[
            [REOPEN_COPY.step1, REOPEN_COPY.step1Sub],
            [REOPEN_COPY.step2, REOPEN_COPY.step2Sub],
            [REOPEN_COPY.step3, REOPEN_COPY.step3Sub(picked)],
          ].map(([title, sub], i) => (
            <li key={title} className="flex gap-12">
              <span aria-hidden="true" className="flex size-24 shrink-0 items-center justify-center rounded-full bg-surface-subtle text-body-sm-semibold">
                {i + 1}
              </span>
              <span className="flex min-w-0 flex-col gap-2">
                <span className="text-body-base-semibold">{title}</span>
                <span className="break-words text-body-sm-regular text-text-secondary">{sub}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>
      {failure ? <Alert variant="error">{failure}</Alert> : null}
    </Sheet>
  );
}
