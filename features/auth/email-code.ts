import { classifyAuthError, type AuthErrorKind } from "@/lib/auth/auth-errors";
import { createClient } from "@/lib/supabase/client";

// The calls that run in the browser (owner decision 2026-11-04): Supabase counts rate limits
// per IP, so a shared server IP would lock everyone out together. Each returns a kind, never
// Supabase's own text. Slice 16 adds the two for changing a signed-in person's email (GC-025).

export type CodeResult = { ok: true } | { ok: false; kind: AuthErrorKind };

type ErrorLike = { name?: string; status?: number; code?: string; message?: string };

function toResult(error: ErrorLike | null): CodeResult {
  return error ? { ok: false, kind: classifyAuthError(error) } : { ok: true };
}

// A fetch that never reaches Supabase can throw instead of returning an error object.
async function guarded(call: () => Promise<{ error: ErrorLike | null }>): Promise<CodeResult> {
  try {
    const { error } = await call();
    return toResult(error);
  } catch {
    return { ok: false, kind: "network" };
  }
}

// WHY captchaToken (progress item 29): Supabase CAPTCHA protection is enabled project-wide, so every
// signInWithOtp / updateUser call needs a fresh Turnstile token or Supabase rejects it. The token is
// single-use; callers get one from the Turnstile widget right before each send.

// Log in, and Resend on a log-in code. WHY shouldCreateUser false: an unknown address must not
// silently become an account. Supabase answers with an error we map to "no account" (S04).
export function sendLoginCode(email: string, captchaToken: string): Promise<CodeResult> {
  return guarded(() =>
    createClient().auth.signInWithOtp({ email, options: { shouldCreateUser: false, captchaToken } }),
  );
}

// Sign up. first_name travels as user metadata; the database trigger turns it into the display
// name and refuses the sign-up without one (migration profiles_user_settings).
export function sendSignupCode(email: string, firstName: string, captchaToken: string): Promise<CodeResult> {
  return guarded(() =>
    createClient().auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true, data: { first_name: firstName }, captchaToken },
    }),
  );
}

export type VerifyResult = CodeResult;

export async function verifyCode(email: string, token: string): Promise<VerifyResult> {
  try {
    const { error } = await createClient().auth.verifyOtp({ email, token, type: "email" });
    if (error) return { ok: false, kind: classifyAuthError(error) };
    return { ok: true };
  } catch {
    return { ok: false, kind: "network" };
  }
}

// GC-025: asks Supabase Auth to send a code to the NEW address. The email changes only when verifyEmailChange accepts that code (the hosted
// "Secure email change" setting is off, so there is no second code to the old address; docs/tasks/slice-16.md Q5). A new address that
// another account already uses comes back as "email-in-use".
// WHY no captchaToken here (unlike the OTP sends): updateUser hits the authenticated PUT /user
// endpoint, which Supabase CAPTCHA does not gate (auth-js exposes no captchaToken for it). Enabling
// CAPTCHA project-wide leaves this call unchanged; the session already gates it against bots.
export function sendEmailChangeCode(newEmail: string): Promise<CodeResult> {
  return guarded(() => createClient().auth.updateUser({ email: newEmail }));
}

export async function verifyEmailChange(newEmail: string, token: string): Promise<VerifyResult> {
  try {
    const { error } = await createClient().auth.verifyOtp({ email: newEmail, token, type: "email_change" });
    if (error) return { ok: false, kind: classifyAuthError(error) };
    return { ok: true };
  } catch {
    return { ok: false, kind: "network" };
  }
}
