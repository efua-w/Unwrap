import type { Metadata } from "next";
import { Suspense } from "react";
import { DrawnContent } from "@/features/draw/components/DrawnContent";
import { ListSkeleton } from "@/features/exchange-list/components/ListSkeleton";
import { InviteFrame } from "@/features/joining/components/InviteFrame";
import { requireProfile } from "@/lib/auth/session";

// GCO-012 Names drawn (S36). Boards: Org-Drawn-part, Org-Drawn-just (m, d). Standalone page (wordmark and ×) reached from the
// Draw names sheet. Organiser only, while names are drawn (owner Q10); everyone else gets S47.
export const metadata: Metadata = { title: "Names are drawn" };

export default async function DrawnPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ again?: string | string[] }>;
}) {
  const { id } = await params;
  // WHY a flag in the address (GCO-011, board Org-Drawn-redraw): the same screen reads "Names are drawn again" after a full re-draw.
  const { again } = await searchParams;
  const profile = await requireProfile(`/exchanges/${encodeURIComponent(id)}/drawn`);
  return (
    <Suspense
      fallback={
        <InviteFrame>
          <ListSkeleton />
        </InviteFrame>
      }
    >
      <DrawnContent id={id} viewerId={profile.id} again={again === "1"} />
    </Suspense>
  );
}
