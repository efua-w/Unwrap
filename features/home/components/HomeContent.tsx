import { Gift, ListHeart } from "@phosphor-icons/react/dist/ssr";
import type { ActionCardPlacement } from "@/components/ui/ActionCard";
import { AvatarStack } from "@/components/ui/AvatarStack";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ExchangeTag } from "@/components/ui/ExchangeTag";
import { ListRow } from "@/components/ui/ListRow";
import { DRAW_COPY } from "@/features/draw/copy";
import { cardKey } from "@/features/draw/card-dismiss";
import { CardReset } from "@/features/draw/components/CardDismiss";
import { DismissibleActionCard } from "@/features/draw/components/DismissibleActionCard";
import { DismissRequestButton } from "@/features/draw/components/DismissRequestButton";
import { drawDatePassed } from "@/features/draw/format";
import { ExchangeBlock } from "@/features/exchanges/components/ExchangeBlock";
import { LoadError } from "@/features/exchanges/components/LoadError";
import { RepairBlock } from "@/features/exchanges/components/RepairBlock";
import { EXCHANGE_COPY } from "@/features/exchanges/copy";
import { peopleStackLabel } from "@/features/exchanges/people";
import { rowSub } from "@/features/exchanges/row-sub";
import { lastJoinDay } from "@/features/exchanges/timeline";
import { CHANGED_COPY } from "@/features/exchanges/repair-copy";
import { firstName } from "@/features/joining/copy";
import { JoinRequestBlock } from "@/features/participants/components/JoinRequestBlock";
import { itemCountLabel } from "@/features/wishlists/copy";
import { VisibilityChip } from "@/features/wishlists/components/VisibilityChip";
import { formatLongDate } from "@/lib/dates/format-long-date";
import { formatDay } from "@/lib/dates/format";
import { formatUpdated } from "@/lib/dates/format-updated";
import { HOME_COPY } from "../copy";
import { loadHome } from "../load";
import { actionCandidates, homeExchangesMode, nextUp, orderBlocks, pickActions, type HomeBlock } from "../pick";
import { homeRowSub, homeRowTrailing, listCardSub } from "../rows";
import type { HomeRow } from "../types";
import { DateGreeting } from "./DateGreeting";
import { HomeFirstTime } from "./HomeFirstTime";
import { HomePrompt } from "./HomePrompt";
import { HomeReadinessBlock } from "./HomeReadinessBlock";
import { OnlineButton } from "./OnlineButton";

type Props = { viewerId: string; viewerName: string; now: Date; timeZone: string };

const COLUMN = "flex flex-col gap-24 md:max-w-reading-max";

function SectionHead({ id, title, href }: { id: string; title: string; href: string }) {
  return (
    <div className="flex min-h-touch-target items-center justify-between gap-12">
      {/* WHY tabIndex -1: a dismissed prompt card hands focus to its section heading (WCAG 2.4.3). */}
      <h2 id={id} tabIndex={-1} className="text-body-lg-semibold outline-none">
        {title}
      </h2>
      <Button variant="link" href={href}>
        {HOME_COPY.seeAll}
      </Button>
    </div>
  );
}

