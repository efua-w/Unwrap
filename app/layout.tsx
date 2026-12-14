import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { NetworkStatusProvider } from "@/components/layout/NetworkStatusProvider";
import { TimeZoneCookie } from "@/components/layout/TimeZoneCookie";
import { ToastProvider } from "@/components/ui/Toast";
import { bonaNova, plusJakartaSans } from "./fonts";
import "./globals.css";

// WHY metadataBase: Next.js requires an absolute base to resolve /og-image.jpg to a full URL
// for social crawlers. APP_ORIGIN is set in env; fall back to localhost for local dev.
const appOrigin = process.env.APP_ORIGIN ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(appOrigin),
  title: "Unwrap",
  description: "Secret Santa, without the spreadsheet. Start an exchange, share the link, draw names.",
  openGraph: {
    siteName: "Unwrap",
    title: "Unwrap",
    description: "Secret Santa, without the spreadsheet. Start an exchange, share the link, draw names.",
    images: [{ url: "/og-image.jpg", width: 1512, height: 756, alt: "Unwrap — Secret Santa, without the spreadsheet" }],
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
