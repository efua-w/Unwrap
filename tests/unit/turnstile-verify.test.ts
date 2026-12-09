import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { verifyTurnstileToken } from "../../lib/auth/turnstile-verify.ts";

// WHY (progress item 29): the server-side check that guards checkAccountStatus. It must fail closed:
// no secret, a blank token, a non-success answer, or a network error all return false.
describe("verifyTurnstileToken", () => {
  beforeEach(() => {
    process.env.TURNSTILE_SECRET_KEY = "test-secret";
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.TURNSTILE_SECRET_KEY;
  });

  it("returns false when the secret is not set", async () => {
    delete process.env.TURNSTILE_SECRET_KEY;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await verifyTurnstileToken("some-token")).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns false for a missing or empty token without calling Cloudflare", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await verifyTurnstileToken(null)).toBe(false);
    expect(await verifyTurnstileToken(undefined)).toBe(false);
    expect(await verifyTurnstileToken("")).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns true and forwards token + ip when Cloudflare confirms success", async () => {
    const fetchMock = vi.fn<(input: unknown, init?: RequestInit) => Promise<Response>>(
      async () => new Response(JSON.stringify({ success: true }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    expect(await verifyTurnstileToken("good-token", "1.2.3.4")).toBe(true);
    const body = fetchMock.mock.calls[0]?.[1]?.body as URLSearchParams;
    expect(body.get("secret")).toBe("test-secret");
    expect(body.get("response")).toBe("good-token");
    expect(body.get("remoteip")).toBe("1.2.3.4");
  });

  it("omits remoteip when none is given", async () => {
    const fetchMock = vi.fn<(input: unknown, init?: RequestInit) => Promise<Response>>(
      async () => new Response(JSON.stringify({ success: true }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    await verifyTurnstileToken("good-token");
    const body = fetchMock.mock.calls[0]?.[1]?.body as URLSearchParams;
    expect(body.has("remoteip")).toBe(false);
  });

  it("returns false when Cloudflare reports failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ success: false, "error-codes": ["invalid-input-response"] }), { status: 200 })),
    );
    expect(await verifyTurnstileToken("bad-token")).toBe(false);
  });

  it("returns false on a non-200 response", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
    expect(await verifyTurnstileToken("x")).toBe(false);
  });

  it("returns false on a network error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );
    expect(await verifyTurnstileToken("x")).toBe(false);
  });
});
