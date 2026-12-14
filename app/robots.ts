import type { MetadataRoute } from "next";

// WHY allow all crawlers: app routes carry a noindex meta tag (app/(app)/layout.tsx), so
// crawlers must be able to fetch those pages to see the tag. Blocking them in robots.txt
// would prevent the noindex from ever being read. unwrap.ink is the canonical host.
export default function robots(): MetadataRoute.Robots {
  const main = process.env.MAIN_ORIGIN ?? null;

  return {
    rules: [{ userAgent: "*", allow: "/" }],
    ...(main ? { host: new URL(main).host } : {}),
  };
}
