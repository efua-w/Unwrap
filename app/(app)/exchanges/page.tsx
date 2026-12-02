import { Envelope, Gift, Plus } from "@phosphor-icons/react/dist/ssr";
import { Suspense } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeading } from "@/components/layout/PageHeading";
import type { ActionCardPlacement } from "@/components/ui/ActionCard";
import { Button } from "@/components/ui/Button";
import { ExchangeTag } from "@/components/ui/ExchangeTag";
import { ListRow } from "@/components/ui/ListRow";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { Skeleton } from "@/components/ui/Skeleton";
import { SkeletonRegion } from "@/components/ui/SkeletonRegion";
import { ExchangeBlock } from "@/features/exchanges/components/ExchangeBlock";
import { RepairBlock } from "@/features/exchanges/components/RepairBlock";
import { CHANGED_COPY } from "@/features/exchanges/repair-copy";
import { LoadError } from "@/features/exchanges/components/LoadError";
import { EXCHANGE_COPY } from "@/features/exchanges/copy";
import { CANCELLED_COPY } from "@/features/exchanges/finish-copy";
import { getExchangeStates, getRepairStatus, listMyExchanges } from "@/features/exchanges/queries";
import type { ExchangeListItem, OrganiserRepairStatus } from "@/features/exchanges/types";
import type { MyPendingRequest } from "@/features/participants/types";
import { peopleIn, joinedToday } from "@/features/exchanges/people";
import { lastJoinDay } from "@/features/exchanges/timeline";
import { firstName } from "@/features/joining/copy";
import { JoinRequestBlock } from "@/features/participants/components/JoinRequestBlock";
import { getJoinRequests, listMyPendingRequests } from "@/features/participants/queries";
import { DRAW_COPY } from "@/features/draw/copy";
import { drawDatePassed } from "@/features/draw/format";
import { cardKey } from "@/features/draw/card-dismiss";
import { CardReset } from "@/features/draw/components/CardDismiss";
import { DismissibleActionCard } from "@/features/draw/components/DismissibleActionCard";
import { DismissRequestButton } from "@/features/draw/components/DismissRequestButton";
import { getMyAssignment } from "@/features/draw/queries";
import { HowItWorks } from "@/features/onboarding/HowItWorks";
import { requireProfile } from "@/lib/auth/session";
import { formatDay, formatYmdDay, formatYmdDayYear } from "@/lib/dates/format";
import { readViewerTimeZone } from "@/lib/dates/viewer-time-zone";

type SearchParams = Promise<{ view?: string | string[] }>;

// S08 Exchanges (GC-008). Boards: Exchanges-first, -started, -active, -joined, -pastempty, -loading, -error,
// -offline (m and d). Slices 4 to 6: exchanges the person organises or has joined, the organiser's request
// blocks and the asker's pending rows. Slice 10 adds the drawn row line, the reveal ActionCard and the closed-request row
// with Dismiss (GC-006, owner Q4 and Q5, 2026-11-22).
export default async function ExchangesPage({ searchParams }: { searchParams: SearchParams }) {
  const { view } = await searchParams;
  const past = view === "past";
  const profile = await requireProfile(past ? "/exchanges?view=past" : "/exchanges");
  return (
    <AppShell profile={{ name: profile.displayName }} top="heading">
      {/* WHY no cap here: the reveal banner is as wide as the content area, so each part below caps itself at the reading column (boards Exchanges-active, d). */}
      <div className="flex flex-col gap-24">
        <div className="md:max-w-reading-max">
          <PageHeading profile={{ name: profile.displayName }}>{EXCHANGE_COPY.list.title}</PageHeading>
        </div>
        <Suspense fallback={<ExchangesLoading />}>
          <ExchangesContent viewerId={profile.id} viewerName={profile.displayName} past={past} />
        </Suspense>
      </div>
    </AppShell>
  );
}

const COLUMN = "flex flex-col gap-24 md:max-w-reading-max";

function Tabs({ past }: { past: boolean }) {
  const copy = EXCHANGE_COPY.list;
  return (
    <SegmentedTabs
      kind="links"
      label={copy.tabsLabel}
      items={[
        { label: copy.active, href: "/exchanges", current: !past },
        { label: copy.past, href: "/exchanges?view=past", current: past },
      ]}
    />
  );
}

