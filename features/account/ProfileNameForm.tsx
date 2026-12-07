"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useNetworkStatus } from "@/components/layout/NetworkStatusProvider";
import { Alert } from "@/components/ui/Alert";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { saveDisplayName } from "@/features/auth/actions";
import { DISPLAY_NAME_MAX, normaliseDisplayName } from "@/lib/auth/display-name";
import { PROFILE_COPY } from "./account-copy";

// GC-024 / S42 Profile: the name. Boards: Acc-Profile-default-m and -d. The photo button waits for slice 17 (BC4), so the avatar shows
// initials with the board's line under it. WHY a Save button (no board): the board shows only the field and its counter; an explicit
// save keeps a half-typed name from changing how everyone sees the person. The limit is 50 and the counter reads n/50 (D3).
export function ProfileNameForm({ initialName }: { initialName: string }) {
  const router = useRouter();
  const toast = useToast();
  const { online, reportNetworkError } = useNetworkStatus();
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const clean = normaliseDisplayName(name);
  const unchanged = clean === initialName;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !online) return;
    setFailed(false);
    if (clean.length === 0) {
      setError(PROFILE_COPY.nameMissing);
      (event.currentTarget.elements.namedItem("displayName") as HTMLInputElement | null)?.focus();
      return;
    }
    if (unchanged) return;
    setError(null);
    setBusy(true);
    try {
      const result = await saveDisplayName(name);
      if (result.ok) {
        // The typed value is replaced by the cleaned one the server saved, and every name on the page follows the refresh.
        setName(clean);
        toast.show({ message: PROFILE_COPY.saved });
        router.refresh();
        return;
      }
      if (result.reason === "name-missing") return setError(PROFILE_COPY.nameMissing);
      if (result.reason === "signed-out") return router.replace(`/login?next=${encodeURIComponent("/profile")}`);
      setFailed(true);
    } catch {
      reportNetworkError();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form method="post" noValidate onSubmit={handleSubmit} className="flex flex-col gap-16">
      <div className="flex items-center gap-16">
        <Avatar name={clean || initialName} size="profile" decorative />
        <p className="text-body-sm-regular text-text-muted">{PROFILE_COPY.initials}</p>
      </div>
      <Field
        label={PROFILE_COPY.nameLabel}
        name="displayName"
        autoComplete="name"
        helper={PROFILE_COPY.nameHelper}
        error={error ?? undefined}
        maxLength={DISPLAY_NAME_MAX}
        value={name}
        onChange={(e) => {
          setName(e.target.value);
          setError(null);
        }}
      />
      {failed ? (
        <Alert
          variant="error"
          action={
            <Button variant="link" onClick={() => setFailed(false)}>
              Try again
            </Button>
          }
        >
          {PROFILE_COPY.failed}
        </Alert>
      ) : null}
      <div>
        <Button type="submit" variant="secondary" busy={busy} disabled={!online || unchanged}>
          {PROFILE_COPY.save}
        </Button>
      </div>
    </form>
  );
}
