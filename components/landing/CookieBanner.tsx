"use client";

import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";

const STORAGE_KEY = "uw-cookie-consent";
type Consent = "accepted" | "rejected";

// WHY useSyncExternalStore: the lazy useState initializer returns false on the server and true on the
// client for a first-time visitor, causing a hydration mismatch. useSyncExternalStore lets Next.js
// reconcile server vs client snapshots correctly — the server snapshot returns null (banner hidden),
// then the client snapshot reads localStorage so the banner only appears when no consent is stored.
function subscribe(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getClientSnapshot(): "visible" | "hidden" {
  const val = localStorage.getItem(STORAGE_KEY);
  return val === null ? "visible" : "hidden";
}

function getServerSnapshot(): "hidden" {
  return "hidden";
}

export function CookieBanner() {
  const state = useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);

  function accept() {
    localStorage.setItem(STORAGE_KEY, "accepted" satisfies Consent);
    // Dispatch a storage event so other tabs react and so the subscribe callback fires in this tab.
    window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY }));
  }

  function reject() {
    localStorage.setItem(STORAGE_KEY, "rejected" satisfies Consent);
    window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY }));
  }

  if (state === "hidden") return null;

  return (
    <div
      role="region"
      aria-label="Cookie preferences"
      className="border-t border-border bg-surface-default px-20 pb-20 pt-16 md:flex md:flex-wrap md:items-start md:justify-between md:gap-24 md:px-40 md:py-24"
    >
      {/* Text + privacy link */}
      <div className="flex flex-col gap-4 md:max-w-dialog">
        <p className="text-body-sm-regular text-text-secondary">
          We use cookies to keep you signed in and see how Unwrap is used. Optional ones help us
          improve the experience.
        </p>
        <Button variant="link" href="/privacy">
          Privacy policy
        </Button>
      </div>

      {/* Buttons */}
      <div className="mt-12 flex flex-col gap-8 md:mt-0 md:flex-none md:flex-row md:gap-12">
        <Button variant="primary" fullWidth onClick={accept}>
          Accept all
        </Button>
        <Button variant="secondary" fullWidth onClick={reject}>
          Reject optional cookies
        </Button>
      </div>
    </div>
  );
}
