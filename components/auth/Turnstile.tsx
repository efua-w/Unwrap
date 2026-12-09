"use client";

import { Turnstile as TurnstileWidget, type TurnstileInstance } from "@marsidev/react-turnstile";
import { forwardRef, useImperativeHandle, useRef } from "react";

// WHY (progress item 29): Cloudflare Turnstile guards the code-sending auth calls against bots.
// A managed widget solves silently and only shows a challenge when one is needed (interaction-only).
// getToken() returns a FRESH single-use token each call: Turnstile tokens are consumed on verify, so
// a flow that makes two protected calls (Sign up: checkAccountStatus, then signInWithOtp) must ask
// twice. reset() starts a new solve; the next onSuccess resolves the waiter.

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const TOKEN_TIMEOUT_MS = 20_000;

export type TurnstileHandle = { getToken: () => Promise<string | null> };

export const Turnstile = forwardRef<TurnstileHandle, { onReadyChange?: (ready: boolean) => void }>(
  function Turnstile({ onReadyChange }, ref) {
    const widget = useRef<TurnstileInstance | null>(null);
    const waiter = useRef<((token: string | null) => void) | null>(null);
    const solvedOnce = useRef(false);

    function settle(token: string | null) {
      const resolve = waiter.current;
      waiter.current = null;
      resolve?.(token);
    }

    useImperativeHandle(
      ref,
      () => ({
        getToken() {
          const api = widget.current;
          if (!api) return Promise.resolve(null);
          return new Promise<string | null>((resolve) => {
            const timer = setTimeout(() => settle(null), TOKEN_TIMEOUT_MS);
            waiter.current = (token) => {
              clearTimeout(timer);
              resolve(token);
            };
            try {
              // WHY only after the first solve: the initial auto-solve already fires onSuccess, so
              // before it a reset would race the first render. After it, reset forces a fresh token.
              if (solvedOnce.current) api.reset();
            } catch {
              settle(null);
            }
          });
        },
      }),
      [],
    );

    // WHY render nothing without a key: the forms disable submit until onReadyChange(true), so a
    // missing key fails safe (no silent unprotected sends) and is obvious in dev.
    if (!SITE_KEY) return null;

    return (
      <TurnstileWidget
        ref={widget}
        siteKey={SITE_KEY}
        options={{ appearance: "interaction-only", refreshExpired: "manual" }}
        onWidgetLoad={() => onReadyChange?.(true)}
        onSuccess={(token) => {
          solvedOnce.current = true;
          settle(token);
        }}
        onError={() => settle(null)}
        onExpire={() => {
          // The held token is dead; getToken's next reset mints a new one.
          widget.current?.reset();
        }}
      />
    );
  },
);