// Board Exchanges-loading: rows stand in for the list.
function ExchangesLoading() {
  return (
    <div className={COLUMN}>
      <SkeletonRegion>
        <Skeleton shape="row" />
        <Skeleton shape="row" />
        <Skeleton shape="row" />
      </SkeletonRegion>
    </div>
  );
}

// GC-008: one written sentence per row (boards Exchanges-joined, Exchanges-active). "Names are drawn {date}."
// names the draw day in the viewer's zone; the organiser-draws variants are pending copy. Before the draw
// there are no readiness counts (slice 8), so an organiser's row says how many people are in.
function rowSub(item: ExchangeListItem, timeZone: string, state: string | undefined): string {
  const copy = EXCHANGE_COPY.list;
  // Board Exchanges-past (slice 12, GCO-015): an exchange that closed by itself or was completed. Slice 15 (GCO-013, Q5): a cancelled one says who
  // cancelled it. WHY not the board's reason sentence: no reason is stored.
  if (item.isPast) {
    if (item.cancelled) return item.cancelledByFirst ? CANCELLED_COPY.pastRow(item.cancelledByFirst) : CANCELLED_COPY.pastRowUnknown;
    return copy.rowComplete(formatYmdDayYear(item.giftDay) ?? "");
  }
  // Board Exchanges-active: "Names are drawn. Gifts on Sat 19 Dec." once names are drawn.
  if (state === "drawn") return DRAW_COPY.rowDrawn(formatYmdDay(item.giftDay) ?? "");
  // WHY no day once the automatic draw's moment has passed (Q6, slice 12): it would name a day behind us, and a member must not
  // learn that the draw failed. Same rule as the exchange page, from the public state and mode only.
  const when = drawDatePassed(state ?? "", item.drawMode)
    ? ""
    : item.drawMode === "at_join_by" && item.drawAt
      ? copy.rowNamesDrawn(formatDay(new Date(item.drawAt), timeZone))
      : item.isOrganiser
        ? copy.rowNamesDrawnManualOrganiser
        : copy.rowNamesDrawnManualMember;
  if (!item.isOrganiser) {
    const line = joinedToday(item.joinedAt, new Date(), timeZone) ? copy.rowJoinedToday(when) : copy.rowJoined(when);
    return line.trim();
  }
  const others = item.peopleCount - 1;
  if (others <= 0) return item.takingPart ? copy.rowOnlyYouTaking : copy.rowOnlyYouOrganising;
  const n = peopleIn(item.takingPart, item.peopleCount);
  return (item.takingPart ? copy.rowCreated(n, when) : copy.rowJustOrganisingPeople(n, when)).trim();
}

