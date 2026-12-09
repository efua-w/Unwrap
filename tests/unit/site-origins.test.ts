import { describe, expect, it } from "vitest";
import { appUrl, hostRedirect, hostRole, isMainPath, mainUrl, parseOrigin, pickHost, readSiteOrigins, type SiteOrigins } from "@/lib/site-origins";

const ORIGINS: SiteOrigins = { main: "https://unwrap.ink", app: "https://app.unwrap.ink" };
const MAIN_HOST = "unwrap.ink";
const APP_HOST = "app.unwrap.ink";

function redirect(host: string | null, pathname: string, search = "", method = "GET", origins: SiteOrigins | null = ORIGINS) {
  return hostRedirect({ method, host, pathname, search, origins });
}

describe("parseOrigin", () => {
  it("accepts a clean origin", () => {
    expect(parseOrigin("https://unwrap.ink")).toBe("https://unwrap.ink");
    expect(parseOrigin("https://unwrap.ink/")).toBe("https://unwrap.ink");
    expect(parseOrigin("http://unwrap.test:3100")).toBe("http://unwrap.test:3100");
  });
  it("rejects anything else", () => {
    for (const bad of [undefined, "", "ftp://x", "https://unwrap.ink/path", "https://u@unwrap.ink", "javascript:alert(1)", "not a url"]) {
      expect(parseOrigin(bad)).toBeNull();
    }
  });
});

describe("readSiteOrigins", () => {
  it("reads both", () => {
    expect(readSiteOrigins({ MAIN_ORIGIN: "https://unwrap.ink", APP_ORIGIN: "https://app.unwrap.ink/" })).toEqual(ORIGINS);
  });
  it("is null when either is missing, invalid or they are equal (single-host mode)", () => {
    expect(readSiteOrigins({ MAIN_ORIGIN: "https://unwrap.ink" })).toBeNull();
    expect(readSiteOrigins({ APP_ORIGIN: "https://app.unwrap.ink" })).toBeNull();
    expect(readSiteOrigins({ MAIN_ORIGIN: "junk", APP_ORIGIN: "https://app.unwrap.ink" })).toBeNull();
    expect(readSiteOrigins({ MAIN_ORIGIN: "https://unwrap.ink", APP_ORIGIN: "https://unwrap.ink" })).toBeNull();
    expect(readSiteOrigins({})).toBeNull();
  });
});

describe("isMainPath", () => {
  it("matches exactly the four main pages", () => {
    for (const p of ["/", "/login", "/signup", "/verify", "/login/"]) expect(isMainPath(p)).toBe(true);
    for (const p of ["/login/x", "/LOGIN", "/loginx", "/home", "/i/abc", "/w/abc"]) expect(isMainPath(p)).toBe(false);
  });
});

describe("pickHost", () => {
  it("prefers the first x-forwarded-host value, else Host", () => {
    expect(pickHost("a.example, b.example", "h.example")).toBe("a.example");
    expect(pickHost(null, "h.example")).toBe("h.example");
    expect(pickHost(null, null)).toBeNull();
  });
});

describe("hostRole", () => {
  it("matches case-insensitively with the port", () => {
    expect(hostRole("UNWRAP.INK", ORIGINS)).toBe("main");
    expect(hostRole("app.unwrap.ink", ORIGINS)).toBe("app");
    const dev: SiteOrigins = { main: "http://unwrap.test:3100", app: "http://app.unwrap.test:3100" };
    expect(hostRole("unwrap.test:3100", dev)).toBe("main");
    expect(hostRole("unwrap.test:3200", dev)).toBeNull();
    expect(hostRole("unwrap.test", dev)).toBeNull();
  });
  it("is null for null, hostile and unknown hosts", () => {
    expect(hostRole(null, ORIGINS)).toBeNull();
    expect(hostRole("unwrap.ink", null)).toBeNull();
    for (const h of ["evil.com", "unwrap.ink.evil.com", "xapp.unwrap.ink", "localhost:3000", "x.netlify.app"]) {
      expect(hostRole(h, ORIGINS)).toBeNull();
    }
  });
});

