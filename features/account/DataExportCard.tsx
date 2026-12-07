"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useNetworkStatus } from "@/components/layout/NetworkStatusProvider";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { EXPORT_COPY } from "./account-copy";
import { requestDataExport } from "./actions";

// GC-027 / S45 Privacy, "Your data". Boards: Acc-Privacy-default, -requested, -limit (m and d). "Email me my data" queues one email with the
// file attached (E25, BC5: an attachment, not a download link). `allowance` is how many requests are left today (null: could not be read, so the
// button stays usable and the database still refuses the 4th). WHY the limit shows on load and not only after a refusal: the board's limit
// state is a disabled button with its reason beside it. `masked` was made on the server, so the page holds no full address.
export function DataExportCard({ masked, allowance }: { masked: string; allowance: number | null }) {
  const router = useRouter();
  const toast = useToast();
  const { online, reportNetworkError } = useNetworkStatus();
  const [left, setLeft] = useState(allowance);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const limited = left !== null && left <= 0;

  async function request() {
    if (busy || !online || limited) return;
    setFailed(false);
    setBusy(true);
    try {
      const result = await requestDataExport();
      if (result.ok) {
        setLeft((current) => (current === null ? null : Math.max(current - 1, 0)));
        toast.show({ message: EXPORT_COPY.requested(masked) });
      } else if (result.reason === "limit") {
        setLeft(0);
      } else if (result.reason === "signed-out") {
        return router.replace(`/login?next=${encodeURIComponent("/profile/privacy")}`);
      } else {
        setFailed(true);
      }
    } catch {
      reportNetworkError();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="your-data" className="flex flex-col items-start gap-12">
      <h2 id="your-data" className="text-body-lg-semibold">
        {EXPORT_COPY.title}
      </h2>
      <p className="text-body-base-regular text-text-secondary">{EXPORT_COPY.body(masked)}</p>
      <Button variant="secondary" busy={busy} disabled={!online || limited} onClick={request}>
        {EXPORT_COPY.action}
      </Button>
      {limited ? <Alert variant="error">{EXPORT_COPY.limit}</Alert> : null}
      {failed ? (
        <Alert
          variant="error"
          action={
            <Button variant="link" onClick={() => setFailed(false)}>
              Try again
            </Button>
          }
        >
          {EXPORT_COPY.failed}
        </Alert>
      ) : null}
    </section>
  );
}
