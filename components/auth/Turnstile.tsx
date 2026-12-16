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

export type TurnstileResult =
  | { ok: true; token: string }
  // WHY two reasons (item 29): distinguishes a Cloudflare error from a local timeout so future
  // monitoring can tell them apart. All current callers map both to the same user-facing notice.
  | { ok: false; reason: "captcha-error" | "timeout" };

export type TurnstileHandle = { getToken: () => Promise<TurnstileResult> };

export const Turnstile = forwardRef<TurnstileHandle, { onReadyChange?: (ready: boolean) => void }>(
  function Turnstile({ onReadyChange }, ref) {
    const widget = useRef<TurnstileInstance | null>(null);
    const waiter = useRef<((result: TurnstileResult) => void) | null>(null);
    const solvedOnce = useRef(false);
    // WHY (option 4): cache the token from the initial auto-solve so the first getToken() call can
    // return it immediately without an extra Cloudflare round-trip and without a visible challenge.
    const cachedToken = useRef<string | null>(null);

    function settle(result: TurnstileResult) {
      const resolve = waiter.current;
      waiter.current = null;
      resolve?.(result);
    }

    useImperativeHandle(
      ref,
      () => ({
        getToken() {
          const api = widget.current;
          if (!api) return Promise.resolve<TurnstileResult>({ ok: false, reason: "captcha-error" });

          // WHY (item 29 / option 4): consume the cached token from the initial auto-solve on the
          // first call. If the token expired while the page was backgrounded (mobile app-switch)
          // clear the cache and fall through to reset so we get a fresh one, not a stale token.
          const cached = cachedToken.current;
          if (cached) {
            if (!api.isExpired()) {
              cachedToken.current = null;
              return Promise.resolve<TurnstileResult>({ ok: true, token: cached });
            }
            cachedToken.current = null;
          }

          return new Promise<TurnstileResult>((resolve) => {
            const timer = setTimeout(() => {
              // WHY (option 2): log in dev so timeouts are visible in the browser console even
              // before a monitoring service is wired up.
              if (process.env.NODE_ENV !== "production") console.warn("[Turnstile] token timeout");
              settle({ ok: false, reason: "timeout" });
            }, TOKEN_TIMEOUT_MS);
            waiter.current = (result) => {
              clearTimeout(timer);
              resolve(result);
            };
            try {
              // WHY only after the first solve: the initial auto-solve already fires onSuccess, so
              // before it a reset would race the first render. After it, reset forces a fresh token.
              if (solvedOnce.current) api.reset();
            } catch {
              settle({ ok: false, reason: "captcha-error" });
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
          if (waiter.current) {
            // A getToken() call is already waiting — resolve it immediately.
            settle({ ok: true, token });
          } else {
            // WHY (option 4): nobody is waiting yet. Cache the token so the first getToken() call
            // can consume it without resetting the widget.
            cachedToken.current = token;
          }
        }}
        onError={(code) => {
          // WHY (option 2): forward the Cloudflare error code to the console in dev so failures
          // are diagnosable without a monitoring service.
          if (process.env.NODE_ENV !== "production") console.warn("[Turnstile] error", code);
          cachedToken.current = null;
          settle({ ok: false, reason: "captcha-error" });
        }}
        onExpire={() => {
          // The held token is dead; clear the cache and get a new one.
          cachedToken.current = null;
          widget.current?.reset();
        }}
      />
    );
  },
);
