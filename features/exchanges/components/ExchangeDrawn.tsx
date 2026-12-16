import { CaretRight, Envelope, Gift } from "@phosphor-icons/react/dist/ssr";
import { Button } from "@/components/ui/Button";
import type { ActionCardPlacement } from "@/components/ui/ActionCard";
import { Icon } from "@/components/ui/Icon";
import { ListRow } from "@/components/ui/ListRow";
import { cardKey } from "@/features/draw/card-dismiss";
import { CardReset } from "@/features/draw/components/CardDismiss";
import { DismissibleActionCard } from "@/features/draw/components/DismissibleActionCard";
import { DRAW_COPY } from "@/features/draw/copy";
import { RecipientNameProvider } from "@/features/draw/components/RecipientName";
import { RecipientRow } from "@/features/draw/components/RecipientRow";
import type { DrawSummary, MyAssignment } from "@/features/draw/types";
import { drawnListSubline, overBudgetTag } from "@/features/exchange-list/copy";
import type { ExclusionsEntry } from "@/features/exclusions/types";
import { DetailRows } from "@/features/joining/components/DetailRows";
import { RevealedCard } from "@/features/gifting/components/RevealedCard";
import { firstName } from "@/features/joining/copy";
import { formatDay, formatDayTime, formatYmdDay, zoneShortName } from "@/lib/dates/format";
import { budgetLabel } from "@/lib/money/budget";
import { EXCHANGE_COPY, withSpendsLine } from "../copy";
import { peopleIn } from "../people";
import { COMPLETE_COPY } from "../finish-copy";
import type { HandOverCandidate, MemberExchange, OrganiserExchange, OrganiserRepairStatus, OwnListSummary } from "../types";
import { CHANGED_COPY, REOPEN_COPY } from "../repair-copy";
import { closesByItselfDay } from "../closes";
import { lastJoinDay } from "../timeline";
import { CompleteCard } from "./CompleteCard";
import { ExchangeDetailHeader } from "./ExchangeDetailHeader";
import { LeaveSheet } from "./LeaveSheet";
import { OrganiserTools } from "./OrganiserTools";
import { PeopleSection } from "./PeopleSection";
import { RepairBlock } from "./RepairBlock";

type Props = {
  assignment: MyAssignment | null;
  /** The giver lost their person and waits for the organiser's repair (GC-017, owner Q1). Never who. */
  waiting?: boolean;
  timeZone: string;
} & (
  | {
      role: "organiser";
      exchange: OrganiserExchange;
      summary: DrawSummary | null;
      exclusions: ExclusionsEntry | null;
      /** What needs repairing, from get_repair_status. A kind, a count and the leavers' names: never a pair (GC-017, GCO-011). */
      repair: OrganiserRepairStatus | null;
      viewerName: string;
      /** Built on the server; only while joining is reopened (GCO-007). */
      inviteUrl: string | null;
      waitingNames: readonly string[];
      /** The people who can take over, names only (GCO-014, owner C1). */
      handOverCandidates: readonly HandOverCandidate[];
    }
  | { role: "member"; exchange: MemberExchange }
);

