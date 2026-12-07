"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useToast } from "@/components/ui/Toast";
import { ACCOUNT_COPY } from "./account-copy";

// GC-025 / board Acc-Account-emailchanged: "Email changed to am•••••@outlook.com." The verify step redirects here with ?changed=1; the toast
// shows once and the flag is dropped from the address so a reload does not show it again. The masked address was made on the server.
export function EmailChangedToast({ masked }: { masked: string }) {
  const router = useRouter();
  const toast = useToast();
  const shown = useRef(false);
  useEffect(() => {
    if (shown.current) return;
    shown.current = true;
    toast.show({ message: ACCOUNT_COPY.emailChanged(masked) });
    router.replace("/profile/account");
  }, [masked, router, toast]);
  return null;
}
