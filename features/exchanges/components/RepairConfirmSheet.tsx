"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useNetworkStatus } from "@/components/layout/NetworkStatusProvider";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { DRAW_COPY } from "@/features/draw/copy";
import { fixPairs, giveThemSomeone, redrawNames, type RepairResult } from "../actions";
import { leaversText, peopleNeedText } from "../repair";
import { REPAIR_COPY } from "../repair-copy";

export type RepairSheetKind = "rematch" | "redraw" | "assign";

type Props = {
  open: boolean;
  onClose: () => void;
  kind: RepairSheetKind;
  exchangeId: string;
  exchangeName: string;
  /** Display names of the people who left. Names only: the organiser never learns who is affected. */
  leaverNames: readonly string[];
  peopleNeeding: number;
};

// GC-017, GCO-011 the repair confirm sheets (S37; boards Org-Repair-default, -redraw, -several, -assign, -done). One component for
// the three repairs, because they share the busy, refusal and refresh behaviour and must not drift. WHY nothing here can name a
// pair: the props are leavers' names and a count, and the three actions return counts only. WHY the database decides again: the
// kind was true when the page loaded; each function re-derives it under the exchange lock and refuses with "nothing" when
// someone already fixed it (a second tap, or a leave during the repair), which refreshes the page.
export function RepairConfirmSheet({ open, onClose, kind, exchangeId, exchangeName, leaverNames, peopleNeeding }: Props) {
  const router = useRouter();
  const toast = useToast();
  const { online, reportNetworkError } = useNetworkStatus();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  // Owner Q12: nobody eligible. The refusal shows, and a one-off override becomes the way forward.
  const [noneEligible, setNoneEligible] = useState(false);

  const who = leaversText(leaverNames);
  const many = leaverNames.length > 1 || peopleNeeding > 1;

  function close() {
    setFailure(null);
    setNoneEligible(false);
    onClose();
  }

  async function run(ignoreExclusions: boolean) {
    if (busy || !online) return;
    setFailure(null);
    setBusy(true);
    try {
      const result: RepairResult =
        kind === "rematch"
          ? await fixPairs(exchangeId)
          : kind === "redraw"
            ? await redrawNames(exchangeId)
            : await giveThemSomeone(exchangeId, ignoreExclusions);
      if (result.ok) {
        if (kind === "redraw") {
          // Stay busy: the page changes. Board Org-Drawn-redraw is the answer to a full re-draw.
          router.push(`/exchanges/${exchangeId}/drawn?again=1`);
          return;
        }
        setBusy(false);
        toast.show({ message: REPAIR_COPY.toast });
        close();
        router.refresh();
        return;
      }
      setBusy(false);
      if (result.reason === "signed-out") return router.replace(`/login?next=${encodeURIComponent(`/exchanges/${exchangeId}`)}`);
      if (result.reason === "none_eligible") {
        setNoneEligible(true);
        return;
      }
      if (result.reason === "nothing" || result.reason === "ended") {
        setFailure(REPAIR_COPY.nothing);
        // WHY: the page behind the sheet is out of date, and refreshing shows the block that matches now.
        router.refresh();
        return;
      }
      setFailure(REPAIR_COPY.failed);
    } catch {
      setBusy(false);
      reportNetworkError();
    }
  }

  const title =
    kind === "rematch" ? REPAIR_COPY.rematchTitle(exchangeName) : kind === "redraw" ? REPAIR_COPY.redrawTitle(exchangeName) : REPAIR_COPY.assignTitle;
  const body =
    kind === "rematch"
      ? many
        ? REPAIR_COPY.rematchBodyMany(Math.max(2, leaverNames.length))
        : REPAIR_COPY.rematchSheetBodyOne(who)
      : kind === "redraw"
        ? `${leaverNames.length === 1 ? REPAIR_COPY.redrawReasonOne(who) : REPAIR_COPY.redrawReasonMany} ${REPAIR_COPY.redrawSheetTail}`
        : many
          ? REPAIR_COPY.assignSheetBodyMany(who)
          : REPAIR_COPY.assignSheetBodyOne(who);
  const privacy = kind === "redraw" ? REPAIR_COPY.redrawPrivacy : kind === "rematch" ? REPAIR_COPY.rematchPrivacy : null;
  const confirmLabel = kind === "rematch" ? REPAIR_COPY.rematchConfirm : kind === "redraw" ? REPAIR_COPY.redrawConfirm : REPAIR_COPY.assignConfirm;

  return (
    <Sheet
      open={open}
      onClose={close}
      variant="confirm"
      busy={busy}
      title={title}
      description={body}
      footer={
        <>
          {online ? null : <p className="text-body-sm-regular text-text-secondary">{REPAIR_COPY.offline}</p>}
          {noneEligible ? (
            <Button fullWidth busy={busy} disabled={!online} onClick={() => run(true)}>
              {REPAIR_COPY.overrideConfirm}
            </Button>
          ) : (
            <Button fullWidth busy={busy} disabled={!online} onClick={() => run(false)}>
              {confirmLabel}
            </Button>
          )}
          <Button variant="text" fullWidth disabled={busy} onClick={close}>
            {DRAW_COPY.notNow}
          </Button>
        </>
      }
    >
      {kind === "rematch" && many ? <p className="text-body-sm-regular text-text-muted">{peopleNeedText(peopleNeeding)}</p> : null}
      {kind === "assign" ? <p className="rounded-xl bg-surface-subtle px-16 py-12 text-body-sm-regular text-text-secondary">{REPAIR_COPY.assignNote}</p> : null}
      {noneEligible ? (
        <>
          <Alert variant="error">{REPAIR_COPY.noneEligible}</Alert>
          <p className="rounded-xl bg-surface-subtle px-16 py-12 text-body-sm-regular text-text-secondary">{REPAIR_COPY.overrideNote}</p>
        </>
      ) : null}
      {failure ? <Alert variant="error">{failure}</Alert> : null}
      {privacy ? <Alert variant="privacy">{privacy}</Alert> : null}
    </Sheet>
  );
}
