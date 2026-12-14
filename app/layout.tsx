import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { NetworkStatusProvider } from "@/components/layout/NetworkStatusProvider";
import { TimeZoneCookie } from "@/components/layout/TimeZoneCookie";
import { ToastProvider } from "@/components/ui/Toast";
import { bonaNova, plusJakartaSans } from "./fonts";
import "./globals.css";

// WHY no explicit openGraph.images / twitter.images: Next.js reads app/opengraph-image.jpg
// via the file convention and injects an absolute URL automatically. A relative path in
// metadata.openGraph.images is silently ignored by social crawlers (WhatsApp, Twitter, Slack).
export const metadata: Metadata = {
  title: "Unwrap",
  description: "Secret Santa, without the spreadsheet. Start an exchange, share the link, draw names.",
  openGraph: {
    title: "Unwrap",
    description: "Secret Santa, without the spreadsheet. Start an exchange, share the link, draw names.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Unwrap",
    description: "Secret Santa, without the spreadsheet. Start an exchange, share the link, draw names.",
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
