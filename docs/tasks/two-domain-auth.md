# two-domain-auth — Landing and sign-in on unwrap.ink, the app on app.unwrap.ink

## Owner request and decisions — 2026-12-09
- Main website `https://unwrap.ink`: Landing, Log in, Sign up, Verify. App: `https://app.unwrap.ink`.
- After Verify the person lands on the app domain, signed in, with no second log-in. Signed-out visitors to an app page go to Log in on the main domain.
- Owner answers (2026-12-09):
  1. The domains are `unwrap.ink` and `app.unwrap.ink`. They are one registrable domain, so a cookie with `Domain=unwrap.ink` is shared.
  2. The public link pages `/i/<token>`, `/i/<token>/join` and `/w/<token>` live on the **app** domain.
  3. Everyone signing in once more after launch, because the session cookie is renamed, is accepted.
  4. Hosting is **Netlify**, not Vercel.
- Owner requirements: cookie sessions through @supabase/ssr with a shared cookie domain; the session is established before the redirect; app pages verified server-side; log-out and the existing flows keep working; redirect targets validated (no open redirect); localhost keeps working; no tokens or service-role keys in URLs. No password, social sign-in, magic link or callback route is added: auth stays the 6-digit email code (CLAUDE.md, product rules).
- No database changes.

## Existing architecture (main session, verified by reading the code)
- Cookie sessions already: `@supabase/ssr` 0.12.7 in `lib/supabase/client.ts` (browser), `lib/supabase/server.ts`, `lib/supabase/proxy.ts`. `sb-*` cookies are host-only (no domain) and not httpOnly.
- `verifyOtp` runs in the browser on `/verify` (owner decision 2026-11-04), which writes the session cookie; then the Server Action `finishSignIn` (`features/auth/actions.ts`) redirects using `destinationAfterVerify` (`lib/auth/verify-state.ts`).
- `proxy.ts` only refreshes the session (`getClaims`). Pages call `requireProfile` (`lib/auth/session.ts`), which redirects to `/login?next=…`. About 12 client components `router.replace("/login?next=…")` on a signed-out action result.
- `sanitizeNext` (`lib/auth/next-path.ts`) accepts only a same-site path.
- Other cookies: `uw_verify` (main only), join-intent (written by `finishSignIn` on the main domain, read on `/i/<token>/join`, now on the app domain), `tz` (written by `components/layout/TimeZoneCookie.tsx` on every page), email-change (Profile only).
- `signOut` and the delete-account action call `supabase.auth.signOut({ scope: "local" })` then `redirect("/")`.
- Share links use `SITE_URL` (`lib/site-url.ts`); email links use the Edge Function secret `APP_BASE_URL`.

## Approved plan (owner approved 2026-12-09)

### Which domain serves what
| Domain | Paths | Wrong-domain request |
|---|---|---|
| `unwrap.ink` (MAIN_ORIGIN) | `/`, `/login`, `/signup`, `/verify` | on the app domain → 307 to the main domain, same path and query |
| `app.unwrap.ink` (APP_ORIGIN) | everything else: `/home`, `/exchanges`, `/wishlists`, `/activity`, `/profile`, `/welcome`, `/i/*`, `/w/*` | on the main domain → 307 to the app domain, same path and query |
- The main list is closed: exactly those four paths. Redirect target origin only ever comes from env, never from `Host` or `next`. `next` stays path-only via `sanitizeNext`. 307 not 308 (browsers cache 308 permanently).
- With `MAIN_ORIGIN` or `APP_ORIGIN` unset: no host routing, one host, as today (localhost, LAN phone testing, Netlify deploy previews, current e2e).

### Code
1. `lib/site-origins.ts` (new, pure, unit-tested): host + path → redirect URL or null; helpers for absolute app/main URLs that fall back to a bare path in single-host mode.
2. `proxy.ts`: host routing first, then the existing session refresh.
3. `lib/supabase/cookie-options.ts` (new): shared `cookieOptions` for all three clients — `domain` from `NEXT_PUBLIC_AUTH_COOKIE_DOMAIN` (unset → host-only), and a NEW cookie name so old host-only `sb-*` cookies cannot collide.
4. `finishSignIn` → absolute app URL; `signOut` and delete-account → absolute main URL; `requireProfile` → absolute main Log in URL.
5. Log-out/deletion clear the session cookie with the same domain (follows from 3 if the clients share the options).
6. `lib/auth/join-intent-cookie.ts`: shared domain.
7. `lib/site-url.ts`: share links on the app domain (`SITE_URL` = app origin; doc only if no code change is needed).
8. `.env.example`: `MAIN_ORIGIN`, `APP_ORIGIN`, `NEXT_PUBLIC_AUTH_COOKIE_DOMAIN`.
9. Tests: unit (routing table, hostile Host/next, `//evil`, encoded paths, cookie options); one e2e spec runnable with both origins set (`unwrap.test`, `app.unwrap.test` via hosts file), skipped otherwise.
10. Docs: CLAUDE.md stack line and implementation-plan hosting Vercel → Netlify; routes; dated decision on GC-003/GC-004 in user-stories.md; progress.md; this log.

