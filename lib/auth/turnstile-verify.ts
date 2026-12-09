import "server-only";

// WHY (progress item 29): checkAccountStatus is a Server Action, not a Supabase Auth endpoint, so
// Supabase's native CAPTCHA cannot guard it. This verifies the Turnstile token against Cloudflare
// before the admin lookup runs. The secret is read here only and never logged or returned.

const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TIMEOUT_MS = 5_000;

// True only when Cloudflare confirms the token. Fails closed: a missing secret, a network error, or
// any non-success answer returns false, so the caller withholds the protected work.
export async function verifyTurnstileToken(token: string | null | undefined, remoteIp?: string | null): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret || typeof token !== "string" || token.length === 0) return false;

  const body = new URLSearchParams({ secret, response: token });
  if (remoteIp) body.set("remoteip", remoteIp);

  try {
    const response = await fetch(SITEVERIFY_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return false;
    const result: unknown = await response.json();
    return typeof result === "object" && result !== null && (result as { success?: unknown }).success === true;
  } catch {
    return false;
  }
}
