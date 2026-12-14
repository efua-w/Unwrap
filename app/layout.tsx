import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { NetworkStatusProvider } from "@/components/layout/NetworkStatusProvider";
import { TimeZoneCookie } from "@/components/layout/TimeZoneCookie";
import { ToastProvider } from "@/components/ui/Toast";
import { bonaNova, plusJakartaSans } from "./fonts";
import "./globals.css";

// WHY metadataBase uses MAIN_ORIGIN: the canonical domain for the brand is unwrap.ink (the
// landing page). Both domains serve /og-image.jpg via Next.js static files, so the absolute
// URL resolves correctly wherever the page is opened. Falls back to APP_ORIGIN then localhost.
const metadataOrigin = process.env.MAIN_ORIGIN ?? process.env.APP_ORIGIN ?? "http://localhost:3000";

const OG_IMAGE = { url: "/og-image.jpg", width: 1200, height: 630, alt: "Unwrap — Secret Santa, without the spreadsheet" };

export const metadata: Metadata = {
  metadataBase: new URL(metadataOrigin),
  title: "Unwrap",
  description: "Secret Santa, without the spreadsheet. Start an exchange, share the link, draw names.",
  openGraph: {
    siteName: "Unwrap",
    title: "Unwrap",
    description: "Secret Santa, without the spreadsheet. Start an exchange, share the link, draw names.",
    images: [OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "Unwrap",
    description: "Secret Santa, without the spreadsheet. Start an exchange, share the link, draw names.",
    images: ["/og-image.jpg"],
  },
};

// WHY: resizes-content makes the layout viewport shrink when the mobile keyboard opens, so a
// pinned action stays above the keyboard (plan §8).
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${bonaNova.variable} ${plusJakartaSans.variable}`}>
      <body>
        <a
          href="#main"
          className="sr-only rounded-full bg-surface-inverse px-16 py-12 text-text-inverse focus:not-sr-only focus:fixed focus:left-16 focus:top-16 focus:z-30 focus-ring-inverse"
        >
          Skip to content
        </a>
        <NetworkStatusProvider>
          <ToastProvider>
            {children}
            <TimeZoneCookie />
          </ToastProvider>
        </NetworkStatusProvider>
      </body>
    </html>
  );
}
