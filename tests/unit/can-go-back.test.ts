import { describe, expect, it } from "vitest";
import { canGoBack } from "@/lib/navigation/can-go-back";

// The rule behind the in-app Back link (owner 2026-12-07, open item 166). Two earlier attempts shipped behaviour nobody
// could test; this one is a pure function, so every case below is a real assertion rather than a claim in a comment.
const ORIGIN = "https://unwrap.app";
const nav = (index: number | undefined, urls: (string | null)[]) => ({
  currentEntry: index === undefined ? null : { index },
  entries: () => urls.map((url) => ({ url })),
});

describe("canGoBack (in-app Back, item 166)", () => {
  it("goes back when the entry behind us is a page of this app", () => {
    expect(canGoBack(nav(1, [`${ORIGIN}/profile`, `${ORIGIN}/profile/account`]), ORIGIN)).toBe(true);
    expect(canGoBack(nav(3, [`${ORIGIN}/a`, `${ORIGIN}/b`, `${ORIGIN}/c`, `${ORIGIN}/d`]), ORIGIN)).toBe(true);
  });

  it("falls back to the href on the first entry in the tab, so a deep link never dead-presses", () => {
    expect(canGoBack(nav(0, [`${ORIGIN}/profile/account`]), ORIGIN)).toBe(false);
  });

  it("falls back to the href when the entry behind us is another site, so Back never leaves the app", () => {
    // The 2026-11-03 decision existed to prevent exactly this: arriving from a search engine and being thrown back to it.
    expect(canGoBack(nav(1, ["https://www.google.com/search?q=unwrap", `${ORIGIN}/profile`]), ORIGIN)).toBe(false);
    expect(canGoBack(nav(1, ["https://mail.google.com/", `${ORIGIN}/i/abc`]), ORIGIN)).toBe(false);
  });

  it("falls back to the href where the browser has no Navigation API (Firefox, older Safari)", () => {
    expect(canGoBack(undefined, ORIGIN)).toBe(false);
    expect(canGoBack({}, ORIGIN)).toBe(false);
    expect(canGoBack({ currentEntry: null }, ORIGIN)).toBe(false);
  });

  it("falls back to the href when the entry list cannot answer", () => {
    expect(canGoBack({ currentEntry: { index: 2 }, entries: () => [] }, ORIGIN)).toBe(false);
    expect(canGoBack(nav(1, [null, `${ORIGIN}/profile`]), ORIGIN)).toBe(false);
    expect(canGoBack(nav(1, ["not a url", `${ORIGIN}/profile`]), ORIGIN)).toBe(false);
    expect(canGoBack(nav(-1, [`${ORIGIN}/a`]), ORIGIN)).toBe(false);
  });

  it("treats a different port or scheme as another origin", () => {
    expect(canGoBack(nav(1, ["http://unwrap.app/profile", `${ORIGIN}/profile/account`]), ORIGIN)).toBe(false);
    expect(canGoBack(nav(1, ["https://unwrap.app:8443/profile", `${ORIGIN}/profile/account`]), ORIGIN)).toBe(false);
  });

  it("is unaffected by a replace or a redirect, because the browser keeps the index", () => {
    // WHY this case matters: /profile/account/verify redirect()s to /email when its cookie has gone. A replace does not
    // add an entry, so the index still points at the page the person really came from — the thing our own bookkeeping
    // got wrong twice. Here the entry behind /email is /account, not the disposed /verify.
    expect(canGoBack(nav(1, [`${ORIGIN}/profile/account`, `${ORIGIN}/profile/account/email`]), ORIGIN)).toBe(true);
  });
});
