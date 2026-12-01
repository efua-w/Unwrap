"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useNetworkStatus } from "@/components/layout/NetworkStatusProvider";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { leaveExchange } from "../actions";
import { LEAVE_COPY } from "../repair-copy";

type Props = {
  exchangeId: string;
  exchangeName: string;
  /** The organiser's first name: "{Organiser} is told you left". */
  organiserFirst: string;
  /** Names are drawn: the sheet says the organiser will be asked to fix the pairs. */
  drawn: boolean;
};

// GC-017 Leave exchange (S18; boards Exchange-Leave-before-m, -drawn-m, -busy-m, Exchanges-left). A participant only: the
// organiser's page never renders it, and the database refuses the organiser too (22023 organiser). WHY the database decides
// again: the page was true when it loaded; leave_exchange re-checks membership and state under the exchange lock. WHY busy
// blocks every way out: a second tap must not leave twice (the second call is refused anyway). On success the person lands on
// Exchanges with the board's toast, because the exchange is no longer theirs to open.
export function LeaveSheet({ exchangeId, exchangeName, organiserFirst, drawn }: Props) {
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
      const result = await leaveExchange(exchangeId);
      if (result.ok) {
        // Stay busy: the page changes, and nothing may be tapped in between.
        toast.show({ message: LEAVE_COPY.toast(exchangeName) });
        router.push("/exchanges");
        return;
      }
      setBusy(false);
      if (result.reason === "signed-out") return router.replace(`/login?next=${encodeURIComponent(`/exchanges/${exchangeId}`)}`);
      if (result.reason === "ended") {
        setFailure(LEAVE_COPY.ended);
        router.refresh();
        return;
      }
      setFailure(LEAVE_COPY.failed);
    } catch {
      setBusy(false);
      reportNetworkError();
    }
  }

  return (
    <div className="flex">
      <Button variant="destructive-text" onClick={() => setOpen(true)}>
        {LEAVE_COPY.action}
      </Button>
      <Sheet
        open={open}
        onClose={close}
        variant="destructive"
        busy={busy}
        title={LEAVE_COPY.title(exchangeName)}
        description={drawn ? LEAVE_COPY.bodyDrawn(organiserFirst) : LEAVE_COPY.bodyBefore(organiserFirst)}
        footer={
          <>
            {online ? null : <p className="text-body-sm-regular text-text-secondary">{LEAVE_COPY.offline}</p>}
            <Button variant="destructive" fullWidth busy={busy} disabled={!online} onClick={confirm}>
              {LEAVE_COPY.confirm}
            </Button>
            <Button variant="text" fullWidth disabled={busy} onClick={close}>
              {LEAVE_COPY.keep}
            </Button>
          </>
        }
      >
        {failure ? <Alert variant="error">{failure}</Alert> : null}
      </Sheet>
    </div>
  );
}
