import { Suspense } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Skeleton } from "@/components/ui/Skeleton";
import { SkeletonRegion } from "@/components/ui/SkeletonRegion";
import { ExchangeDrawn } from "@/features/exchanges/components/ExchangeDrawn";
import { ExchangeJustStarted } from "@/features/exchanges/components/ExchangeJustStarted";
import { ExchangeMemberView } from "@/features/exchanges/components/ExchangeMemberView";
import { LoadError } from "@/features/exchanges/components/LoadError";
import { NotAvailable } from "@/features/exchanges/components/NotAvailable";
import { EXCHANGE_COPY } from "@/features/exchanges/copy";
import { getMemberExchange, getOrganiserExchange, getRepairStatus } from "@/features/exchanges/queries";
import type { OrganiserRepairStatus } from "@/features/exchanges/types";
import { drawDatePassed } from "@/features/draw/format";
import { getDrawBlockedReason, getDrawSummary, getMyAssignmentState } from "@/features/draw/queries";
import type { DrawBlockReason, DrawSummary, MyAssignment } from "@/features/draw/types";
import { getExclusions } from "@/features/exclusions/queries";
import type { ExclusionsEntry } from "@/features/exclusions/types";
import { RemovedFromExchange } from "@/features/participants/components/RemovedFromExchange";
import { getJoinRequests, getReadiness, getRemovedExchangeName } from "@/features/participants/queries";
import { requireProfile } from "@/lib/auth/session";
import { readViewerTimeZone } from "@/lib/dates/viewer-time-zone";
import { buildInviteUrl } from "@/lib/site-url";

// S14 Exchange detail before the draw (GC-013, GCO-004): the organiser's page (boards Exchange-Detail-started,
// -ostarted, -oattached, -oideas, -copied, -loading, -error, -offline, Exchange-Detail-obefore) and the participant's (Exchange-Detail-before,
// -nolist); S47 Acc-NA-exchange, Acc-NA-removed (GC-029). Back goes to Exchanges (owner decision 2026-11-03: in-app Back goes to the parent
// page). Slice 10 adds the page after the draw (GC-013, GCO-012; boards Exchange-Detail-drawn, -odrawn, Org-Drawn-justexchange):
// the later states arrive with slices 13 to 16.
export default async function ExchangePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = await requireProfile(`/exchanges/${encodeURIComponent(id)}`);
  return (
    <AppShell profile={{ name: profile.displayName }} back={{ label: EXCHANGE_COPY.detail.back, href: "/exchanges" }}>
      <Suspense fallback={<DetailLoading />}>
        <DetailContent id={id} viewerId={profile.id} viewerName={profile.displayName} />
      </Suspense>
    </AppShell>
  );
}

// Board Exchange-Detail-loading: a header block, two rows, another block.
function DetailLoading() {
  return (
    <SkeletonRegion>
      <Skeleton shape="line" text="lg" className="w-2/3" />
      <Skeleton shape="line" text="sm" className="w-1/2" />
      <Skeleton shape="row" />
      <Skeleton shape="row" />
      <Skeleton shape="line" text="sm" className="w-1/2" />
    </SkeletonRegion>
  );
}

