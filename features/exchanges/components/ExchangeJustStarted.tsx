import { firstName } from "@/features/joining/copy";
import { LocalDateTime } from "@/components/ui/LocalDateTime";
import { Timeline } from "@/components/ui/Timeline";
import { formatDay, formatTime, zoneShortName } from "@/lib/dates/format";
import { budgetLabel } from "@/lib/money/budget";
import { EXCHANGE_COPY } from "../copy";
import { peopleIn } from "../people";
import { lastJoinDay, timelineSteps } from "../timeline";
import type { HandOverCandidate, OrganiserExchange } from "../types";
import { JoinRequestBlock } from "@/features/participants/components/JoinRequestBlock";
import { ReadinessBlock } from "@/features/participants/components/ReadinessBlock";
import { NUDGE_COPY } from "@/features/participants/copy";
import { summariseReadiness } from "@/features/participants/readiness";
import type { ReadinessRow } from "@/features/participants/types";
import type { ExclusionsEntry } from "@/features/exclusions/types";
import { cx } from "@/components/ui/cx";
import { DRAW_COPY } from "@/features/draw/copy";
import { drawDatePassed, peopleStillNeeded } from "@/features/draw/format";
import type { DrawBlockReason } from "@/features/draw/types";
import { DrawBlockedCard } from "./DrawBlockedCard";
import { ExchangeDetailHeader } from "./ExchangeDetailHeader";
import { InviteSection } from "./InviteSection";
import { JoiningClosedCard } from "./JoiningClosedCard";
import { NeverDrawnBlock } from "./NeverDrawnBlock";
import { OrganiserTools } from "./OrganiserTools";
import { PeopleSection } from "./PeopleSection";
import { YourPart } from "./YourPart";

type Props = {
  exchange: OrganiserExchange;
  /** Null once joining has closed: there is nothing left to share. Organiser-only (GCO-004). */
  inviteUrl: string | null;
  /** The viewer's own zone. */
  timeZone: string;
  /** Names of people waiting to be let in, oldest first. Organiser-only (GCO-007). */
  waitingNames: readonly string[];
  /** Who is taking part and whose wishlist is in. Organiser-only (GCO-006). Null when it could not be read: the page then shows what it showed before readiness. */
  readiness: readonly ReadinessRow[] | null;
  /** The organiser's own display name, for the nudge preview. */
  organiserName: string;
  /** Null when pairs cannot be set any more: no Exclusions row (GCO-009). Organiser-only. */
  exclusions: ExclusionsEntry | null;
  /** Why the scheduled draw could not run, from the organiser-only function. Null when it is not blocked (GCO-011). */
  blocked: DrawBlockReason | null;
  /** The people who can take over, names only (GCO-014, owner C1). */
  handOverCandidates: readonly HandOverCandidate[];
  /** The event date has passed and names were never drawn (GCO-015 Edge 2, owner Q13). Organiser only. */
  neverDrawn: boolean;
};

