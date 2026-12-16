import { Button } from "@/components/ui/Button";
import { ListRow } from "@/components/ui/ListRow";
import { DRAW_COPY } from "@/features/draw/copy";
import type { DrawSummary } from "@/features/draw/types";
import { drawnListSubline, overBudgetTag } from "@/features/exchange-list/copy";
import { DetailRows } from "@/features/joining/components/DetailRows";
import { formatDayTime, formatYmdDay, zoneShortName } from "@/lib/dates/format";
import { budgetLabel } from "@/lib/money/budget";
import { EXCHANGE_COPY, withSpendsLine } from "../copy";
import { COMPLETE_COPY } from "../finish-copy";
import { peopleIn } from "../people";
import type { MemberExchange, OrganiserExchange, OwnListSummary } from "../types";
import { ExchangeDetailHeader } from "./ExchangeDetailHeader";
import { FinishedSection } from "./FinishedSection";
import { PeopleSection } from "./PeopleSection";

type Props = { timeZone: string } & (
  | { role: "organiser"; exchange: OrganiserExchange; summary: DrawSummary | null }
  | { role: "member"; exchange: MemberExchange }
);

// S14 Exchange detail once complete (GCO-015, GC-013; boards Exchange-Detail-complete, -ocomplete, Org-Complete-done). The same page for the
// organiser and a member: a "Complete." line, Finished, Your part (a row that does not open: the list is no longer yours to change here),
// Dates (Names drawn and Gifts exchanged only, no Join by), People without See all, and no tools and no Leave, since nothing can change.
// WHY no "You bought for {name}" row (owner Q3, 2026-12-02): get_my_recipient refuses once complete, so no person is read here. WHY no pair of
// any kind: the props have no field for one. The board's person row is a deliberate deviation, logged in docs/copy-pending.md.
export function ExchangeComplete(props: Props) {
  const copy = EXCHANGE_COPY.detail;
  const { timeZone } = props;
  const e = props.exchange;
  const organiser = props.role === "organiser";
  const takingPart = organiser ? props.exchange.takingPart : true;
  const gift = formatYmdDay(e.giftDay) ?? "";
  const budget = budgetLabel(e.budget);
  const list: OwnListSummary | null = e.myList;
  const people = organiser ? (takingPart ? props.exchange.people : props.exchange.people.filter((p) => !p.isMe)) : props.exchange.people;
  const count = organiser ? peopleIn(takingPart, props.exchange.peopleCount) : props.exchange.people.length;

  // WHY the organiser's own read, and the scheduled moment for a member: no function tells a member when the draw ran. A member of a
  // draw-by-hand exchange has no scheduled moment, so that row is left out rather than guessed.
  const drawnAt = organiser ? (props.summary ? new Date(props.summary.drawnAt) : null) : e.drawMode === "at_join_by" && e.drawAt ? new Date(e.drawAt) : null;
  const rows = [
    ...(drawnAt ? [{ label: copy.namesDrawnLabel, value: formatDayTime(drawnAt, timeZone) }] : []),
    { label: copy.giftsLabel, value: gift },
  ];

  return (
    <div className="flex flex-col gap-32 md:max-w-reading-max">
      <ExchangeDetailHeader name={e.name} tint={e.tint}>
        <p className="text-body-base-regular text-text-default">{COMPLETE_COPY.headerLine(gift)}</p>
        <p className="text-body-sm-regular text-text-muted">
          {withSpendsLine(
            organiser ? (takingPart ? DRAW_COPY.organiserTakingPart : DRAW_COPY.justOrganisingLine) : copy.organisedBy(props.exchange.organiserName),
            budget === null ? null : copy.spends(budget),
          )}
        </p>
      </ExchangeDetailHeader>

      <FinishedSection role={props.role} />

      <section aria-labelledby="part-heading" className="flex flex-col gap-4">
        <h2 id="part-heading" className="text-heading-4">
          {copy.yourPart}
        </h2>
        {takingPart && list ? (
          <ul>
            {/* WHY not a link, and no caret (board, reviewer R1-2): there is nothing to open, and a caret on a row with no
                href and no onClick promises an action that does not exist and cannot be focused. */}
            <ListRow
              title={copy.yourListTitle}
              sub={drawnListSubline(list)}
              underTag={overBudgetTag(list.overBudgetCount)}
            />
          </ul>
        ) : (
          <p className="text-body-base-regular text-text-secondary">{DRAW_COPY.justOrganisingBody}</p>
        )}
      </section>

      <section aria-labelledby="dates-heading" className="flex flex-col gap-4">
        <h2 id="dates-heading" className="text-heading-4">
          {copy.datesTitle}
        </h2>
        <DetailRows rows={rows} zoneLine={copy.zoneLine(zoneShortName(drawnAt ?? new Date(e.joinByAt), timeZone))} />
      </section>

      <PeopleSection people={people} alone={false} count={count} />

      <div className="flex flex-col md:items-start">
        <Button variant="secondary" href="/exchanges/new" fullWidth className="md:w-auto">
          {COMPLETE_COPY.startAnother}
        </Button>
      </div>
    </div>
  );
}
