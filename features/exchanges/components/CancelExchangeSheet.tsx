"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useNetworkStatus } from "@/components/layout/NetworkStatusProvider";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { cancelExchange } from "../actions";
import { CANCEL_COPY } from "../finish-copy";

type Props = {
  open: boolean;
  onClose: () => void;
  exchangeId: string;
  exchangeName: string;
  /** Names are already drawn: the body says the pairs stay unreadable. */
  drawn: boolean;
  /** Nobody else has joined: nobody to tell, and nobody to hand over to. */
  alone: boolean;
  /** Present only when someone else is taking part: the sheet then offers "Hand over organising instead". */
  onHandOver?: () => void;
};

// GCO-013 Cancel exchange (boards Org-Cancel-default, -after, -alone, -busy, -error, -offline, -done). WHY the database decides again: the page was
// true when it loaded; cancel_exchange re-checks who may and the state under the exchange lock, and tells everyone else by email.
// WHY busy blocks every way out: a second tap must not cancel twice. On success the organiser lands on Exchanges with the board's toast, because
// the exchange is no longer active. WHY nothing here knows a pair: the result is a count of people told.
export function CancelExchangeSheet({ open, onClose, exchangeId, exchangeName, drawn, alone, onHandOver }: Props) {
  const router = useRouter();
  const toast = useToast();
  const { online, reportNetworkError } = useNetworkStatus();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  function close() {
    setFailure(null);
    onClose();
  }

  async function confirm() {
    if (busy || !online) return;
    setFailure(null);
    setBusy(true);
    try {
      const result = await cancelExchange(exchangeId);
      if (result.ok) {
        // Stay busy: the page changes, and nothing may be tapped in between.
        toast.show({ message: alone ? CANCEL_COPY.toastAlone(exchangeName) : CANCEL_COPY.toast(exchangeName) });
        router.push("/exchanges");
        return;
      }
      setBusy(false);
      if (result.reason === "signed-out") return router.replace(`/login?next=${encodeURIComponent(`/exchanges/${exchangeId}`)}`);
      if (result.reason === "ended") {
        setFailure(CANCEL_COPY.ended);
        router.refresh();
        return;
      }
      setFailure(CANCEL_COPY.failed);
    } catch {
      setBusy(false);
      reportNetworkError();
    }
  }

  return (
    <Sheet
      open={open}
      onClose={close}
      variant="destructive"
      busy={busy}
      title={CANCEL_COPY.title(exchangeName)}
      description={alone ? CANCEL_COPY.bodyAlone : drawn ? CANCEL_COPY.bodyAfter : CANCEL_COPY.bodyBefore}
      footer={
        <>
          {online ? null : <p className="text-body-sm-regular text-text-secondary">{CANCEL_COPY.offline}</p>}
          <Button variant="destructive" fullWidth busy={busy} disabled={!online} onClick={confirm}>
            {CANCEL_COPY.confirm}
          </Button>
          {onHandOver && !alone ? (
            <Button variant="secondary" fullWidth disabled={busy} onClick={onHandOver}>
              {CANCEL_COPY.handOverInstead}
            </Button>
          ) : null}
          <Button variant="text" fullWidth disabled={busy} onClick={close}>
            {CANCEL_COPY.keep}
          </Button>
        </>
      }
    >
      {failure ? <Alert variant="error">{failure}</Alert> : null}
    </Sheet>
  );
}