describe("hostRedirect", () => {
  it("sends main pages on the app host to main, keeping path and query", () => {
    expect(redirect(APP_HOST, "/")).toBe("https://unwrap.ink/");
    expect(redirect(APP_HOST, "/login", "?next=%2Fhome")).toBe("https://unwrap.ink/login?next=%2Fhome");
    expect(redirect(APP_HOST, "/signup")).toBe("https://unwrap.ink/signup");
    expect(redirect(APP_HOST, "/verify/")).toBe("https://unwrap.ink/verify/");
  });
  it("sends app pages on the main host to app, keeping path and query", () => {
    for (const p of ["/home", "/exchanges/x", "/welcome", "/profile", "/activity", "/wishlists", "/i/tok", "/i/tok/join", "/w/tok"]) {
      expect(redirect(MAIN_HOST, p, "?a=1")).toBe(`https://app.unwrap.ink${p}?a=1`);
    }
    expect(redirect(MAIN_HOST, "/home/")).toBe("https://app.unwrap.ink/home/");
  });
  it("serves pages on the right host", () => {
    expect(redirect(MAIN_HOST, "/")).toBeNull();
    expect(redirect(MAIN_HOST, "/login")).toBeNull();
    expect(redirect(APP_HOST, "/home")).toBeNull();
    expect(redirect(APP_HOST, "/login/anything")).toBeNull();
    expect(redirect(APP_HOST, "/LOGIN")).toBeNull();
  });
  it("redirects HEAD but never other methods", () => {
    expect(redirect(APP_HOST, "/login", "", "HEAD")).toBe("https://unwrap.ink/login");
    for (const m of ["POST", "PUT", "OPTIONS", "DELETE"]) {
      expect(redirect(APP_HOST, "/login", "", m)).toBeNull();
      expect(redirect(MAIN_HOST, "/home", "", m)).toBeNull();
    }
  });
  it("never routes assets", () => {
    for (const p of ["/_next/static/x.js", "/favicon.ico", "/robots.txt", "/.well-known/x"]) {
      expect(redirect(MAIN_HOST, p)).toBeNull();
      expect(redirect(APP_HOST, p)).toBeNull();
    }
  });
  it("only ever redirects to one of our own origins", () => {
    // WHY exact results: the origin is prepended to the path, so a hostile path stays path text and
    // never becomes the host. Paths whose last segment has a dot count as assets and are served, not
    // redirected. Each case states its exact expected result, so none can pass vacuously.
    const cases: Array<[string, string | null]> = [
      ["//evil.com", null],
      ["/%2F%2Fevil.com", null],
      ["/\\evil", "https://app.unwrap.ink/\\evil"],
      ["//evil", "https://app.unwrap.ink//evil"],
      ["///evil.com/x", "https://app.unwrap.ink///evil.com/x"],
    ];
    for (const [p, expected] of cases) {
      expect(redirect(MAIN_HOST, p)).toBe(expected);
      if (expected !== null) expect(new URL(expected).origin).toBe(ORIGINS.app);
      // Not a main page, so the app host serves it as is.
      expect(redirect(APP_HOST, p)).toBeNull();
    }
  });
  it("does nothing for hostile or unknown hosts, single-host mode, and deploy previews", () => {
    expect(redirect("evil.com", "/home")).toBeNull();
    expect(redirect("unwrap.ink.evil.com", "/login")).toBeNull();
    expect(redirect("x.netlify.app", "/home")).toBeNull();
    expect(redirect("localhost:3100", "/login")).toBeNull();
    expect(redirect(null, "/home")).toBeNull();
    expect(redirect(MAIN_HOST, "/home", "", "GET", null)).toBeNull();
  });
});

describe("mainUrl and appUrl", () => {
  it("are absolute on a matched host", () => {
    expect(mainUrl("/login?next=%2Fhome", APP_HOST, ORIGINS)).toBe("https://unwrap.ink/login?next=%2Fhome");
    expect(appUrl("/home", MAIN_HOST, ORIGINS)).toBe("https://app.unwrap.ink/home");
  });
  it("are bare paths in single-host mode and on unknown hosts", () => {
    expect(mainUrl("/", "localhost:3100", null)).toBe("/");
    expect(appUrl("/home", "localhost:3100", null)).toBe("/home");
    expect(mainUrl("/", "x.netlify.app", ORIGINS)).toBe("/");
    expect(appUrl("/home", null, ORIGINS)).toBe("/home");
  });
  it("fall back for unsafe paths", () => {
    for (const p of ["//evil.com", "https://evil.com", "evil", "/a\\b", "/a\nb"]) {
      expect(mainUrl(p, MAIN_HOST, ORIGINS)).toBe("https://unwrap.ink/");
      expect(appUrl(p, MAIN_HOST, ORIGINS)).toBe("https://app.unwrap.ink/home");
      expect(mainUrl(p, null, null)).toBe("/");
      expect(appUrl(p, null, null)).toBe("/home");
    }
  });
});
