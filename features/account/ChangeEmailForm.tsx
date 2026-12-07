"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { useNetworkStatus } from "@/components/layout/NetworkStatusProvider";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { sendEmailChangeCode } from "@/features/auth/email-code";
import { isPlausibleEmail, normaliseEmail } from "@/lib/auth/email";
import { CHANGE_EMAIL_COPY } from "./account-copy";
import { saveEmailChangeState } from "./actions";

// GC-025 / S43 Change email. Boards: Acc-Email-default-m and -d, -inuse. The code goes to the NEW address and the email changes only when it is
// entered on the next screen (owner Q5: hosted "Secure email change" is off). The code is sent from the browser, as sign-in does, so Supabase's
// rate limits count the person's own IP. `masked` was made on the server: this page never holds the current address.
export function ChangeEmailForm({ masked }: { masked: string }) {
  const router = useRouter();
  const { online, reportNetworkError } = useNetworkStatus();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<"limited" | "failed" | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !online) return;
    const form = event.currentTarget;
    setNotice(null);
    const address = normaliseEmail(email);
    if (!isPlausibleEmail(address)) {
      setError(CHANGE_EMAIL_COPY.incomplete);
      (form.elements.namedItem("email") as HTMLInputElement | null)?.focus();
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const sent = await sendEmailChangeCode(address);
      if (!sent.ok) {
        setBusy(false);
        if (sent.kind === "network") return reportNetworkError();
        if (sent.kind === "email-in-use") {
          setError(CHANGE_EMAIL_COPY.inUse);
          (form.elements.namedItem("email") as HTMLInputElement | null)?.focus();
          return;
        }
        return setNotice(sent.kind === "rate-limited" ? "limited" : "failed");
      }
      const saved = await saveEmailChangeState(address);
      if (!saved.ok) {
        setBusy(false);
        return setNotice("failed");
      }
      router.push("/profile/account/verify");
    } catch {
      setBusy(false);
      reportNetworkError();
    }
  }

  return (
    <AuthFrame
      title={CHANGE_EMAIL_COPY.title}
      intro={CHANGE_EMAIL_COPY.intro(masked)}
      backHref="/profile/account"
      onSubmit={handleSubmit}
      footer={
        <>
          <Button type="submit" fullWidth busy={busy} disabled={!online}>
            {CHANGE_EMAIL_COPY.send}
          </Button>
          <Button variant="text" fullWidth href="/profile/account">
            {CHANGE_EMAIL_COPY.cancel}
          </Button>
        </>
      }
    >
      <Field
        label={CHANGE_EMAIL_COPY.label}
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        placeholder={CHANGE_EMAIL_COPY.placeholder}
        error={error ?? undefined}
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
          setError(null);
        }}
      />
      {notice ? (
        <Alert
          variant="error"
          action={
            <Button variant="link" onClick={() => setNotice(null)}>
              Try again
            </Button>
          }
        >
          {notice === "limited" ? CHANGE_EMAIL_COPY.limited : CHANGE_EMAIL_COPY.failed}
        </Alert>
      ) : null}
    </AuthFrame>
  );
}
