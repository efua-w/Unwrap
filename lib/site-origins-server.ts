import "server-only";
import { headers } from "next/headers";
import { appUrl, mainUrl, pickHost, readSiteOrigins } from "./site-origins";

// The host this request was addressed to, read as lib/site-url.ts does. Used only to decide whether
// an absolute URL is wanted; the target origin itself always comes from env (AC-4).
export async function requestHost(): Promise<string | null> {
  const h = await headers();
  return pickHost(h.get("x-forwarded-host"), h.get("host"));
}

export async function absoluteMainUrl(path: string): Promise<string> {
  return mainUrl(path, await requestHost(), readSiteOrigins());
}

export async function absoluteAppUrl(path: string): Promise<string> {
  return appUrl(path, await requestHost(), readSiteOrigins());
}