// S14 Exchange-Detail-started (GC-013, GCO-004) with the owner's decisions of 2026-11-09: header
// "Only you so far.", no separate Dates section, no note, the time zone line under "What happens
// next", and no control whose feature is not built yet (Invite by email, Edit, Draw, Cancel). Slice 5
// adds Your part (S49 row), People and Organiser tools > Invite people (boards Exchange-Detail-oattached,
// -oideas, -ostarted, Org-People-default; owner Q14).
export function ExchangeJustStarted({ exchange, inviteUrl, timeZone, waitingNames, readiness, organiserName, exclusions, blocked, handOverCandidates, neverDrawn }: Props) {
  const copy = EXCHANGE_COPY.detail;
  const budget = budgetLabel(exchange.budget);
  // WHY others, not the count: "alone" is about people other than the viewer, who may only be organising.
  const others = exchange.people.filter((p) => !p.isMe);
  const alone = others.length === 0;
  // WHY no day once the automatic draw's moment has passed (GCO-011, owner B1): "names are drawn on {day}" and "or we draw them on
  // {day}" would name a day that is behind us, and nothing retries until slice 13. A manual draw still works.
  const datePassed = drawDatePassed(exchange.state, exchange.drawMode);
  const drawDay =
    exchange.drawMode === "at_join_by" && exchange.drawAt && !datePassed ? formatDay(new Date(exchange.drawAt), timeZone) : null;
  // WHY only while people can still be managed: nudging is for before the draw (GCO-008). The database refuses it after.
  const summary = readiness && exchange.canManagePeople ? summariseReadiness(readiness) : null;
  const nudge = NUDGE_COPY;
  // Boards Exchange-Detail-obefore and -ojust: the header leads with readiness once someone else is in.
  const headerLine = neverDrawn
    ? alone
      ? copy.onlyYou
      : EXCHANGE_COPY.list.rowPeople(peopleIn(exchange.takingPart, exchange.peopleCount))
    : blocked
    ? DRAW_COPY.blocked.status
    : summary && !alone
      ? `${exchange.takingPart ? nudge.headerWishlists(summary.inCount, summary.total) : nudge.headerPeople(summary.total)} ${
          drawDay ? nudge.headerDrawOn(drawDay) : nudge.headerDrawManual
        }`
      : alone
        ? copy.onlyYou
        : EXCHANGE_COPY.list.rowPeople(peopleIn(exchange.takingPart, exchange.peopleCount));
  // WHY not while blocked: the card above is what needs the organiser, and a nudge before a draw that cannot run helps no one.
  // WHY not without a budget (owner decision 2026-12-14): this card exists only to offer the Nudge action, which is
  // removed for a no-budget exchange, so no dedicated readiness/Nudge card shows at all.
  const showReadiness = summary !== null && summary.missing.length > 0 && blocked === null && !neverDrawn && budget !== null;
  // GCO-011 the Draw names now… row (board Exchange-Detail-obefore): while people can still be managed, which is exactly
  // when names can still be drawn (open or joining closed). WHY the sub: the board's line for an automatic draw, the
  // "Needs 3 people" line below three (Org-Draw-few, -fewtwo), and a pending line for "When I choose".
  const peopleTakingPart = peopleIn(exchange.takingPart, exchange.peopleCount);
  // WHY no draw row once the event date has passed with no draw (GCO-015 Edge 2): the way forward is a new event date, then the draw runs.
  const draw = exchange.canManagePeople && !neverDrawn
    ? {
        sub:
          peopleTakingPart < 3
            ? DRAW_COPY.rowSubFew(peopleStillNeeded(peopleTakingPart))
            : drawDay && exchange.drawAt
              ? DRAW_COPY.rowSubAuto(drawDay, formatTime(new Date(exchange.drawAt), timeZone))
              : DRAW_COPY.rowSubManual,
        sheet: {
          exchangeId: exchange.id,
          exchangeName: exchange.name,
          peopleIn: peopleTakingPart,
          takingPart: exchange.takingPart,
          otherNames: others.map((p) => firstName(p.name)),
          wishlists: summary ? { inCount: summary.inCount, missingNames: summary.missing.map((m) => firstName(m.name)) } : null,
          exclusions:
            exclusions && exclusions.count !== null ? { count: exclusions.count, onlyPair: exclusions.onlyPair } : null,
          lastJoinDay: exchange.isOpen ? lastJoinDay(exchange, timeZone) : null,
        },
      }
    : null;
  const showRequests = waitingNames.length > 0 && !neverDrawn;
  return (
    <div className="flex flex-col gap-32 md:max-w-reading-max">
      <ExchangeDetailHeader name={exchange.name} tint={exchange.tint}>
        <p className="text-body-base-regular text-text-default">{headerLine}</p>
        <p className="text-body-sm-regular text-text-muted">
          Created by you on <LocalDateTime value={exchange.createdAt} timeZone={timeZone} />
          {budget !== null ? <> · {copy.spends(budget)}</> : null}
        </p>
      </ExchangeDetailHeader>

      {/* GCO-015 Edge 2: what needs the organiser now comes first. */}
      {neverDrawn ? <NeverDrawnBlock exchangeId={exchange.id} /> : null}

      {/* WHY first (owner Q17): a person waiting is the thing that needs the organiser now, ahead of the invite
          link or the closed card. Readiness sits beside it on desktop (board Exchange-Detail-obefore-d). */}
      {showRequests || showReadiness ? (
        <div className={cx("flex flex-col gap-32", showRequests && showReadiness && "md:grid md:grid-cols-2 md:items-stretch")}>
          {showRequests ? (
            <JoinRequestBlock
              exchangeId={exchange.id}
              names={waitingNames}
              lastJoinDay={lastJoinDay(exchange, timeZone)}
              joiningOpen={exchange.isOpen}
            />
          ) : null}
          {showReadiness ? (
            <ReadinessBlock
              exchangeId={exchange.id}
              exchangeName={exchange.name}
              organiserFirst={firstName(organiserName)}
              drawDay={drawDay}
              inNames={summary.inNames}
              inCount={summary.inCount}
              total={summary.total}
              missingNames={summary.missing.map((m) => m.name)}
              targets={summary.targets}
            />
          ) : null}
        </div>
      ) : null}

      {blocked ? <DrawBlockedCard exchangeId={exchange.id} reason={blocked} peopleIn={peopleTakingPart} /> : null}

      {inviteUrl ? (
        <InviteSection exchangeName={exchange.name} lastJoinDay={lastJoinDay(exchange, timeZone)} inviteUrl={inviteUrl} />
      ) : !exchange.isOpen && !blocked && !neverDrawn ? (
        // WHY lowest priority (owner, 2026-11-14): this card shows only when no other card applies. Slice 10's
        // draw and readiness cards take this slot first; add them above this branch.
        <JoiningClosedCard exchangeId={exchange.id} />
      ) : null}

      {neverDrawn ? null : (
        <section aria-labelledby="next-heading" className="flex flex-col gap-20 rounded-2xl bg-surface-subtle p-24">
          <h2 id="next-heading" className="text-heading-4">
            {copy.nextTitle}
          </h2>
          <Timeline steps={timelineSteps(exchange, timeZone, blocked !== null)} />
          {/* WHY the zone at join-by: the gift day has no time, so join-by and draw are the only times shown. */}
          <p className="text-body-sm-regular text-text-muted">{copy.zoneLine(zoneShortName(new Date(exchange.joinByAt), timeZone))}</p>
        </section>
      )}

      {exchange.myList ? (
        <YourPart mode="organiser" exchangeId={exchange.id} list={exchange.myList} drawDay={drawDay} />
      ) : (
        <section aria-labelledby="part-heading" className="flex flex-col gap-8">
          <h2 id="part-heading" className="text-heading-4">
            {copy.yourPart}
          </h2>
          <p className="text-body-base-regular text-text-secondary">{copy.justOrganising}</p>
        </section>
      )}

      <PeopleSection
        people={exchange.takingPart ? exchange.people : others}
        alone={alone}
        count={peopleIn(exchange.takingPart, exchange.peopleCount)}
        seeAllHref={`/exchanges/${exchange.id}/participants`}
      />

      {/* WHY always rendered for the organiser: Edit details is always available (GCO-010, slice 13 Q9). */}
      <OrganiserTools
        exchangeId={exchange.id}
        exchangeName={exchange.name}
        lastJoinDay={lastJoinDay(exchange, timeZone)}
        inviteUrl={inviteUrl}
        approvalRequired={exchange.approvalRequired}
        waitingNames={waitingNames}
        exclusions={exclusions}
        draw={draw}
        editHref={`/exchanges/${exchange.id}/edit`}
        handOverCandidates={handOverCandidates}
        takingPart={exchange.takingPart}
        cancel={{ drawn: false, alone }}
      />
    </div>
  );
}
