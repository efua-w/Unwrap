"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useNetworkStatus } from "@/components/layout/NetworkStatusProvider";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { RadioGroup } from "@/components/ui/RadioGroup";
import { Sheet } from "@/components/ui/Sheet";
import { clearStoredVerifyState } from "@/features/auth/verify-storage";
import { ACCOUNT_COPY, DELETE_COPY } from "./account-copy";
import { deleteMyAccount } from "./actions";
import { canDelete, needsChoice, summaryLines, toHandovers } from "./delete-plan";
import type { DeletionExchange } from "./types";

type Props = { plan: readonly DeletionExchange[] };

// GC-028 / S46 Delete account. Boards: Acc-Delete-ready and -none (a sheet over Account). BC1 (owner 2026-12-05): ONE sheet with a picker per
// organised exchange, nothing committed until Delete, then everything in one transaction. The board's "needsorg" state (a view-only sheet that
// sends the person to the hand-over screen) is deliberately not built. WHY the database decides again: delete_my_account re-checks every choice
// against a fresh candidate list, refuses a missing one, and rolls everything back on any failure, so this sheet is never access control.
export function DeleteAccountSheet({ plan }: Props) {
  const router = useRouter();
  const { online, reportNetworkError } = useNetworkStatus();
  const [open, setOpen] = useState(false);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const pickers = needsChoice(plan);
  const ready = canDelete(plan, choices);
  const lines = summaryLines(plan, choices);

  function close() {
    setOpen(false);
    setFailure(null);
  }

  async function confirm() {
    if (busy || !online || !ready) return;
    setFailure(null);
    setBusy(true);
    try {
      // WHY the saved verify state goes first: it holds an email address and must not outlive the account on a shared device.
      clearStoredVerifyState();
      const result = await deleteMyAccount(toHandovers(plan, choices));
      // WHY the undefined guard (reviewer R2-2): a Server Action that calls redirect() DOES resolve here, with undefined —
      // the client router navigates, it does not abandon the promise. Without this, a successful deletion re-enabled the
      // destructive button, then threw on `result.reason` and flashed the offline banner at someone whose account had just
      // gone. Stay busy and let the redirect land; nothing on this screen is theirs any more.
      if (!result) return;
      setBusy(false);
      if (result.reason === "signed-out") return router.replace(`/login?next=${encodeURIComponent("/profile/account")}`);
      if (result.reason === "stale") {
        setChoices({});
        setFailure(DELETE_COPY.stale);
        router.refresh();
        return;
      }
      setFailure(DELETE_COPY.failed);
    } catch {
      // A Server Action that cannot reach the server throws (GC-029: no offline writes).
      setBusy(false);
      reportNetworkError();
    }
  }

  return (
    <>
      <Button variant="destructive-text" aria-haspopup="dialog" disabled={!online} onClick={() => setOpen(true)}>
        {ACCOUNT_COPY.deleteAction}
      </Button>
      <Sheet
        open={open}
        onClose={close}
        variant="destructive"
        busy={busy}
        title={DELETE_COPY.title}
        description={plan.length === 0 ? DELETE_COPY.bodyNone : DELETE_COPY.bodyInExchanges}
        footer={
          <>
            {online ? null : <p className="text-body-sm-regular text-text-secondary">{DELETE_COPY.offline}</p>}
            {ready ? null : <p className="text-body-sm-regular text-text-secondary">{DELETE_COPY.needChoices}</p>}
            <Button variant="destructive" fullWidth busy={busy} disabled={!online || !ready} onClick={confirm}>
              {DELETE_COPY.confirm}
            </Button>
            <Button variant="text" fullWidth disabled={busy} onClick={close}>
              {DELETE_COPY.cancel}
            </Button>
          </>
        }
      >
        {pickers.length > 0 ? (
          <section aria-labelledby="delete-pick" className="flex flex-col gap-16">
            <h3 id="delete-pick" className="text-body-base-semibold">
              {DELETE_COPY.pickHeading}
            </h3>
            {pickers.map((x) => (
              <div key={x.exchangeId} className="flex flex-col gap-8">
                <p className="text-body-sm-regular text-text-secondary">{DELETE_COPY.pickHint(x.candidates.length)}</p>
                <RadioGroup
                  legend={DELETE_COPY.pickLegend(x.name)}
                  name={`new-organiser-${x.exchangeId}`}
                  options={x.candidates.map((c) => ({ value: c.memberId, label: c.name }))}
                  value={choices[x.exchangeId] ?? ""}
                  onChange={(member) => setChoices((current) => ({ ...current, [x.exchangeId]: member }))}
                  disabled={busy}
                />
              </div>
            ))}
          </section>
        ) : null}
        {lines.length > 0 ? (
          <ul className="flex flex-col gap-8">
            {lines.map((line) => (
              <li key={line.key} className="text-body-sm-regular text-text-secondary">
                {line.text}
              </li>
            ))}
          </ul>
        ) : null}
        {failure ? <Alert variant="error">{failure}</Alert> : null}
      </Sheet>
    </>
  );
}
