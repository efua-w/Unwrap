import { describe, expect, it } from "vitest";
import { AUTH_COOKIE_NAME, authCookieDomain, authCookieDomainFor, authCookieOptions, hostnameOf } from "@/lib/supabase/cookie-options";

describe("authCookieDomain", () => {
  it("cleans a valid domain", () => {
    expect(authCookieDomain("unwrap.ink")).toBe("unwrap.ink");
    expect(authCookieDomain(".Unwrap.INK")).toBe("unwrap.ink");
    expect(authCookieDomain(" unwrap.ink ")).toBe("unwrap.ink");
  });
  it("reads the env when called with no value (unset in unit tests, so host-only)", () => {
    // WHY: explicit undefined triggers the default parameter, which is the env read, so this is the
    // only meaningful assertion for it.
    expect(authCookieDomain(undefined)).toBeUndefined();
    expect(authCookieDomain()).toBeUndefined();
  });
  it("refuses anything else", () => {
    for (const bad of ["localhost", "", "unwrap.ink/x", "a b"]) expect(authCookieDomain(bad)).toBeUndefined();
  });
});

describe("authCookieDomainFor", () => {
  it("applies the domain only to hosts under it", () => {
    expect(authCookieDomainFor("unwrap.ink", "unwrap.ink")).toBe("unwrap.ink");
    expect(authCookieDomainFor("app.unwrap.ink", "unwrap.ink")).toBe("unwrap.ink");
    for (const h of ["evilunwrap.ink", "localhost", "x.netlify.app", null]) {
      expect(authCookieDomainFor(h, "unwrap.ink")).toBeUndefined();
    }
  });
  it("is host-only when no domain is configured", () => {
    expect(authCookieDomainFor("app.unwrap.ink", "")).toBeUndefined();
  });
});

describe("authCookieOptions", () => {
  it("always uses the new cookie name", () => {
    expect(authCookieOptions("localhost").name).toBe(AUTH_COOKIE_NAME);
    expect(AUTH_COOKIE_NAME).toBe("uw-auth");
  });
  it("sets the shared domain on both of our hosts when configured", () => {
    expect(authCookieOptions("unwrap.ink", "unwrap.ink")).toEqual({ name: AUTH_COOKIE_NAME, domain: "unwrap.ink" });
    expect(authCookieOptions("app.unwrap.ink", "unwrap.ink")).toEqual({ name: AUTH_COOKIE_NAME, domain: "unwrap.ink" });
  });
  it("sets no domain on a host outside the configured one", () => {
    for (const h of ["evilunwrap.ink", "localhost", "x.netlify.app", null]) {
      expect(authCookieOptions(h, "unwrap.ink")).toEqual({ name: AUTH_COOKIE_NAME });
    }
  });
  it("sets no domain when none is configured", () => {
    // WHY: NEXT_PUBLIC_AUTH_COOKIE_DOMAIN is unset in unit tests, so the default env read is host-only.
    expect(authCookieOptions("app.unwrap.ink").domain).toBeUndefined();
    expect(authCookieOptions("app.unwrap.ink", "").domain).toBeUndefined();
  });
});

describe("hostnameOf", () => {
  it("strips the port and lower-cases", () => {
    expect(hostnameOf("App.Unwrap.INK:3100")).toBe("app.unwrap.ink");
    expect(hostnameOf("localhost")).toBe("localhost");
    expect(hostnameOf("[::1]:3000")).toBe("[::1]");
    expect(hostnameOf(null)).toBeNull();
    expect(hostnameOf("")).toBeNull();
  });
});