async function ExchangesContent({ viewerId, viewerName, past }: { viewerId: string; viewerName: string; past: boolean }) {
  const copy = EXCHANGE_COPY.list;
  let items: ExchangeListItem[];
  let myRequests: MyPendingRequest[];
  let waiting: Map<string, string[]>;
  try {
    [items, myRequests] = await Promise.all([listMyExchanges(viewerId), past ? [] : listMyPendingRequests()]);
    // WHY organiser's active exchanges only (GCO-006): the database gives anyone else an empty list, and a past
    // exchange has nothing left to decide.
    const organised = past ? [] : items.filter((item) => item.isOrganiser && !item.isPast);
    const lists = await Promise.all(organised.map((item) => getJoinRequests(item.id)));
    waiting = new Map(organised.map((item, i) => [item.id, (lists[i] ?? []).map((r) => r.name)]));
  } catch {
    return (
      <div className={COLUMN}>
        <Tabs past={past} />
        <LoadError>{copy.loadError}</LoadError>
      </div>
    );
  }

  // Board Exchanges-first: no tabs until there is something to switch between.
  // WHY pending requests count as content (Q17): a person whose only exchange is a request is not a first-timer.
  if (items.length === 0 && myRequests.length === 0 && !past) {
    return (
      <div className={COLUMN}>
        <HowItWorks headingId="how">
          <Button href="/exchanges/new" icon={Plus} fullWidth>
            {copy.start}
          </Button>
        </HowItWorks>
        <p className="text-body-sm-regular text-text-muted">{copy.inviteHelp}</p>
      </div>
    );
  }

  const shown = items.filter((item) => item.isPast === past);
  if (past && shown.length === 0) {
    return (
      <div className={COLUMN}>
        <Tabs past={past} />
        <p className="py-16 text-body-sm-regular text-text-muted">{copy.pastEmpty}</p>
      </div>
    );
  }

  // GC-008, GC-013: which exchanges are drawn, and the first one whose giver has not revealed yet gets the ActionCard. WHY an
  // assignment read per drawn exchange and not a list: each is the caller's own row (id and flag, no name), and a read that
  // fails only loses the card, never the list.
  const states = past ? new Map<string, string>() : await getExchangeStates(shown.map((item) => item.id));
  const isDrawn = (item: ExchangeListItem) => states.get(item.id) === "drawn";
  const drawnTaking = past ? [] : shown.filter((item) => isDrawn(item) && item.takingPart);
  const assignments = await Promise.all(drawnTaking.map((item) => getMyAssignment(item.id).catch(() => null)));
  const unrevealed = drawnTaking.find((_, i) => assignments[i] && !assignments[i].revealed);

  // GC-017, GCO-007, GCO-011 (owner Q10): the organiser's repair blocks, on the rows as on the exchange page. WHY organiser's drawn or
  // past-the-gift-day exchanges only, and a read each: the status is the database's and the database answers anyone else with
  // nothing. WHY its own catch: a block is an extra, so a failed read only loses the block, never the list. "reopened" has no
  // block (the exchange page carries the banner). The answer is a kind, a count and names, never a pair.
  const repairable = past
    ? []
    : shown.filter((item) => item.isOrganiser && !item.isPast && (states.get(item.id) === "drawn" || states.get(item.id) === "event_passed"));
  const repairs = await Promise.all(repairable.map((item) => getRepairStatus(item.id).catch(() => null)));
  const repairItems = repairable.flatMap((item, i) => {
    const status = repairs[i];
    return status && status.kind !== "reopened" ? [{ item, status }] : [];
  });

  // Dates in the viewer's own zone (product rules).
  const timeZone = await readViewerTimeZone();
  // GCO-006 / Q17: an exchange with people waiting leads with its request block, and that wins over "Only you
  // so far" for the same exchange. GCO-004 B: the newest exchange where the organiser is still the only one in
  // leads with its invite link. At most two blocks (story GC-008), requests first.
  const requestItems = shown.filter((item) => (waiting.get(item.id)?.length ?? 0) > 0);
  const now = new Date();
  // WHY the join-by check: once joining has closed nobody can use the link, so the block would ask for
  // something impossible. Hidden, not replaced; the exchange page shows "Joining has closed" (owner
  // request 2026-11-15, GCO-004).
  const aloneItem = past
    ? undefined
    : shown.find(
        (item) => item.isOrganiser && item.peopleCount === 1 && !requestItems.includes(item) && new Date(item.joinByAt) > now,
      );
  const blocks: Array<
    | { kind: "repair"; item: ExchangeListItem; status: OrganiserRepairStatus }
    | { kind: "requests" | "alone"; item: ExchangeListItem; status?: undefined }
  > = [
    // WHY repairs first: someone is waiting for a person (GC-017), which is more urgent than a request or an invite.
    ...repairItems.map(({ item, status }) => ({ kind: "repair" as const, item, status })),
    ...requestItems.map((item) => ({ kind: "requests" as const, item })),
    ...(aloneItem ? [{ kind: "alone" as const, item: aloneItem }] : []),
  ].slice(0, 2);
  const pendingRequests = myRequests.filter((r) => r.status === "pending");
  const closedRequests = myRequests.filter((r) => r.status === "closed");
  // WHY two placements: a banner first and a tray last, so the focus order matches what is on screen at each size (WCAG 2.4.3).
  // WHY the assignment id: the same key as the exchange page's card, so one Dismiss hides it on both pages, and a new assignment brings it back.
  const unrevealedAssignment = unrevealed ? assignments[drawnTaking.indexOf(unrevealed)] : null;
  const card = (placement: ActionCardPlacement) =>
    unrevealed && unrevealedAssignment ? (
      <DismissibleActionCard
        cardKey={cardKey("reveal", unrevealedAssignment.assignmentId)}
        label={DRAW_COPY.needsYou}
        placement={placement}
        icon={Gift}
        // WHY (GC-014): a changed person gets the changed card, which names nobody.
        title={unrevealedAssignment.personChanged ? CHANGED_COPY.cardTitle : DRAW_COPY.rowCardTitle(unrevealed.name)}
        sub={unrevealedAssignment.personChanged ? CHANGED_COPY.cardSub : DRAW_COPY.rowCardSub}
        action={
          <Button variant="brand" icon={Envelope} href={`/exchanges/${unrevealed.id}/reveal`} fullWidth className="md:w-auto">
            {DRAW_COPY.reveal}
          </Button>
        }
      />
    ) : null;
  return (
    <>
      {card("banner")}
      {/* WHY: a revealed assignment's card is gone, so an old Dismiss must not hide a later card for it. */}
      {assignments.map((a) => (a && a.revealed ? <CardReset key={a.assignmentId} cardKey={cardKey("reveal", a.assignmentId)} /> : null))}
      <div className={COLUMN}>
        <Tabs past={past} />
        {blocks.map(({ kind, item, status }) =>
          kind === "repair" && status ? (
            <RepairBlock
              key={`repair-${item.id}`}
              exchangeId={item.id}
              exchangeName={item.name}
              status={status}
              viewerName={viewerName}
              takingPart={item.takingPart}
              timeZone={timeZone}
              exchange={{ name: item.name, tint: item.tint }}
            />
          ) : kind === "alone" ? (
            <ExchangeBlock key={`alone-${item.id}`} item={item} timeZone={timeZone} />
          ) : (
            <JoinRequestBlock
              key={`requests-${item.id}`}
              exchangeId={item.id}
              names={waiting.get(item.id) ?? []}
              lastJoinDay={lastJoinDay(item, timeZone)}
              // WHY the join-by instant: the list has no status, and joining is open exactly until it.
              joiningOpen={new Date(item.joinByAt) > now}
              exchange={{ name: item.name, tint: item.tint }}
            />
          ),
        )}
        <ul aria-label={copy.title} className="flex flex-col">
          {shown.map((item, index) => (
            <ListRow
              key={item.id}
              href={`/exchanges/${item.id}`}
              leading={<ExchangeTag name={item.name} tint={item.tint} />}
              title={item.name}
              sub={rowSub(item, timeZone, states.get(item.id))}
              divider={index > 0}
            />
          ))}
          {/* GC-008 Q7: requests still waiting. Not links: there is nothing to open until the organiser decides. */}
          {pendingRequests.map((request, index) => (
            <ListRow
              key={request.requestId}
              leading={<ExchangeTag name={request.exchangeName} tint={request.exchangeTint} />}
              title={request.exchangeName}
              sub={copy.rowRequestSent(firstName(request.organiserName))}
              divider={shown.length + index > 0}
            />
          ))}
          {/* GC-006 (owner Q5): the draw closed these. Dismiss is a sibling target of the row, never inside it. */}
          {closedRequests.map((request, index) => (
            <ListRow
              key={request.requestId}
              leading={<ExchangeTag name={request.exchangeName} tint={request.exchangeTint} />}
              title={request.exchangeName}
              sub={DRAW_COPY.closedRequest(firstName(request.organiserName))}
              action={<DismissRequestButton requestId={request.requestId} exchangeName={request.exchangeName} />}
              divider={shown.length + pendingRequests.length + index > 0}
            />
          ))}
        </ul>
        {past ? null : (
          <div>
            {/* GC-008: primary, unless an organiser block above already shows a primary button. */}
            <Button href="/exchanges/new" icon={Plus} variant={blocks.length > 0 ? "secondary" : "primary"} fullWidth className="md:w-auto">
              {copy.start}
            </Button>
          </div>
        )}
        {card("tray")}
      </div>
    </>
  );
}