// S14 Exchange detail after the draw (GC-013, GCO-012; boards Exchange-Detail-odrawn, -drawn, -revealed, -hidden,
// Org-Drawn-justexchange). One view for the three people it serves: a participant, an organiser who takes part, and an
// organiser who only organises. WHY one: the sections are the same and must not drift (Dates, People, the note).
// WHY the organiser's view has a "Names drawn" section and no pair of any kind: it knows a count and a time, and the
// props have no field for more (pair secrecy). WHY Organiser tools shows Exclusions and Edit details (GCO-010, slice 13 Q9):
// Slice 15 adds Hand over organising… and Cancel exchange…, and the "Mark as complete" card once the gift day has ended. The ActionCard is the reveal
// prompt until the giver has revealed once, then the "You're buying for {first}." card (slice 11, GC-015; not dismissible, owner B1).
// WHY the person's name is read by RecipientNameProvider and not here: it must never be in the server-rendered page.
export function ExchangeDrawn(props: Props) {
  const { assignment, timeZone } = props;
  const waiting = props.waiting === true && assignment === null;
  const copy = EXCHANGE_COPY.detail;
  const e = props.exchange;
  const organiser = props.role === "organiser";
  const takingPart = organiser ? props.exchange.takingPart : true;
  const gift = formatYmdDay(e.giftDay) ?? "";
  const list: OwnListSummary | null = e.myList;
  const summary = organiser ? props.summary : null;
  // GCO-015: the gift day has ended but the exchange is not complete yet. The organiser can mark it complete, a member is told when it closes.
  const passed = e.state === "event_passed";
  const closes = closesByItselfDay(e.giftDay);

  const budget = budgetLabel(e.budget);
  const second = withSpendsLine(
    organiser ? (takingPart ? DRAW_COPY.organiserTakingPart : DRAW_COPY.justOrganisingLine) : copy.organisedBy(props.exchange.organiserName),
    budget === null ? null : copy.spends(budget),
  );
  const people = organiser ? (takingPart ? props.exchange.people : props.exchange.people.filter((p) => !p.isMe)) : props.exchange.people;
  const count = organiser ? peopleIn(takingPart, props.exchange.peopleCount) : props.exchange.people.length;

  const dateRows = [
    { label: copy.joinByLabel, value: formatDayTime(new Date(e.joinByAt), timeZone) },
    // WHY organiser only: the draw moment is read from the organiser's own summary, and no function gives it to a member.
    ...(summary ? [{ label: copy.namesDrawnLabel, value: formatDayTime(new Date(summary.drawnAt), timeZone) }] : []),
    // WHY only for an automatic draw (GCO-007, owner Q8): "When I choose" exchanges are drawn again by hand, so no moment is promised.
    ...(e.reopenedUntil && e.drawMode === "at_join_by" ? [{ label: REOPEN_COPY.datesRow, value: formatDayTime(new Date(e.reopenedUntil), timeZone) }] : []),
    { label: copy.giftsLabel, value: gift },
  ];

  // WHY two placements: a banner first and a tray last, so the focus order matches what is on screen at each size (WCAG 2.4.3).
  // WHY the assignment id: a replaced assignment is a new card (GC-014). The id is the caller's own, already on this page.
  const key = assignment ? cardKey("reveal", assignment.assignmentId) : null;
  const card = (placement: ActionCardPlacement) =>
    assignment && assignment.revealed ? (
      <RevealedCard exchangeId={e.id} assignmentId={assignment.assignmentId} placement={placement} spend={budget} giftDay={gift} />
    ) : assignment && key ? (
      <DismissibleActionCard
        cardKey={key}
        label={DRAW_COPY.needsYou}
        placement={placement}
        icon={Gift}
        // WHY (GC-014, board Exchange-Detail-changed-m): a changed person gets its own card, which names nobody.
        title={assignment.personChanged ? CHANGED_COPY.cardTitle : DRAW_COPY.cardTitle(e.name)}
        sub={assignment.personChanged ? CHANGED_COPY.cardSub : DRAW_COPY.cardSub}
        action={
          <Button variant="brand" icon={Envelope} href={`/exchanges/${e.id}/reveal`} fullWidth className="md:w-auto">
            {DRAW_COPY.reveal}
          </Button>
        }
      />
    ) : null;

  const page = (
    <div className="flex flex-col gap-32">
      {/* WHY the banner sits outside the reading column: boards S14 make it the width of the content area (1040 at 1440), while the page below it reads in a 640 column. */}
      {card("banner")}
      {/* GC-017, GCO-011: the organiser's repair block, if someone left. WHY the same card as on Exchanges (owner Q10). */}
      {organiser && props.repair ? (
        <div className="md:max-w-reading-max">
          <RepairBlock
            exchangeId={e.id}
            exchangeName={e.name}
            status={props.repair}
            viewerName={props.viewerName}
            takingPart={takingPart}
            timeZone={timeZone}
          />
        </div>
      ) : null}
      {/* GCO-015 (board Exchange-Detail-ocomplete): once the gift day has ended, the organiser can mark it complete. */}
      {organiser && passed ? (
        <div className="md:max-w-reading-max">
          <CompleteCard exchangeId={e.id} exchangeName={e.name} giftDayText={gift} closesText={closes} />
        </div>
      ) : null}
      {/* WHY: once revealed the card's condition is gone, so an old Dismiss must not hide a later one. */}
      {assignment && key && assignment.revealed ? <CardReset cardKey={key} /> : null}
      <div className="flex flex-col gap-32 md:max-w-reading-max">
        <ExchangeDetailHeader name={e.name} tint={e.tint}>
          <p className="text-body-base-regular text-text-default">{DRAW_COPY.headerDrawn(gift)}</p>
          <p className="text-body-sm-regular text-text-muted">{second}</p>
        </ExchangeDetailHeader>

        {/* GCO-007, GC-013: joining is open again. WHY the date is in the viewer's zone. */}
        {e.reopenedUntil ? (
          <p className="text-body-base-regular text-text-secondary">
            {organiser
              ? REOPEN_COPY.banner(formatDay(new Date(e.reopenedUntil), timeZone))
              : REOPEN_COPY.memberLine(formatDay(new Date(e.reopenedUntil), timeZone))}
          </p>
        ) : null}

        {/* GCO-015 (board Exchange-Detail-passed): a member is told the exchange closes by itself, and may still open their person's wishlist. */}
        {!organiser && passed ? (
          <section aria-labelledby="passed-heading" className="flex flex-col gap-8">
            <h2 id="passed-heading" className="text-heading-4">
              {COMPLETE_COPY.passedTitle(gift)}
            </h2>
            <p className="text-body-base-regular text-text-secondary">{COMPLETE_COPY.passedBody(closes)}</p>
          </section>
        ) : null}

        {summary ? (
          <section aria-labelledby="drawn-heading" className="flex flex-col gap-8">
            <h2 id="drawn-heading" className="text-heading-4">
              {DRAW_COPY.drawnSection}
            </h2>
            <p className="text-body-base-regular text-text-secondary">{DRAW_COPY.drawnSentence(summary.told, summary.peopleCount)}</p>
          </section>
        ) : null}

        <section aria-labelledby="part-heading" className="flex flex-col gap-4">
          <h2 id="part-heading" className="text-heading-4">
            {copy.yourPart}
          </h2>
          {takingPart && list ? (
            <ul>
              {/* GC-010: after the draw the row opens the list page, where a list is attached when nothing is, or removed. */}
              <ListRow
                title={copy.yourListTitle}
                sub={drawnListSubline(list)}
                href={`/exchanges/${e.id}/${organiser ? "my-list" : "list"}`}
                meta={<Icon icon={CaretRight} className="text-text-muted" />}
                underTag={overBudgetTag(list.overBudgetCount)}
              />
              {assignment ? (
                <RecipientRow
                  exchangeId={e.id}
                  assignmentId={assignment.assignmentId}
                  revealedBefore={assignment.revealed}
                  personChanged={assignment.personChanged}
                />
              ) : waiting ? (
                // WHY not a link and no name (GC-017, owner Q1): there is nothing to reveal until the organiser repairs the pairs.
                <ListRow title={DRAW_COPY.buyingTitle} sub={CHANGED_COPY.waitingRowSub} divider />
              ) : null}
            </ul>
          ) : (
            <p className="text-body-base-regular text-text-secondary">{DRAW_COPY.justOrganisingBody}</p>
          )}
        </section>

        <section aria-labelledby="dates-heading" className="flex flex-col gap-4">
          <h2 id="dates-heading" className="text-heading-4">
            {copy.datesTitle}
          </h2>
          <DetailRows rows={dateRows} zoneLine={copy.zoneLine(zoneShortName(new Date(e.joinByAt), timeZone))} />
        </section>

        <PeopleSection people={people} alone={false} count={count} />

        {e.note ? (
          <section aria-labelledby="note-heading" className="flex flex-col gap-8 rounded-2xl bg-surface-subtle p-16">
            <h2 id="note-heading" className="text-body-base-semibold">
              {organiser ? DRAW_COPY.yourNote : copy.fromOrganiser(firstName(props.exchange.organiserName))}
            </h2>
            <p className="whitespace-pre-line break-words text-body-base-regular text-text-secondary">{e.note}</p>
          </section>
        ) : null}

        {organiser ? (
          // WHY always rendered for the organiser: Edit details is always available after the draw (GCO-010, slice 13 Q9).
          <OrganiserTools
            exchangeId={e.id}
            exchangeName={e.name}
            lastJoinDay={props.inviteUrl ? lastJoinDay(props.exchange, timeZone) : ""}
            inviteUrl={props.inviteUrl}
            approvalRequired={props.exchange.approvalRequired}
            waitingNames={props.waitingNames}
            exclusions={props.exclusions}
            draw={null}
            editHref={`/exchanges/${e.id}/edit`}
            editSub={COMPLETE_COPY.editSub}
            handOverCandidates={props.handOverCandidates}
            takingPart={takingPart}
            cancel={{ drawn: true, alone: !props.exchange.people.some((p) => !p.isMe) }}
          />
        ) : null}

        {/* GC-017: a participant may leave until the exchange is complete. WHY never the organiser (the database refuses too). */}
        {props.role === "member" ? (
          <LeaveSheet exchangeId={e.id} exchangeName={e.name} organiserFirst={firstName(props.exchange.organiserName)} drawn />
        ) : null}

        {card("tray")}
      </div>
    </div>
  );

  // WHY the provider wraps the whole page: the row and both placements of the card share one read of the name.
  return assignment ? (
    <RecipientNameProvider exchangeId={e.id} assignmentId={assignment.assignmentId} revealedBefore={assignment.revealed}>
      {page}
    </RecipientNameProvider>
  ) : (
    page
  );
}
