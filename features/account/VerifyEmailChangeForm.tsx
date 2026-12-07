"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { useNetworkStatus } from "@/components/layout/NetworkStatusProvider";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { OtpInput } from "@/components/ui/OtpInput";
import { useToast } from "@/components/ui/Toast";
import { sendEmailChangeCode, verifyEmailChange } from "@/features/auth/email-code";
import { VERIFY_EMAIL_COPY } from "./account-copy";
import { finishEmailChange, saveEmailChangeState } from "./actions";

type Status = "idle" | "checking" | "locked";

// GC-025 / S43 Enter the code for the new address. Boards: Acc-Verify-email-m and -d, -emailerror, -emailbusy. WHY the full new address is shown (board):
// it is the one the person just typed, and they need to see where the code went. The email changes only when the code is accepted, and
// "Confirm" does the same thing as completing all six digits, as the board draws both. WHY the address comes from the cookie the server
// read: the page does not take it from the URL.
export function VerifyEmailChangeForm({ address }: { address: string }) {
  const router = useRouter();
  const toast = useToast();
  const { online, reportNetworkError } = useNetworkStatus();
  const [code, setCode] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [wrong, setWrong] = useState(false);
  const [notice, setNotice] = useState<"limited" | "failed" | null>(null);
  const [resending, setResending] = useState(false);
  const leaving = useRef(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  async function check(token: string) {
    if (leaving.current || !online) return;
    setWrong(false);
    setNotice(null);
    setStatus("checking");
    const result = await verifyEmailChange(address, token);
    if (result.ok) {
      leaving.current = true;
      try {
        // One response: clears the saved state and lands on Account with the toast flag.
        await finishEmailChange();
      } catch {
        // The email has changed; only the hand-off failed (network). Go to Account ourselves.
        router.replace("/profile/account?changed=1");
      }
      return; // stays on "Checking your code" until the page changes
    }
    setCode("");
    if (result.kind === "wrong-code") {
      setStatus("idle");
      setWrong(true);
    } else if (result.kind === "rate-limited") {
      setStatus("locked");
    } else if (result.kind === "network") {
      setStatus("idle");
      reportNetworkError();
    } else {
      setStatus("idle");
      setNotice("failed");
    }
    // WHY after the render: a disabled or checking field cannot take focus.
    setTimeout(() => inputRef.current?.focus(), 0);
  }

  async function resend() {
    if (resending || !online) return;
    setResending(true);
    setNotice(null);
    try {
      const sent = await sendEmailChangeCode(address);
      if (!sent.ok) {
        if (sent.kind === "network") return reportNetworkError();
        return setNotice(sent.kind === "rate-limited" ? "limited" : "failed");
      }
      await saveEmailChangeState(address);
      setCode("");
      setWrong(false);
      setStatus("idle");
      toast.show({ message: VERIFY_EMAIL_COPY.resentToast(address) });
      setTimeout(() => inputRef.current?.focus(), 0);
    } finally {
      setResending(false);
    }
  }

  const locked = status === "locked";

  return (
    <AuthFrame
      title={VERIFY_EMAIL_COPY.title}
      intro={
        <>
          {VERIFY_EMAIL_COPY.sentPrefix}
          <strong className="font-semibold text-text-default">{address}</strong>
          {VERIFY_EMAIL_COPY.sentSuffix}
        </>
      }
      backHref="/profile/account/email"
      onSubmit={(event) => {
        event.preventDefault();
        if (code.length === 6 && status === "idle") void check(code);
      }}
      footer={
        <>
          <Button type="submit" fullWidth busy={status === "checking"} disabled={!online || locked || code.length !== 6}>
            {VERIFY_EMAIL_COPY.confirm}
          </Button>
          <Button variant="text" fullWidth href="/profile/account/email">
            {VERIFY_EMAIL_COPY.back}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-8">
        <OtpInput
          label={VERIFY_EMAIL_COPY.label}
          name="code"
          value={code}
          onChange={(next) => {
            setCode(next);
            setWrong(false);
          }}
          onComplete={(token) => void check(token)}
          helper={locked ? VERIFY_EMAIL_COPY.locked : undefined}
          error={wrong ? VERIFY_EMAIL_COPY.wrong : undefined}
          checking={status === "checking"}
          disabled={locked}
          autoFocus
          inputRef={inputRef}
        />
        <div>
          <Button variant="link" busy={resending} disabled={!online} onClick={resend}>
            {VERIFY_EMAIL_COPY.resend}
          </Button>
        </div>
        {notice ? (
          <Alert
            variant="error"
            action={
              <Button variant="link" onClick={() => setNotice(null)}>
                Try again
              </Button>
            }
          >
            {notice === "limited" ? VERIFY_EMAIL_COPY.limited : VERIFY_EMAIL_COPY.failed}
          </Alert>
        ) : null}
      </div>
    </AuthFrame>
  );
}