// S07 Home (GC-006). Boards: HomeState-Mobile-/Desktop- populated, empty (all caught up), success, error, offline, loading.
// WHY the signed-out board is not built: the two-domain decision (2026-12-09) sends a signed-out visitor to Log in. WHY the
// photo prompt card is not built: photos arrive in slice 17 (decision 2026-12-06). First-time is the original markup, unchanged.
export async function HomeContent({ viewerId, viewerName, now, timeZone }: Props) {
  const data = await loadHome(viewerId);

  const firstTime =
    data.exchanges.ok &&
    data.exchanges.value.rows.length === 0 &&
    data.exchanges.value.past.length === 0 &&
    data.requests.length === 0 &&
    data.wishlists.ok &&
    data.wishlists.value.length === 0;
  if (firstTime) return <HomeFirstTime today={formatLongDate(now, timeZone)} name={viewerName} />;

  const rows: HomeRow[] = data.exchanges.ok ? data.exchanges.value.rows : [];
  // WHY empty when the read failed (A4): blocks and the card are derived from the exchanges, so they cannot be shown.
  const { top, moreCount } = pickActions(actionCandidates(rows, now));
  const blocks = orderBlocks(rows, now);
  const pending = data.requests.filter((r) => r.status === "pending");
  const closed = data.requests.filter((r) => r.status === "closed");
  const rowsById = new Map(rows.map((r) => [r.item.id, r]));

  // WHY two placements: a banner first and a tray last, so the focus order matches what is on screen at each size (WCAG 2.4.3).
  // WHY the same keys as the exchange pages: one Dismiss hides the card on Home and on the exchange, and a new assignment brings it back.
  const card = (placement: ActionCardPlacement) => {
    if (!top) return null;
    const more = moreCount > 0 ? HOME_COPY.moreNeedYou(moreCount) : undefined;
    if (top.kind === "wishlist") {
      const row = rowsById.get(top.exchangeId);
      return (
        <DismissibleActionCard
          cardKey={cardKey("wishlist", top.exchangeId)}
          label={DRAW_COPY.needsYou}
          placement={placement}
          icon={ListHeart}
          title={DRAW_COPY.cardListTitle}
          sub={row ? listCardSub(row, timeZone) : DRAW_COPY.blocked.cardListSubNoDate}
          more={more}
          action={
            <OnlineButton icon="plus" href={`/exchanges/${top.exchangeId}/list`} fullWidth className="md:w-auto">
              {DRAW_COPY.cardListTitle}
            </OnlineButton>
          }
        />
      );
    }
    return (
      <DismissibleActionCard
        cardKey={cardKey("reveal", top.assignmentId)}
        label={DRAW_COPY.needsYou}
        placement={placement}
        icon={Gift}
        // WHY (GC-014, R1, R2): the changed card names nobody, and the reveal card names the exchange, never the person.
        title={top.kind === "changed" ? CHANGED_COPY.cardTitle : DRAW_COPY.rowCardTitle(top.exchangeName)}
        sub={top.kind === "changed" ? CHANGED_COPY.cardSub : DRAW_COPY.rowCardSub}
        more={more}
        action={
          <OnlineButton variant="brand" icon="envelope" href={`/exchanges/${top.exchangeId}/reveal`} fullWidth className="md:w-auto">
            {DRAW_COPY.reveal}
          </OnlineButton>
        }
      />
    );
  };

  const next = nextUp(rows, now, timeZone);
  const mode = homeExchangesMode(data);
  const past = data.exchanges.ok ? data.exchanges.value.past : [];
  // WHY not in past-only (owner Q2, board HomeState-pastonly): "Ready for another round?" below the past rows is the one CTA.
  const caughtUp = !top && blocks.length === 0 && data.exchanges.ok && mode !== "pastonly";

  return (
    <div className="flex flex-col gap-32 md:gap-40">
      {/* WHY the banner first and outside the reading column: board HomeState-Desktop-populated puts it above the date. */}
      {card("banner")}
      {/* WHY: a revealed assignment's card is gone, and a list that exists ends the wishlist card, so an old Dismiss must not hide a later one. */}
      {rows.map((r) =>
        r.assignment?.revealed ? (
          <CardReset key={`reveal-${r.item.id}`} cardKey={cardKey("reveal", r.assignment.assignmentId)} />
        ) : r.hasList ? (
          <CardReset key={`list-${r.item.id}`} cardKey={cardKey("wishlist", r.item.id)} />
        ) : null,
      )}
      <DateGreeting now={now} timeZone={timeZone} name={viewerName} />
      <div className={COLUMN}>
        {blocks.map((b) => renderBlock(b, { viewerName, timeZone, now }))}
        {caughtUp ? (
          <EmptyState
            title={HOME_COPY.caughtUp.title}
            body={next ? HOME_COPY.caughtUp.next(next.kind, next.exchangeName, next.day) : HOME_COPY.caughtUp.bodyNone}
            action={
              <OnlineButton icon="plus" href="/exchanges/new" fullWidth className="md:w-auto">
                {HOME_COPY.caughtUp.cta}
              </OnlineButton>
            }
          />
        ) : null}
      </div>

      {!data.exchanges.ok ? (
        <section aria-labelledby="home-exchanges" className={COLUMN}>
          <SectionHead id="home-exchanges" title={HOME_COPY.exchangesTitle} href="/exchanges" />
          <LoadError>{HOME_COPY.exchangesError}</LoadError>
        </section>
      ) : mode === "pastonly" ? (
        // GC-006 state 10: only past exchanges. Not links to a draw or a reveal: a past exchange has neither, so the row opens the page.
        <section aria-labelledby="home-exchanges" className="flex flex-col md:max-w-reading-max">
          <SectionHead id="home-exchanges" title={HOME_COPY.exchangesTitle} href="/exchanges?view=past" />
          <p className="py-12 text-body-sm-regular text-text-muted">{HOME_COPY.noActive}</p>
          <ul aria-labelledby="home-exchanges" className="flex flex-col">
            {past.map(({ item, people }, index) => (
              <ListRow
                key={item.id}
                href={`/exchanges/${item.id}`}
                leading={<ExchangeTag name={item.name} tint={item.tint} />}
                title={item.name}
                sub={rowSub(item, timeZone, undefined)}
                // WHY meta: it is already the slot for a non-interactive node at the row's end. Names only (AC-34).
                meta={
                  people && people.length > 0 ? (
                    <AvatarStack people={people.map((p, i) => ({ id: String(i), name: p.name }))} label={peopleStackLabel(people)} />
                  ) : undefined
                }
                divider={index > 0}
              />
            ))}
          </ul>
          <div className="mt-16">
            <HomePrompt
              subject="another-round"
              prompt={HOME_COPY.anotherRound}
              linkLabel={HOME_COPY.caughtUp.cta}
              href="/exchanges/new"
              focusId="home-exchanges"
            />
          </div>
        </section>
      ) : mode === "active" ? (
        <section aria-labelledby="home-exchanges" className="flex flex-col md:max-w-reading-max">
          <SectionHead id="home-exchanges" title={HOME_COPY.exchangesTitle} href="/exchanges" />
          <ul aria-labelledby="home-exchanges" className="flex flex-col">
            {rows.map((row, index) => (
              <ListRow
                key={row.item.id}
                href={`/exchanges/${row.item.id}`}
                leading={<ExchangeTag name={row.item.name} tint={row.item.tint} />}
                title={row.item.name}
                sub={homeRowSub(row, timeZone)}
                trailing={homeRowTrailing(row, timeZone, now)}
                divider={index > 0}
              />
            ))}
            {/* GC-008 Q7: requests still waiting. Not links: there is nothing to open until the organiser decides. */}
            {pending.map((request, index) => (
              <ListRow
                key={request.requestId}
                leading={<ExchangeTag name={request.exchangeName} tint={request.exchangeTint} />}
                title={request.exchangeName}
                sub={EXCHANGE_COPY.list.rowRequestSent(firstName(request.organiserName))}
                divider={rows.length + index > 0}
              />
            ))}
            {/* GC-006 (owner Q5): the draw closed these. Dismiss is a sibling target of the row, never inside it. */}
            {closed.map((request, index) => (
              <ListRow
                key={request.requestId}
                leading={<ExchangeTag name={request.exchangeName} tint={request.exchangeTint} />}
                title={request.exchangeName}
                sub={DRAW_COPY.closedRequest(firstName(request.organiserName))}
                action={<DismissRequestButton requestId={request.requestId} exchangeName={request.exchangeName} />}
                divider={rows.length + pending.length + index > 0}
              />
            ))}
          </ul>
        </section>
      ) : null}

      {!data.wishlists.ok ? (
        <section aria-labelledby="home-wishlists" className={COLUMN}>
          <SectionHead id="home-wishlists" title={HOME_COPY.wishlistsTitle} href="/wishlists" />
          <LoadError>{HOME_COPY.wishlistsError}</LoadError>
        </section>
      ) : data.wishlists.value.length === 0 ? (
        // GC-006 state 9: wishlists read fine and there are none (a person with nothing at all got the first-time state above).
        <section aria-labelledby="home-wishlists" className="flex flex-col md:max-w-reading-max">
          <SectionHead id="home-wishlists" title={HOME_COPY.wishlistsTitle} href="/wishlists" />
          <p className="py-12 text-body-sm-regular text-text-muted">{HOME_COPY.noWishlists}</p>
          <HomePrompt
            subject="no-wishlists"
            prompt={HOME_COPY.noWishlistsPrompt}
            linkLabel={HOME_COPY.noWishlistsPromptLink}
            href="/wishlists"
            focusId="home-wishlists"
          />
        </section>
      ) : (
        <section aria-labelledby="home-wishlists" className="flex flex-col md:max-w-reading-max">
          <SectionHead id="home-wishlists" title={HOME_COPY.wishlistsTitle} href="/wishlists" />
          <ul aria-labelledby="home-wishlists" className="flex flex-col">
            {data.wishlists.value.map((list, index) => (
              <ListRow
                key={list.id}
                href={`/wishlists/${list.id}`}
                title={list.name}
                sub={`${itemCountLabel(list.itemCount)} · updated ${formatUpdated(new Date(list.updatedAt), now, timeZone)}`}
                meta={<VisibilityChip visibility={list.visibility} size="row" />}
                divider={index > 0}
              />
            ))}
          </ul>
        </section>
      )}

      {card("tray")}
    </div>
  );
}

