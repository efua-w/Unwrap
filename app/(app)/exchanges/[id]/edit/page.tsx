import type { Metadata } from "next";
import { Suspense } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Skeleton } from "@/components/ui/Skeleton";
import { SkeletonRegion } from "@/components/ui/SkeletonRegion";
import { LoadError } from "@/features/exchanges/components/LoadError";
import { NotAvailable } from "@/features/exchanges/components/NotAvailable";
import { EXCHANGE_COPY } from "@/features/exchanges/copy";
import { getExchangeForEdit } from "@/features/exchanges/queries";
import { EditExchangeForm } from "@/features/exchanges/components/EditExchangeForm";
import { requireProfile } from "@/lib/auth/session";
import { readViewerTimeZone } from "@/lib/dates/viewer-time-zone";

// GCO-010 Edit exchange — route /exchanges/[id]/edit (plan §3, board S34 Org-Edit-default and
// Org-Edit-afterdraw). Organiser-only: anyone else (member, outsider, visitor) sees Not available.
// Back goes to the exchange page.

export const metadata: Metadata = { title: EXCHANGE_COPY.edit.heading };

export default async function EditExchangePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const path = `/exchanges/${encodeURIComponent(id)}`;
  const profile = await requireProfile(`${path}/edit`);
  return (
    <AppShell profile={{ name: profile.displayName }} back={{ label: "Back", href: path }}>
      <Suspense fallback={<EditLoading />}>
        <EditContent id={id} viewerId={profile.id} />
      </Suspense>
    </AppShell>
  );
}

export function EditLoading() {
  return (
    <SkeletonRegion>
      <Skeleton shape="line" text="lg" className="w-2/3" />
      <Skeleton shape="line" text="sm" className="w-1/2" />
      <Skeleton shape="row" />
      <Skeleton shape="row" />
      <Skeleton shape="row" />
    </SkeletonRegion>
  );
}

async function EditContent({ id, viewerId }: { id: string; viewerId: string }) {
  const copy = EXCHANGE_COPY.edit;
  let exchange;
  let timeZone;
  try {
    [exchange, timeZone] = await Promise.all([
      getExchangeForEdit(id, viewerId),
      readViewerTimeZone(),
    ]);
  } catch {
    return <LoadError>{EXCHANGE_COPY.detail.loadError}</LoadError>;
  }

  // WHY same as the exchange page: a missing, cancelled, complete, or non-organiser exchange all
  // give "not available" without confirming the exchange exists (GC-029, AC-1).
  if (!exchange) return <NotAvailable />;

  return (
    <div className="flex flex-col gap-32 md:max-w-form-max">
      <header className="flex flex-col gap-8">
        <h1 className="text-heading-3">{copy.heading}</h1>
        <p className="text-body-base-regular text-text-muted">{exchange.name}</p>
      </header>
      <EditExchangeForm exchangeId={id} initial={exchange} timeZone={timeZone} />
    </div>
  );
}