### Outside the code (owner)
- Netlify: one site; primary `unwrap.ink`, alias `app.unwrap.ink`. Production-context env: `MAIN_ORIGIN`, `APP_ORIGIN`, `NEXT_PUBLIC_AUTH_COOKIE_DOMAIN=unwrap.ink`, `SITE_URL=https://app.unwrap.ink` (`NEXT_PUBLIC_*` in Builds scope; `SUPABASE_SECRET_KEY` Functions scope only).
- DNS for both names.
- Supabase Auth URL Configuration: Site URL `https://unwrap.ink`; redirect allow-list both domains + localhost.
- Edge Function secret `APP_BASE_URL=https://app.unwrap.ink`.

### Check on a Netlify deploy preview before cutover
1. Netlify's Next runtime supports Next 16.4, `proxy.ts`, Server Action redirects to another origin, `experimental.agentUpgrade`.
2. Netlify serves the alias rather than redirecting it to the primary.
3. Responses that set auth cookies are not cached (no-store honoured).
4. **Log out really clears the shared cookie (C1, AC-14). BLOCKING.** On two hosts: log out from /profile, then load app.unwrap.ink/home in the same browser. It must land on main /login, and no `uw-auth*` cookie with a value may remain at either scope. WHY blocking: `signOut` uses scope 'local', which does not revoke the refresh token server-side. If assumption A6 is false (Set-Cookie dropped on a cross-origin Server Action redirect), the person sees Landing on main and believes they are logged out while app.unwrap.ink stays fully signed in. The failure looks like success. Running tests/e2e/two-domain-signed-in.spec.ts (it asserts exactly this) on two test hosts discharges this.

### Risks
- Every subdomain of unwrap.ink receives a JS-readable session cookie: never point a subdomain at a third party.
- One forced re-sign-in (accepted).
- Old links on the current production domain need that domain to redirect (open question: what production runs on today).
- CI has no signed-in coverage (item 171): the flow is checked by hand on the preview.

---

## Planner — round 1 — 2026-12-09
- Task: two-domain-auth — Landing/Log in/Sign up/Verify on `unwrap.ink`; everything else on `app.unwrap.ink`; one shared cookie session
- Requirements: owner decisions and approved plan above (2026-12-09); GC-001, GC-002, GC-003, GC-004, GC-005, GC-009, GC-023, GC-024, GC-028; CLAUDE.md product rules; AC-1…AC-20 below
- Files/components: proxy.ts, lib/supabase/{client,server,proxy}.ts, new lib/supabase/cookie-options.ts, new lib/site-origins.ts, new lib/site-origins-server.ts, lib/auth/session.ts, lib/auth/join-intent-cookie.ts, features/auth/actions.ts, features/account/actions.ts, .env.example, tests/e2e/auth-signed-in.spec.ts, tests/e2e/fixtures/auth.ts, new tests/unit/site-origins.test.ts, new tests/unit/cookie-options.test.ts, new tests/e2e/two-domain-signed-in.spec.ts, CLAUDE.md, docs/implementation-plan.md, docs/user-stories.md, docs/progress.md
- Work completed: read the task log, CLAUDE.md, the auth code, the cookie helpers, the e2e auth fixtures and spec, the @supabase/ssr 0.12.7 source, and the Next client/server redirect code (installed 16.4.4). No files changed.
- Outstanding issues: none block the build; three non-blocking items in §7.
- Next action: Builder implements steps 1–12; Tester then runs §9 including the hand check on a Netlify deploy preview.

### Status: READY FOR BUILD

### Scope
In: proxy host routing; one shared auth cookie (new name + domain); absolute redirects at finishSignIn, signOut, deleteMyAccount, requireProfile, redirectIfSignedIn; join-intent cookie domain; .env.example; unit tests; one e2e spec gated on both origins; docs.
Out: any database change; new/callback routes; magic link, password, social sign-in; Netlify/DNS/Supabase dashboard settings (owner); changing the ~35 client `router.replace("/login?next=…")` calls and the public-page buttons (they work via the proxy hop — open item 174); clearing old `sb-*` cookies (one forced re-sign-in accepted); the `tz` cookie domain.

