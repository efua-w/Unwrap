"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useNetworkStatus } from "@/components/layout/NetworkStatusProvider";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { RadioGroup } from "@/components/ui/RadioGroup";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { firstName } from "@/features/joining/copy";
import { handOverOrganiser } from "../actions";
import { HAND_OVER_COPY } from "../finish-copy";
import type { HandOverCandidate } from "../types";

type Props = {
  open: boolean;
  onClose: () => void;
  exchangeId: string;
  exchangeName: string;
  /** People taking part, the organiser excluded. Names only: owner C1 keeps addresses on Participants. */
  candidates: readonly HandOverCandidate[];
  /** The organiser takes part: they stay in the exchange. Otherwise they leave it. */
  organiserTakingPart: boolean;
};

// GCO-014 Hand over organising (boards Org-Hand-pick, -picked, -confirm, -done, -book, -bookconfirm, -bookdone, -busy, -error, -offline). Two steps in two
// sheets: pick, then confirm. WHY two sheets and not one that changes: each gets its own heading focus, and the Sheet already hands over between two
// (R1-10). WHY names and no email in the picker (owner C1, CLAUDE.md): addresses show on Participants only; the board's "{Name}|{email}" is a
// deviation logged in docs/copy-pending.md. WHY the database decides again: hand_over_organiser re-checks that the caller is the organiser and the
// person still takes part, and takes the caller from the session. An organiser who takes part stays on the page; one who only organised has left
// the exchange, so they land on Exchanges.
export function HandOverSheet({ open, onClose, exchangeId, exchangeName, candidates, organiserTakingPart }: Props) {
  const router = useRouter();
  const toast = useToast();
  const { online, reportNetworkError } = useNetworkStatus();
  const [step, setStep] = useState<"pick" | "confirm">("pick");
  const [chosen, setChosen] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const person = candidates.find((c) => c.memberId === chosen) ?? null;
  const first = person ? firstName(person.name) : "";

  function close() {
    setFailure(null);
    setStep("pick");
    setChosen("");
    onClose();
  }

  async function confirm() {
    if (busy || !online || !person) return;
    setFailure(null);
    setBusy(true);
    try {
      const result = await handOverOrganiser(exchangeId, person.memberId);
      if (result.ok) {
        if (result.leftExchange) {
          // Stay busy: the person left, and nothing here is theirs any more.
          toast.show({ message: HAND_OVER_COPY.toastLeft(first, exchangeName) });
          router.push("/exchanges");
          return;
        }
        setBusy(false);
        toast.show({ message: HAND_OVER_COPY.toastStay(first) });
        close();
        router.refresh();
        return;
      }
      setBusy(false);
      if (result.reason === "signed-out") return router.replace(`/login?next=${encodeURIComponent(`/exchanges/${exchangeId}`)}`);
      if (result.reason === "ended" || result.reason === "not_eligible") {
        setFailure(result.reason === "ended" ? HAND_OVER_COPY.ended : HAND_OVER_COPY.notEligible);
        router.refresh();
        return;
      }
      setFailure(HAND_OVER_COPY.failed);
    } catch {
      setBusy(false);
      reportNetworkError();
    }
  }

  return (
    <>
      <Sheet
        open={open && step === "pick"}
        onClose={close}
        variant="form"
        title={HAND_OVER_COPY.pickTitle}
        description={HAND_OVER_COPY.pickBody}
        footer={
          <>
            <Button fullWidth disabled={!person} onClick={() => setStep("confirm")}>
              {HAND_OVER_COPY.pickConfirm}
            </Button>
            <Button variant="text" fullWidth onClick={close}>
              {HAND_OVER_COPY.pickCancel}
            </Button>
          </>
        }
      >
        <RadioGroup
          legend={HAND_OVER_COPY.pickLegend(exchangeName)}
          name="hand-over-person"
          options={candidates.map((c) => ({ value: c.memberId, label: c.name }))}
          value={chosen}
          onChange={setChosen}
        />
        <p className="text-body-sm-regular text-text-secondary">{HAND_OVER_COPY.pickPrivacy}</p>
      </Sheet>
      <Sheet
        open={open && step === "confirm" && person !== null}
        onClose={close}
        variant="confirm"
        busy={busy}
        title={HAND_OVER_COPY.confirmTitle(first, exchangeName)}
        description={
          organiserTakingPart ? HAND_OVER_COPY.confirmBodyTakingPart(first) : HAND_OVER_COPY.confirmBodyOnlyOrganising(first, exchangeName)
        }
        footer={
          <>
            {online ? null : <p className="text-body-sm-regular text-text-secondary">{HAND_OVER_COPY.offline}</p>}
            <Button fullWidth busy={busy} disabled={!online} onClick={confirm}>
              {HAND_OVER_COPY.confirm(first)}
            </Button>
            <Button variant="text" fullWidth disabled={busy} onClick={() => setStep("pick")}>
              {HAND_OVER_COPY.back}
            </Button>
          </>
        }
      >
        <p className="text-body-sm-regular text-text-secondary">{HAND_OVER_COPY.confirmPrivacy(first)}</p>
        {failure ? <Alert variant="error">{failure}</Alert> : null}
      </Sheet>
    </>
  );
}
