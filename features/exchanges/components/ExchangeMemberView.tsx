import { ListHeart, Plus } from "@phosphor-icons/react/dist/ssr";
import type { ActionCardPlacement } from "@/components/ui/ActionCard";
import { Button } from "@/components/ui/Button";
import { cardKey } from "@/features/draw/card-dismiss";
import { CardReset } from "@/features/draw/components/CardDismiss";
import { DismissibleActionCard } from "@/features/draw/components/DismissibleActionCard";
import { DRAW_COPY } from "@/features/draw/copy";
import { drawDatePassed } from "@/features/draw/format";
import { DetailRows } from "@/features/joining/components/DetailRows";
import { firstName, JOIN_COPY } from "@/features/joining/copy";
import { formatDay, formatDayTime, formatTime, formatYmdDay, zoneShortName } from "@/lib/dates/format";
import { budgetLabel } from "@/lib/money/budget";
import { EXCHANGE_COPY, withSpendsLine } from "../copy";
import { NEVER_DRAWN_COPY } from "../finish-copy";
import type { MemberExchange } from "../types";
import { ExchangeDetailHeader } from "./ExchangeDetailHeader";
import { LeaveSheet } from "./LeaveSheet";
import { PeopleSection } from "./PeopleSection";
import { YourPart } from "./YourPart";

type Props = {
  exchange: MemberExchange;
  /** The viewer's own zone. */
  timeZone: string;
};

// S14 participant view before the draw (GC-013). Boards: Exchange-Detail-before and -nolist (m, d). Left out
// on purpose: the invite link (organiser-only, AC-24) and any list status of other
// people (AC-20). The "Add your wishlist" action card shows while the member has no list (owner Q4, 2026-11-22).
// WHY no "not available" here: the page only renders this for an active member.
export function ExchangeMemberView({ exchange, timeZone }: Props) {
  const copy = EXCHANGE_COPY.detail;
  const budget = budgetLabel(exchange.budget);
  const manual = exchange.drawMode === "organiser_chooses" || exchange.drawAt === null;
  const organiserFirst = firstName(exchange.organiserName);
  const drawAt = exchange.drawAt ? new Date(exchange.drawAt) : null;
  // WHY nothing dated once the automatic draw's moment has passed (Q6, slice 12): the draw may have failed, and a member is never
  // told that or why (the reason is organiser-only). This reads only the public state and mode, so it says nothing about a
  // failure: it is the same for a draw that is blocked and one that has not run yet. No board shows this view; the sentence
  // is simply left out (docs/copy-pending.md).
  // WHY also event_passed (GCO-015 Edge 2): this view only gets a passed exchange when names were never drawn, so nothing about a draw date is true.
  const waitingForDates = exchange.state === "event_passed";
  const datePassed = drawDatePassed(exchange.state, exchange.drawMode) || waitingForDates;
  const drawDay = !manual && drawAt && !datePassed ? formatDay(drawAt, timeZone) : null;
  const hasList = exchange.myList.source !== "none";

  // WHY two placements: a banner first and a tray last, so the focus order matches what is on screen at each size (WCAG 2.4.3).
  const key = cardKey("wishlist", exchange.id);
  const card = (placement: ActionCardPlacement) =>
    hasList ? null : (
      <DismissibleActionCard
        cardKey={key}
        label={DRAW_COPY.needsYou}
        placement={placement}
        icon={ListHeart}
        title={DRAW_COPY.cardListTitle}
        sub={
          datePassed
            ? DRAW_COPY.blocked.cardListSubNoDate
            : DRAW_COPY.cardListSub(drawDay ? DRAW_COPY.cardListWhenDay(drawDay) : DRAW_COPY.cardListWhenManual(organiserFirst))
        }
        action={
          <Button icon={Plus} href={`/exchanges/${exchange.id}/list`} fullWidth className="md:w-auto">
            {DRAW_COPY.cardListTitle}
          </Button>
        }
      />
    );

  return (
    <div className="flex flex-col gap-32">
      {/* WHY the banner sits outside the reading column: boards S14 make it the width of the content area (1040 at 1440), while the page below it reads in a 640 column. */}
      {card("banner")}
      {/* WHY: once the list exists the card's condition is gone, so an old Dismiss must not hide a later one. */}
      {hasList ? <CardReset cardKey={key} /> : null}
      <div className="flex flex-col gap-32 md:max-w-reading-max">
        <ExchangeDetailHeader name={exchange.name} tint={exchange.tint}>
          {waitingForDates ? (
            <p className="text-body-base-regular text-text-default">{NEVER_DRAWN_COPY.member(organiserFirst)}</p>
          ) : datePassed ? null : (
            <p className="text-body-base-regular text-text-default">
              {drawDay ? copy.namesDrawnOn(drawDay) : copy.namesDrawnWhenReady(organiserFirst)}
            </p>
          )}
          <p className="text-body-sm-regular text-text-muted">
            {withSpendsLine(copy.organisedBy(exchange.organiserName), budget === null ? null : copy.spends(budget))}
          </p>
        </ExchangeDetailHeader>

        {hasList && !datePassed ? (
          <section aria-labelledby="set-heading" className="flex flex-col gap-8">
            <h2 id="set-heading" className="text-heading-4">
              {copy.allSetTitle}
            </h2>
            <p className="text-body-sm-regular text-text-secondary">
              {!manual && drawAt ? copy.allSetBody(`${formatDay(drawAt, timeZone)} at ${formatTime(drawAt, timeZone)}`) : copy.allSetBodyManual}
            </p>
          </section>
        ) : null}

        <YourPart mode="participant" exchangeId={exchange.id} list={exchange.myList} drawDay={drawDay} />

        <section aria-labelledby="dates-heading" className="flex flex-col gap-4">
          <h2 id="dates-heading" className="text-heading-4">
            {copy.datesTitle}
          </h2>
          <DetailRows
            rows={[
              { label: copy.joinByLabel, value: formatDayTime(new Date(exchange.joinByAt), timeZone) },
              ...(datePassed
                ? []
                : [
                    {
                      label: copy.namesDrawnLabel,
                      value: !manual && drawAt ? formatDayTime(drawAt, timeZone) : JOIN_COPY.drawWhenReady(organiserFirst),
                    },
                  ]),
              { label: copy.giftsLabel, value: formatYmdDay(exchange.giftDay) ?? "" },
            ]}
            zoneLine={copy.zoneLine(zoneShortName(new Date(exchange.joinByAt), timeZone))}
          />
        </section>

        <PeopleSection people={exchange.people} alone={false} count={exchange.people.length} />

        {exchange.note ? (
          <section aria-labelledby="note-heading" className="flex flex-col gap-8 rounded-2xl bg-surface-subtle p-16">
            <h2 id="note-heading" className="text-body-base-semibold">
              {copy.fromOrganiser(organiserFirst)}
            </h2>
            <p className="whitespace-pre-line break-words text-body-base-regular text-text-secondary">{exchange.note}</p>
          </section>
        ) : null}

        {/* GC-017 (board Exchange-Leave-before-m): a participant may leave before the draw. WHY never on the organiser's page. */}
        <LeaveSheet exchangeId={exchange.id} exchangeName={exchange.name} organiserFirst={organiserFirst} drawn={false} />

        {card("tray")}
      </div>
    </div>
  );
}
