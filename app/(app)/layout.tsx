import type { Metadata } from "next";
import type { ReactNode } from "react";

// WHY noindex: all app routes live on app.unwrap.ink, which is the authenticated product.
// Only unwrap.ink (landing, login, signup, verify) should appear in search results.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AppLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
