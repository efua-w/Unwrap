import type { ReactNode } from "react";

// Minimal padded shell for a route's `loading.tsx`. AppShell can't render yet here (it needs the
// signed-in profile, not known until requireProfile resolves), so this matches just its content
// padding and max width, to limit the jump when the real shell mounts a moment later.
export function RouteLoading({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col px-20 pb-24 pt-16 md:pb-64 md:pl-80 md:pr-40 md:pt-40">
      <div className="mx-auto flex w-full max-w-content-max flex-1 flex-col">{children}</div>
    </div>
  );
}