### Verified findings (read from source)
- **@supabase/ssr 0.12.7**: `createBrowserClient`/`createServerClient` accept `cookieOptions?: { name?: string } & Partial<SerializeOptions>`. `name` becomes `auth.storageKey`, so the cookie is `<name>` or `<name>.0/.1` when chunked. Other options (incl. `domain`) merge over defaults `{path:"/", sameSite:"lax", httpOnly:false, maxAge:400d}` on every set AND removal, with `name` stripped. Sign-out uses the same path, so it clears at the same domain; when `domain` is set it also clears the host-only copy first. So log-out/deletion clearing follows automatically once all three clients share `cookieOptions`.
- **Cookie rename impact**: only `tests/e2e/auth-signed-in.spec.ts:180` mentions `sb-`; after the rename it would pass without testing anything, so it must change. `lib/supabase/admin.ts` and `tests/e2e/fixtures/auth.ts` use supabase-js with the service key and no cookies — unaffected. No helper mints session cookies directly; sign-in always goes through the real `/verify`.
- **Cross-origin redirects in Next**: a Server Action `redirect()` to an absolute URL is sent as `x-action-redirect`; the client sees `isExternalURL` and does a full-page navigation. The redirect error is `handled = true`, so the awaiting caller resolves (matches the existing DeleteAccountSheet note; VerifyForm's `catch` does not fire). A Server Component `redirect()` sets `Location` verbatim, 307. Server Actions check `Origin` matches `Host`, so the proxy must never redirect a POST.
- **Client navigation to the other host**: the RSC fetch gets a 307 to another origin; the browser blocks it (CORS). `fetchServerResponse`'s catch falls back to a full-page navigation, which gets the proxy's 307 and lands correctly. Cost: one extra hop and a console error; a failed prefetch is silently dropped.
- **SameSite**: `unwrap.ink` and `app.unwrap.ink` share the registrable domain and scheme, so they are same-site; the join-intent cookie keeps `SameSite=Strict` unchanged. Same for `unwrap.test`/`app.unwrap.test` over http in e2e.

### Signatures
```ts
// lib/site-origins.ts (pure; no server-only, no next/headers)
export type SiteOrigins = { readonly main: string; readonly app: string };
export const MAIN_PATHS: ReadonlySet<string>; // exactly "/", "/login", "/signup", "/verify"
export function parseOrigin(raw: string | undefined): string | null;
export function readSiteOrigins(env?: Record<string, string | undefined>): SiteOrigins | null; // null unless BOTH parse AND differ
export function isMainPath(pathname: string): boolean;
export function hostRole(host: string | null, origins: SiteOrigins | null): "main" | "app" | null;
export function hostRedirect(input: { method: string; host: string | null; pathname: string; search: string; origins: SiteOrigins | null }): string | null;
export function mainUrl(path: string, host: string | null, origins: SiteOrigins | null): string;
export function appUrl(path: string, host: string | null, origins: SiteOrigins | null): string;

// lib/supabase/cookie-options.ts (pure)
export const AUTH_COOKIE_NAME = "uw-auth"; // WHY new name: old host-only sb-<ref>-auth-token cookies cannot shadow it
export function authCookieDomain(raw?: string | undefined): string | undefined; // NEXT_PUBLIC_AUTH_COOKIE_DOMAIN read as a literal expression; trim, lower-case, strip leading "."; valid only if /^[a-z0-9-]+(\.[a-z0-9-]+)+$/
export function authCookieDomainFor(hostname: string | null, raw?: string): string | undefined; // domain only when hostname === domain or ends with "." + domain, else undefined (host-only)
export function authCookieOptions(hostname: string | null): CookieOptionsWithName;
export function hostnameOf(host: string | null): string | null;
```
WHY the host guard: if the production variable leaks into a deploy preview (`*.netlify.app`) or localhost, the browser would reject a foreign `Domain` and sign-in would fail silently. With the guard those hosts fall back to host-only. No product behaviour changes.

### File list
| File | Change |
|---|---|
| `lib/site-origins.ts` (new, pure) | signatures above |
| `lib/site-origins-server.ts` (new, `import "server-only"`) | `requestHost(): Promise<string \| null>` reads `x-forwarded-host` (first value) else `host`, as site-url.ts does; `absoluteMainUrl(path)` / `absoluteAppUrl(path)` call `mainUrl`/`appUrl` with `readSiteOrigins()` and `requestHost()` |
| `lib/supabase/cookie-options.ts` (new, pure) | signatures above |
| `lib/supabase/client.ts` | `cookieOptions: authCookieOptions(typeof window === "undefined" ? null : window.location.hostname)` |
| `lib/supabase/server.ts` | read host via `headers()`; `cookieOptions: authCookieOptions(hostnameOf(host))` |
| `lib/supabase/proxy.ts` | `cookieOptions` from the request host; `setAll` already passes `options` through |
| `proxy.ts` | call `hostRedirect(...)` first; if a URL, return `NextResponse.redirect(url, 307)` with `Cache-Control: private, no-store` and skip the refresh; else `updateSession`. Matcher unchanged |
| `lib/auth/session.ts` | `requireProfile` → `redirect(await absoluteMainUrl(\`/login?next=…\`))`; the `/welcome` redirect stays relative. `redirectIfSignedIn` → `redirect(await absoluteAppUrl(next ?? "/home"))` |
| `features/auth/actions.ts` | `finishSignIn` → `absoluteAppUrl(destinationAfterVerify(...))`; `signOut` → `absoluteMainUrl("/")`; `changeEmail` unchanged (main→main) |
| `features/account/actions.ts` | `deleteMyAccount` → `absoluteMainUrl("/")` |
| `lib/auth/join-intent-cookie.ts` | `writeJoinIntent` adds `domain: authCookieDomainFor(<request hostname>)`; keeps httpOnly, sameSite strict, secure, path, maxAge |
| `lib/site-url.ts` | **no code change**; comment only ("set SITE_URL to the app origin") |
| `components/layout/TimeZoneCookie.tsx`, `lib/auth/verify-cookie.ts`, `lib/auth/email-change-cookie.ts` | no change (step 7) |
| `.env.example` | add `MAIN_ORIGIN=`, `APP_ORIGIN=`, `NEXT_PUBLIC_AUTH_COOKIE_DOMAIN=`; reword `SITE_URL` to "the app origin"; mention `ALLOWED_DEV_ORIGINS=unwrap.test,app.unwrap.test` for the two-domain e2e |

### Steps
1. **`lib/site-origins.ts`**. `hostRedirect` rules, in order:
   1. `origins` null (either env unset/invalid/equal) → null (single-host mode).
   2. method not GET/HEAD → null (Server Action POSTs, preflights, …).
   3. `hostRole(host)` null (localhost, LAN IP, `*.netlify.app`, unknown) → null.
   4. never route `/_next/…`, `/__…`, any path with a segment starting `.`, or a last segment containing `.` (assets, favicon, robots.txt, manifest) → null.
   5. normalise for matching only: strip trailing slashes unless `/`. Exact, case-sensitive match (Next's routing). `/login/` is main; `/login/anything`, `/LOGIN`, `/Login` are app (they 404 there, harmless).
   6. main host + non-main path → `origins.app + pathname + search`; app host + main path → `origins.main + pathname + search`; else null. Original pathname/search kept verbatim (incl. `_rsc`, harmless).
   7. final proof: `new URL(target).origin` must equal the chosen origin, else null — so `//evil.com` or `/%2F%2Fevil` only ever become paths on our own origin.
   RSC/prefetch GETs are redirected like any GET; the Next client falls back to a full-page navigation.
   `mainUrl`/`appUrl`: unsafe path (not starting `/`, starting `//`, containing `\` or a control char) → `/` for mainUrl, `DEFAULT_NEXT_PATH` for appUrl. `origins` null or `hostRole` null → bare path. Else origin + path.
2. **`lib/site-origins-server.ts`** as above.
3. **`proxy.ts`** wires in `hostRedirect` using `request.method`, the host header (`x-forwarded-host` first value else `host`), `request.nextUrl.pathname`, `request.nextUrl.search`. With env unset, behaviour is identical to today.
4. **`cookie-options.ts`** + the three clients. On localhost the cookie is `uw-auth` (or `uw-auth.0`, …), host-only; sign-in, refresh and log-out work as before.
5. **`finishSignIn`, `signOut`, `deleteMyAccount`, `requireProfile`, `redirectIfSignedIn`** use the absolute helpers; in single-host mode each URL is the same bare path as today.
6. **`writeJoinIntent`** gets the domain; an invite sign-in on main lands on app `/i/<t>/join` and joins automatically.
7. **No change to the other cookies**: `tz` — each host writes its own on first load, and the existing refresh-once-per-session (sessionStorage is per origin) corrects the first app render; main pages show no server-formatted dates; it is not auth data. `uw_verify` — main only, cleared by finishSignIn on main; the `clearVerifyCookie()` calls in signOut/delete run on app and do nothing there, harmless, kept for single-host mode. Email-change cookie — Profile only, on app.
8. **`.env.example`** as above.
9. **`lib/site-url.ts`** comment only.
10. **Tests**: the two new unit files; `auth-signed-in.spec.ts:180` replace `c.name.startsWith("sb-")` with a match on `AUTH_COOKIE_NAME` / `AUTH_COOKIE_NAME + "."` (import the constant; the module is pure); `fixtures/auth.ts` give `seedVerifyState`/`signInThroughVerify` an optional `cookieUrl?: string` (if set, `addCookies` uses `{ url }` instead of `domain:"localhost", path:"/"`; default unchanged); new `tests/e2e/two-domain-signed-in.spec.ts`.
11. Run typecheck, lint, tokens:check, test, build, e2e (single host); then the two-domain spec locally with the env set.
12. **Docs**: CLAUDE.md stack line Vercel → Netlify; implementation-plan §3 Domain note, §6 bullet (shared `uw-auth` cookie on `Domain=unwrap.ink`, proxy host routing, redirect targets only from env), §8 hosting Netlify + revision-log line; user-stories "Decisions since v1.1" new row "Two domains (2026-12-09)" (owner, dated) covering the table, landing on app after Verify with no second log-in, signed-out app pages → Log in on main, log-out/deletion → Landing on main, public links on app, one forced re-sign-in accepted; stories GC-001, GC-002, GC-003, GC-004, GC-023, GC-024, GC-028; dated **Updated** notes in GC-003 and GC-004 plus one line each in GC-024 and GC-028; progress.md items from 173.

### Acceptance criteria
- **AC-1** With both origins set, a GET to app `/`, `/login`, `/signup`, `/verify` (trailing slash or not, query kept) → 307 to main, same path+query. A GET to main `/home`, `/exchanges/x`, `/welcome`, `/profile`, `/activity`, `/wishlists`, `/i/<t>`, `/i/<t>/join`, `/w/<t>` → 307 to app, same path+query.
- **AC-2** Pages on the right host are not redirected. `/login/anything` and `/LOGIN` are app paths.
- **AC-3** Non-GET/HEAD never host-redirected, including a POST with `Next-Action` on either host. Assets (`/_next/*`, files with an extension, `/.well-known/*`) never host-redirected.
- **AC-4** A redirect's origin is always exactly `MAIN_ORIGIN` or `APP_ORIGIN`. A hostile `Host`/`x-forwarded-host`, or `//evil.com`, `/%2F%2Fevil.com`, `/\evil`, never produces another origin.
- **AC-5** `next` stays path-only: `/login?next=https://evil.com` still lands on app `/home` after Verify.
- **AC-6** Either origin unset/invalid/equal → single-host mode: no host redirects, helpers return bare paths, current e2e passes unchanged apart from the `sb-` line.
- **AC-7** Origins set but host matches neither (localhost, `*.netlify.app`) → no host redirects, bare paths.
- **AC-8** The session cookie is `uw-auth` (or `uw-auth.N`) in all three clients. With `NEXT_PUBLIC_AUTH_COOKIE_DOMAIN=unwrap.ink` on a host under it → `Domain=unwrap.ink`; unset or not under it → host-only.
- **AC-9** After the code on main `/verify`, the person lands on the app origin at `destinationAfterVerify`, already signed in, no second log-in; the session cookie is written before the redirect.
- **AC-10** Sign-up lands on app `/welcome` keeping `?next`; a log-in with a deep link lands on app `<next>`.
- **AC-11** An invite sign-in (`next=/i/<t>`) on main lands on app `/i/<t>/join` (log-in) or `/welcome?next=%2Fi%2F<t>%2Fjoin` (sign-up) and joins automatically; the join-intent cookie is sent on app (shared Domain, still SameSite=Strict, httpOnly, path `/i/<t>`, 30 min).
- **AC-12** A signed-out visitor to any app page → main `/login?next=<encoded path>`.
- **AC-13** A signed-in visitor to main `/login`, `/signup`, `/verify` → app `/home` or the sanitised `next`.
- **AC-14** Log out on app → main `/` (Landing); afterwards no `uw-auth*` cookie with a value at either scope; app `/home` → main `/login?next=%2Fhome`; the other device stays signed in.
- **AC-15** Deleting an account → main `/`, session cookie cleared the same way.
- **AC-16** Share/invite links use `SITE_URL` = the app origin; no code change in `lib/site-url.ts`.
- **AC-17** Dates on app pages still show in the viewer's zone.
- **AC-18** No token, key, email address, assignment or reservation data in any redirect URL, response header or log added by this change.
- **AC-19** Still no password, magic link, social sign-in or callback route; auth stays the 6-digit code.
- **AC-20** Typecheck, lint, tokens:check, unit tests and build pass; single-host e2e passes; the two-domain e2e passes when set up.

### Testing requirements
**tests/unit/site-origins.test.ts** — `parseOrigin` accepts `https://unwrap.ink`, `https://unwrap.ink/`, `http://unwrap.test:3100`; rejects empty, `ftp://x`, `https://unwrap.ink/path`, `https://u@unwrap.ink`, `javascript:`, junk. `readSiteOrigins` null when either missing/invalid/equal. `isMainPath` true for `/`, `/login`, `/signup`, `/verify`, `/login/`; false for `/login/x`, `/LOGIN`, `/loginx`, `/home`, `/i/abc`, `/w/abc`. `hostRole` case-insensitive, ports must match, null host → null, `evil.com`/`unwrap.ink.evil.com`/`xapp.unwrap.ink` → null. `hostRedirect` every AC-1 row plus: query kept; trailing slash preserved; POST/PUT/OPTIONS/DELETE → null; HEAD redirects; `/_next/static/x.js`, `/favicon.ico`, `/robots.txt`, `/.well-known/x` → null; `//evil.com`, `/%2F%2Fevil.com`, `/\evil` stay on our origin or null; hostile host → null; `origins` null → null; `*.netlify.app` → null. `mainUrl`/`appUrl` absolute on a matched host, bare path in single-host mode and on unknown hosts, unsafe paths fall back to `/` or `/home`.
**tests/unit/cookie-options.test.ts** — `authCookieDomain`: `unwrap.ink`, `.Unwrap.INK`, ` unwrap.ink ` → `unwrap.ink`; `localhost`, `""`, `undefined`, `unwrap.ink/x`, `a b` → undefined. `authCookieDomainFor`: `unwrap.ink`/`app.unwrap.ink` → domain; `evilunwrap.ink`, `localhost`, `x.netlify.app`, null → undefined. `authCookieOptions`: `name` always `uw-auth`, `domain` only when allowed. `hostnameOf` strips ports and lower-cases.
**Existing tests/unit/auth.test.ts** stays green (`destinationAfterVerify`, `sanitizeNext` unchanged).
**tests/e2e/two-domain-signed-in.spec.ts** (signed-in project) — skip with a reason unless `MAIN_ORIGIN` and `APP_ORIGIN` are both set; sign-in tests also need `dbStatus().ready`. File-level `test.use({ launchOptions: { args: ["--host-resolver-rules=MAP <mainHost> 127.0.0.1,MAP <appHost> 127.0.0.1"] } })` built from the env hostnames, so no hosts file is needed. Header documents the `.env.local` it needs (`MAIN_ORIGIN=http://unwrap.test:3100`, `APP_ORIGIN=http://app.unwrap.test:3100`, `NEXT_PUBLIC_AUTH_COOKIE_DOMAIN=unwrap.test`, `ALLOWED_DEV_ORIGINS=unwrap.test,app.unwrap.test`). Without a database: app `/login?next=%2Fprofile` ends on main same path+query; main `/home` ends on main `/login?next=%2Fhome`; `main/i/<bad>` ends on app; `main/` stays on main; via the API request context against `127.0.0.1` with an explicit `Host` and `maxRedirects: 0`, a 307 with the exact `Location`, and a POST with `Next-Action` that is not 307 (if Playwright will not override `Host`, note it and rely on the unit tests). With a database: AC-9 (`signInThroughVerify` on main with `cookieUrl` = main origin ends on app `/home`; `context.cookies()` has `uw-auth*` with domain `unwrap.test`/`.unwrap.test`), AC-10, AC-13, AC-14, AC-11 (reuse `fixtures/exchange-seed.ts` or the `invite-join-signed-in.spec.ts` pattern). Delete every throwaway user in `afterEach`.
**Tester, by hand** — on a Netlify deploy preview with env unset (single host): sign up, log in, invite join, log out, delete account. After cutover (or a preview with two custom hosts): AC-9…AC-15 at 390, 768, 1440, including the WhatsApp in-app browser on a phone for Verify then landing on app. The Netlify checks below. In DevTools: cookie `Domain`, no `sb-*` in use, and `Cache-Control: private, no-store` on responses that set cookies. Client-side signed-out redirects on app (e.g. the reveal flow after the session ends) still reach main Log in. Pair secrecy unchanged: as organiser, no redirect or response carries assignment data.

### Dependencies & risks
- **Cookie scope**: every `*.unwrap.ink` subdomain receives a JS-readable session cookie. Never point a subdomain at a third party. (AC-9)
- **Open redirect**: the redirect origin comes only from `MAIN_ORIGIN`/`APP_ORIGIN`, never from `Host`, `x-forwarded-host` or `next`. (AC-4, AC-5)
- **Server Actions**: a redirected POST would fail Next's Origin/Host check; rule 2 prevents it. (AC-3)
- **Pair secrecy / organiser visibility**: no data path changes; no new props, queries or logs; redirect URLs carry only paths the person already had. (AC-18)
- **Time zones**: `tz` stays host-only, so the first app render may use Africa/Lagos until the existing single refresh — the same as any first visit today. (AC-17)
- **Regressions**: one forced sign-out (accepted); the single-host e2e must stay green (routing is inert without the env); the `sb-` assertion would pass vacuously if left unchanged; client signed-out redirects and public-page buttons add a 307 hop and a console "Failed to fetch RSC payload" error.
- **Netlify (owner, preview check)**: Next 16.4 `proxy.ts` support; Server Action redirects to another origin; the alias served rather than redirected; `no-store` honoured; the `Host`/`x-forwarded-host` values the proxy sees.
- **Open items for progress.md**: 173 build status; 174 client `router.replace("/login…")` calls and `/i/*`, `/w/*` buttons rely on the proxy hop (candidate follow-up: absolute main URLs from the server); 175 old host-only `sb-*` cookies stay in browsers until they expire, ignored, `clearAuthCookiesAtScopes` available if wanted; 176 the open owner question — which domain does production run on today, and does it redirect?

### Assumptions (none change product behaviour)
- A1 `uw-auth` is a technical choice; the owner approved "a new name", not a particular one.
- A2 The cookie-domain host guard and the bare-path fallback on unknown hosts are robustness choices consistent with "prefer no redirect".
- A3 `lib/site-origins-server.ts` is part of plan step 1, split out so the pure module stays unit-testable without `server-only`.
- A4 Moving `redirectIfSignedIn` to an absolute app URL is part of plan step 4; without it the move would rely on the proxy hop.
- A5 Netlify passes the real host in `x-forwarded-host` or `host` to the Next proxy — checked on the preview.
- A6 Cookies set in a Server Action are sent on the response even when the redirect goes to another origin — assumed from the Next source; AC-11 in e2e proves it.

---

## Builder — round 1 — 2026-12-09
- Task: two-domain-auth — Landing/Log in/Sign up/Verify on `unwrap.ink`; the app on `app.unwrap.ink`; one shared cookie session
- Requirements: planner round 1 steps 1–12, AC-1…AC-20; GC-001..GC-004, GC-023, GC-024, GC-028
- Files/components: new lib/site-origins.ts, lib/site-origins-server.ts, lib/supabase/cookie-options.ts, tests/unit/{site-origins,cookie-options}.test.ts, tests/e2e/two-domain-signed-in.spec.ts; modified proxy.ts, lib/supabase/{client,server,proxy}.ts, lib/auth/{session,join-intent-cookie}.ts, features/{auth,account}/actions.ts, lib/site-url.ts (comment), .env.example, tests/e2e/auth-signed-in.spec.ts (cookie assertion), tests/e2e/fixtures/auth.ts (optional cookieUrl), CLAUDE.md, docs/implementation-plan.md, docs/user-stories.md, docs/progress.md (items 173–176)
- Work completed: all steps implemented as planned; no database change, dependency or route. Single-host mode (either origin unset) returns bare paths and no host redirects. Checks: typecheck pass; lint pass; tokens:check pass; `npx vitest run --pool=vmThreads` 28 files / 646 tests pass; `npm run build` pass. E2E not run (main session).
- Outstanding issues: the new e2e spec has never been run; its Host-override API test (`request.get` to 127.0.0.1 with a `host` header) is unverified. `supabase/migrations/20261202075636_cancel_exchange.sql` was already modified before this task and is untouched by it.
- Next action: Tester runs single-host e2e, then the two-domain spec with the env from its header, then the Netlify preview checks.

### Status: READY FOR TEST

---

## Tester — round 1 — 2026-12-09
- Task: two-domain-auth — code and test review against AC-1…AC-20
- Work completed: reviewed the diff and ran the two new unit files (25 tests, pass). Took the main session's typecheck/lint/tokens/full-unit/build runs as given.
- Outstanding issues: T1-1, T1-2, T1-3 (all Medium/Low) — all fixed in builder round 2.
- Next action: reviewer.

### Verdict: PASS
No Critical or High defects. Every AC judgeable from code and unit tests is met.

**Adversarial review found no escape:** no input sends a redirect to an origin other than MAIN_ORIGIN/APP_ORIGIN (`//evil`, `/\evil`, `/%2F%2F…` all stay paths on our own origin, backed by the `new URL` proof at site-origins.ts:98). Non-GET/HEAD never redirected, so Server Action and RSC POSTs pass through. Single-host mode is inert. Cookie-domain host guard rejects `evilunwrap.ink` and `unwrap.ink.evil.com`. Join-intent cookie falls back to host-only outside the domain.

**Defects (all fixed in round 2):**
- **T1-1 (Medium, AC-8)** cookie-options.test.ts:28-37 — no test proved `authCookieOptions` returns the domain on a host under the configured one; only the unset case was asserted. The line that actually sets `Domain=` rested solely on the never-run two-domain e2e.
- **T1-2 (Low, AC-4 test quality)** site-origins.test.ts:103-110 — the hostile-path loop was wrapped in `if (target !== null)`, so it could not fail. Also missing: a main→app trailing-slash case, and `authCookieDomain(undefined)`.
- **T1-3 (Low, docs)** user-stories.md — the decision row listed GC-001 and GC-002 as affected but neither had a dated Updated note.

**Not tested (carried forward):** the two-domain e2e (never run); AC-9/10/11/14/15 end to end; the Netlify preview checks; assumption A6 (cookies set in a Server Action survive a cross-origin redirect) remains unproven until a real run.

## Builder — round 2 — 2026-12-09
- Task: fix T1-1, T1-2, T1-3
- Files: lib/supabase/cookie-options.ts, tests/unit/cookie-options.test.ts, tests/unit/site-origins.test.ts, docs/user-stories.md
- Outstanding issues: None
- Next action: reviewer

### Status: READY FOR TEST
- **T1-1**: `authCookieOptions(hostname, raw?)` threads `raw` to `authCookieDomainFor`; production callers omit it, so the literal `process.env.NEXT_PUBLIC_AUTH_COOKIE_DOMAIN` read is untouched. New tests assert `{ name: "uw-auth", domain: "unwrap.ink" }` for `unwrap.ink` and `app.unwrap.ink`, and no domain for `evilunwrap.ink`, `localhost`, `x.netlify.app`, null, unset and empty.
- **T1-2**: guard removed; the hostile-path test is now a `[path, expected]` table with an exact `toBe` per row. **The new assertion failed on the first run, proving the old loop was vacuous**: `isAssetPath` treats any path whose last segment contains a dot as an asset, so `//evil.com` and `/%2F%2Fevil.com` return **null**, not a redirect. `/\evil`, `//evil` and `///evil.com/x` do redirect to the app origin with the path appended; the table asserts each exactly, and asserts null for each hostile path on the app host. Added `/home/` (main→app, trailing slash) and `authCookieDomain(undefined)`/`authCookieDomain()`.
- **T1-3**: both stories were true to the decision row, so dated "Updated 2026-12-09 (decided by the owner), two domains" notes were added to GC-001 (Landing on main; Get started/Log in to main; Landing on the app host is sent to main) and GC-002 (the `/i/[token]` preview is on app; an invite opened on main goes to the same path on app; Join and "I already have an account" send a signed-out person to Sign up/Log in on main with the invite carried). No new requirement.

### Checks (main session verified independently)
- typecheck, lint, tokens:check: pass
- `npx vitest run --pool=vmThreads`: **28 files, 649 tests, all pass**
- `npm run build`: pass (stopped once on the Next security-upgrade nudge; passed on retry)
- `npm run e2e` single host: **225 passed, 330 skipped, 0 failed** — the same 225 as the pre-change baseline, and the new two-domain spec skips cleanly. **This verifies AC-6** (the change is inert without the origin env, so CI stays green).

---

## Reviewer — round 1 — 2026-12-09
- Task: two-domain-auth — full review of the change
- Work completed: read the task log end to end, the full `git diff`, all six untracked files, the affected stories and the decision row, the surrounding auth code, and the migrations that mint invite/share tokens. Took the main session's checks as given.
- Outstanding issues: R1-1…R1-6 (none Critical or High) — all applied in builder round 3.
- Next action: commit; the owner carries the pre-cutover conditions into the Netlify preview check.

### Verdict: APPROVED
No Critical or High findings. Correct, well scoped to the owner's decisions, genuinely inert in single-host mode.

**Verified positives:** redirect origins come only from `MAIN_ORIGIN`/`APP_ORIGIN`, proved with `new URL(target).origin` (site-origins.ts:95-102); non-GET/HEAD is never redirected, so Server Action POSTs never hit Next's Origin/Host check (:82-84); the cookie-domain host guard is correct suffix matching, not `includes` (cookie-options.ts:30-35, rejects `evilunwrap.ink`); the three Supabase clients share one options object, so log-out clears at the same Domain it set. **No data path changed** — no new query, prop, select, RPC, header or log line touches assignments, reservations or organiser visibility; the only new values in URLs are paths the person already had. Asymmetric visibility and pair secrecy untouched (AC-18). No database change, dependency, route, password, magic link or callback (AC-19).

**Two conditions, blocking before the production env is switched on (not before commit, because the code ships inert):**
- **C1** Prove on a two-host preview that log out actually clears the cookie (R1-2).
- **C2** Record the subdomain cookie-scope warning durably (R1-3).

### Findings (all applied in round 3)
- **R1-1 (Medium, AC-3)** site-origins.ts:63-70 — `isAssetPath` is a dot-in-last-segment rule, not an asset rule. The reviewer traced every path source: invite tokens `encode(gen_random_bytes(16),'hex')` with `^[0-9a-f]{32}$` enforced (exchanges.sql:62,174), share tokens identical (wishlists.sql:47,172), ids are UUIDs, and no route in plan §3 carries a name, email, locale or file-like segment. **No reachable app path has a dot today**, and the rule is necessary for favicon.ico, robots.txt, sitemap.xml, manifest.webmanifest and Next's generated images. Residual risk is latent: a future dotted route would be served on the *wrong* domain rather than redirected, and because the cookie is shared the page still renders signed in — so the symptom is silent drift, not an error. It also produced the surprise the tester found by failing an assertion: `//evil.com` returns null because of this rule, not the origin proof.
- **R1-2 (Medium, AC-14)** features/auth/actions.ts:116-123 — assumption A6's failure mode on log out looks like success. A6 is safe for sign-in (the browser's `verifyOtp` writes the cookie *before* `finishSignIn`; if A6 were false only the join-intent cookie is lost and the person presses Join by hand). Log out is different: `signOut` uses `scope: "local"`, which does **not** revoke the refresh token server-side, then redirects cross-origin. If `Set-Cookie` is dropped, the person sees Landing on main (no signed-in chrome, so it looks like it worked) while app.unwrap.ink stays fully signed in. Same shape for `deleteMyAccount`, though there the login is already gone so the window closes within the hour.
- **R1-3 (Medium)** cookie-options.ts:28-35 — `Domain=unwrap.ink` gives every current and future `*.unwrap.ink` host a session cookie that is **not httpOnly** (@supabase/ssr default), so any JS on any subdomain can read a live session token. The warning lived only in this task log, which gets archived; the person who later points `status.`/`blog.unwrap.ink` at a hosted service reads the implementation plan or `.env.example`.
- **R1-4 (Low)** user-stories.md:30 — GC-023 listed in the decision row with no dated note (T1-3's defect class, half-fixed). GC-023 is genuinely affected: `/w/<token>` moves to app and share links are built on SITE_URL = app origin.
- **R1-5 (Low)** site-url.ts:3-5 — the inserted clause ran ~150 chars in a file wrapped at ~110, and line 4 still said the production domain is undecided, which the 2026-12-09 decision settles.
- **R1-6 (Low)** site-origins-server.ts:7-10 vs site-url.ts — two copies of "first x-forwarded-host value, else host". Not worth changing inside this slice; noted on item 174 so they converge.

### On the uncommitted migration
`supabase/migrations/20261202075636_cancel_exchange.sql` — **excluded from this commit.** Confirmed line-endings only (`git diff --stat` shows a change, `--ignore-all-space` shows nothing). It predates this task and is unrelated (CLAUDE.md: do not modify unrelated files). Harmless either way, but whole-file line-ending churn inside an auth change makes the diff and future `git blame` harder to read.

## Builder — round 3 — 2026-12-09
- Task: apply R1-1, R1-2 (C1 check), R1-3…R1-6. Comment/doc changes plus one rename; no routing or cookie logic changed.
- Files: lib/site-origins.ts, lib/site-url.ts, .env.example, docs/implementation-plan.md, docs/tasks/two-domain-auth.md, docs/user-stories.md, docs/progress.md
- Outstanding issues: None. Next action: commit.

### Status: READY FOR TEST
- **R1-1**: `isAssetPath` → `looksLikeFile`, call site updated; the comment now states the rule and the standing constraint; the constraint is also a note in implementation-plan §3.
- **R1-2**: blocking item 4 "Log out really clears the shared cookie (C1, AC-14)" added to the preview-check list; progress.md item 177 (BLOCKING before cutover).
- **R1-3**: the JS-readable cookie warning is now in implementation-plan §6 and in .env.example beside `NEXT_PUBLIC_AUTH_COOKIE_DOMAIN`; progress.md item 178 records it as a standing constraint, not closeable, and also lists the dotted-route rule.
- **R1-4**: GC-023 has a dated note (`/w/` on app, share links on the app origin, a share link opened on main sent to app).
- **R1-5**: site-url.ts comment rewrapped; SITE_URL is the app origin set per environment; the stale clause is gone; the dev-only request-host WHY is kept.
- **R1-6**: progress.md item 174 notes that site-url.ts should use `requestHost()` when that follow-up lands. No refactor.

### Checks (main session verified independently)
- typecheck, lint: pass
- `npx vitest run --pool=vmThreads`: 28 files, **649 tests, all pass**
- (round 2 runs still stand: build pass; e2e single host 225 passed / 330 skipped / 0 failed)