function renderBlock(block: HomeBlock, ctx: { viewerName: string; timeZone: string; now: Date }) {
  const { item } = block.row;
  const exchange = { name: item.name, tint: item.tint };
  switch (block.kind) {
    case "repair":
      return (
        <RepairBlock
          key={`repair-${item.id}`}
          exchangeId={item.id}
          exchangeName={item.name}
          status={block.status}
          viewerName={ctx.viewerName}
          takingPart={item.takingPart}
          timeZone={ctx.timeZone}
          exchange={exchange}
        />
      );
    case "requests":
      return (
        <JoinRequestBlock
          key={`requests-${item.id}`}
          exchangeId={item.id}
          names={block.names}
          lastJoinDay={lastJoinDay(item, ctx.timeZone)}
          // WHY the join-by instant: the list has no status, and joining is open exactly until it.
          joiningOpen={new Date(item.joinByAt) > ctx.now}
          exchange={exchange}
        />
      );
    case "readiness": {
      // WHY no day once the automatic draw's moment has passed: it would name a day behind us (same rule as the exchange page).
      const drawDay =
        item.drawMode === "at_join_by" && item.drawAt && !drawDatePassed(block.row.state ?? "", item.drawMode)
          ? formatDay(new Date(item.drawAt), ctx.timeZone)
          : null;
      return (
        <HomeReadinessBlock
          key={`readiness-${item.id}`}
          exchangeId={item.id}
          exchangeName={item.name}
          organiserFirst={firstName(ctx.viewerName)}
          drawDay={drawDay}
          inNames={block.summary.inNames}
          inCount={block.summary.inCount}
          total={block.summary.total}
          missingNames={block.summary.missing.map((m) => m.name)}
          targets={block.summary.targets}
          exchange={exchange}
        />
      );
    }
    case "alone":
      return <ExchangeBlock key={`alone-${item.id}`} item={item} timeZone={ctx.timeZone} />;
  }
}

