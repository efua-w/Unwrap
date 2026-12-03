"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useNetworkStatus } from "@/components/layout/NetworkStatusProvider";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { BlockCard } from "@/features/participants/components/BlockCard";
import { completeExchange } from "../actions";
import { COMPLETE_COPY } from "../finish-copy";

type Props = {
  exchangeId: string;
  exchangeName: string;
  /** "Sat 19 Dec": the gift day as stored. */
  giftDayText: string;
  /** "Sat 26 Dec": the day the exchange closes by itself (gift day + 7). */
  closesText: string;
};

// GCO-015 "Needs you now" card with Mark as complete… (board Exchange-Detail-ocomplete; sheet Org-Complete-*). Shown to the organiser once the
// gift day has ended and names were drawn. WHY the database decides again: complete_exchange re-checks the organiser, the gift day in the
// organiser's zone and the state under the exchange lock. Nothing here names a pair. On success the page is refreshed into the Finished state.
export function CompleteCard({ exchangeId, exchangeName, giftDayText, closesText }: Props) {
  const router = useRouter();
  const toast = useToast();
  const { online, reportNetworkError } = useNetworkStatus();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  function close() {
    setFailure(null);
    setOpen(false);
  }

  async function confirm() {
    if (busy || !online) return;
    setFailure(null);
    setBusy(true);
    try {
      const result = await completeExchange(exchangeId);
      if (result.ok) {
        setBusy(false);
        toast.show({ message: COMPLETE_COPY.toast(exchangeName) });
        close();
        router.refresh();
        return;
      }
      setBusy(false);
      if (result.reason === "signed-out") return router.replace(`/login?next=${encodeURIComponent(`/exchanges/${exchangeId}`)}`);
      if (result.reason === "ended" || result.reason === "not_passed") {
        setFailure(result.reason === "ended" ? COMPLETE_COPY.ended : COMPLETE_COPY.notPassed);
        router.refresh();
        return;
      }
      setFailure(COMPLETE_COPY.failed);
    } catch {
      setBusy(false);
      reportNetworkError();
    }
  }

  return (
    <>
      <BlockCard
        headingId={`complete-${exchangeId}`}
        meta={COMPLETE_COPY.meta}
        title={COMPLETE_COPY.cardTitle(giftDayText)}
        body={COMPLETE_COPY.cardBody(closesText)}
        action={
          <Button variant="secondary" onClick={() => setOpen(true)}>
            {COMPLETE_COPY.action}
          </Button>
        }
      />
      <Sheet
        open={open}
        onClose={close}
        variant="confirm"
        busy={busy}
        title={COMPLETE_COPY.title(exchangeName)}
        description={COMPLETE_COPY.body(closesText)}
        footer={
          <>
            {online ? null : <p className="text-body-sm-regular text-text-secondary">{COMPLETE_COPY.offline}</p>}
            <Button fullWidth busy={busy} disabled={!online} onClick={confirm}>
              {COMPLETE_COPY.confirm}
            </Button>
            <Button variant="text" fullWidth disabled={busy} onClick={close}>
              {COMPLETE_COPY.keep}
            </Button>
          </>
        }
      >
        {failure ? <Alert variant="error">{failure}</Alert> : null}
      </Sheet>
    </>
  );
}