async function DetailContent({ id, viewerId, viewerName }: { id: string; viewerId: string; viewerName: string }) {
  const copy = EXCHANGE_COPY.detail;
  let detail;
  let member = null;
  let removedFrom: string | null = null;
  let waitingNames: string[] = [];
  let readiness: Awaited<ReturnType<typeof getReadiness>> | null = null;
  let inviteUrl: string | null = null;
  let exclusions: ExclusionsEntry | null = null;
  let assignment: MyAssignment | null = null;
  let waiting = false;
  let repair: OrganiserRepairStatus | null = null;
  let drawSummary: DrawSummary | null = null;
  let blocked: DrawBlockReason | null = null;
  try {
    detail = await getOrganiserExchange(id, viewerId);
    // WHY only when not the organiser: a member's page has no token and no organiser tools (GC-013, AC-24).
    if (!detail) member = await getMemberExchange(id, viewerId);
    // WHY (owner Q15): only a person the organiser removed gets the name back; everyone else is "not available".
    if (!detail && !member) removedFrom = await getRemovedExchangeName(id);
    // WHY organiser only: the database answers a member with an empty list, and a member's page never asks (AC-42).
    if (detail) waitingNames = (await getJoinRequests(id)).map((r) => r.name);
    // WHY its own catch: readiness is an extra on the page. If it cannot be read the page still loads, without the
    // readiness block and Nudge, rather than showing a load error for the whole exchange.
    if (detail) readiness = await getReadiness(id).catch(() => null);
    // WHY only while pairs can be set or are shown (owner Q5b, Q6): open, joining closed and drawn. WHY its own catch: the
    // count is an extra on the row, so the row shows without it rather than failing the page.
    if (detail && (detail.exchange.state === "open" || detail.exchange.state === "joining_closed" || detail.exchange.state === "drawn")) {
      const pairs = await getExclusions(id).catch(() => null);
      const [only] = pairs ?? [];
      exclusions = {
        count: pairs ? pairs.length : null,
        // WHY the names of a single pair only: the Draw names sheet's note names it (board Org-Draw-default).
        onlyPair: pairs && pairs.length === 1 && only ? { first: only.firstName, second: only.secondName } : null,
      };
    }
    // GCO-011: why the scheduled draw could not run. WHY organiser only, and only once the automatic draw's moment has passed: the
    // reason is organiser-only in the database (owner Q5) and a member's page never asks. WHY its own catch: the card is an
    // extra, so the page loads without it rather than failing.
    if (detail && drawDatePassed(detail.exchange.state, detail.exchange.drawMode)) {
      blocked = await getDrawBlockedReason(id).catch(() => null);
    }
    // GC-013, GC-014: after the draw each giver learns only whether they have an assignment and whether it was revealed,
    // never the name (that is fetched on Reveal). The organiser's own read is a count and a time. WHY the organiser's
    // assignment is read too: an organiser who takes part is a giver, and gets zero rows when they only organise (AC-3).
    const drawn = detail ? detail.exchange.state === "drawn" : member?.state === "drawn";
    if (drawn) {
      // WHY the state and not just the assignment (GC-017, owner Q1): a giver whose person left has none until the organiser repairs it.
      ({ assignment, waiting } = await getMyAssignmentState(id));
      if (detail) drawSummary = await getDrawSummary(id).catch(() => null);
    }
    // GC-017, GCO-007, GCO-011: what the organiser has to repair after someone left. WHY organiser only (the database answers anyone
    // else with nothing), and drawn or past the gift day (the blind assignment). WHY its own catch: the block is an extra, so the page
    // loads without it rather than failing. The answer is a kind, a count and names, never a pair.
    if (detail && (detail.exchange.state === "drawn" || detail.exchange.state === "event_passed")) {
      repair = await getRepairStatus(id).catch(() => null);
    }
    // WHY here: the link is built on the server from SITE_URL and the token, and goes only to the
    // organiser's invite section. A closed exchange has no link worth sharing.
    // WHY also while reopened (GCO-007): the invite link works again until the new join-by.
    if (detail?.exchange.isOpen || detail?.exchange.reopenedUntil) inviteUrl = await buildInviteUrl(detail.inviteToken);
  } catch {
    return <LoadError>{copy.loadError}</LoadError>;
  }

  // S47 / GC-029: a missing, cancelled or someone else's exchange all get this same state, which
  // never names the exchange or confirms it exists. No exchange data is in the page.
  if (!detail && !member) return removedFrom ? <RemovedFromExchange exchangeName={removedFrom} /> : <NotAvailable />;

  const timeZone = await readViewerTimeZone();
  if (member) {
    return member.state === "drawn" ? (
      <ExchangeDrawn role="member" exchange={member} assignment={assignment} waiting={waiting} timeZone={timeZone} />
    ) : (
      <ExchangeMemberView exchange={member} timeZone={timeZone} />
    );
  }
  if (!detail) return <NotAvailable />;
  // WHY event_passed with a repair too (GC-017): "Give them someone…" is needed after the gift day, and its block lives on this page.
  if (detail.exchange.state === "drawn" || (detail.exchange.state === "event_passed" && repair !== null)) {
    return (
      <ExchangeDrawn
        role="organiser"
        exchange={detail.exchange}
        assignment={assignment}
        waiting={waiting}
        summary={drawSummary}
        exclusions={exclusions}
        repair={repair}
        viewerName={viewerName}
        inviteUrl={inviteUrl}
        waitingNames={waitingNames}
        timeZone={timeZone}
      />
    );
  }
  return <ExchangeJustStarted
      exchange={detail.exchange}
      inviteUrl={inviteUrl}
      timeZone={timeZone}
      waitingNames={waitingNames}
      readiness={readiness}
      organiserName={viewerName}
      exclusions={exclusions}
      blocked={blocked}
    />;
}
