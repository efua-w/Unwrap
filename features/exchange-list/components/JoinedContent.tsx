import { Plus } from "@phosphor-icons/react/dist/ssr";
import { Button } from "@/components/ui/Button";
import { ExchangeTag } from "@/components/ui/ExchangeTag";
import { ListRow } from "@/components/ui/ListRow";
import { Timeline } from "@/components/ui/Timeline";
import { NotAvailable } from "@/features/exchanges/components/NotAvailable";
import { LoadError } from "@/features/exchanges/components/LoadError";
import { lastJoinDay } from "@/features/exchanges/timeline";
import { zoneShortName } from "@/lib/dates/format";
import { readViewerTimeZone } from "@/lib/dates/viewer-time-zone";
import { getNotificationSettings } from "@/features/account/queries";
import { HOW_COPY, JOINED_COPY, howWeTellYou, isEarlyJoiner, joinedLine, joinedSteps, listStatus } from "../joined";
import { LIST_COPY, overBudgetTag } from "../copy";
import { getExchangeForList, getMyExchangeList } from "../queries";
import { InviteFrame } from "@/features/joining/components/InviteFrame";

// GC-011 / S12 You're in. Boards: Joining-In-attached, -ideas, -skipped, -noreminders (m, d), without Share (owner decision Q7,
// 2026-11-13) and with "How we'll tell you" following the viewer's own email settings (slice 12). Members who take part
// only; an organiser, a non-member and a drawn or cancelled exchange all get "isn't available" (GC-029).
// WHY the frame wraps every state: the page is standalone (wordmark and ×), so even the refusal sits in it.
export async function JoinedContent({ id, viewerId }: { id: string; viewerId: string }) {
  const close = { href: `/exchanges/${id}`, label: JOINED_COPY.close };
  let loaded;
  try {
    const exchange = await getExchangeForList(id, viewerId);
    // WHY budget-hint-picker-detail: pass budget so getMyExchangeList can count over-budget items.
    loaded = exchange ? { exchange, myList: await getMyExchangeList(id, exchange.budget) } : null;
  } catch {
    return (
      <InviteFrame close={close}>
        <LoadError>{LIST_COPY.loadError}</LoadError>
      </InviteFrame>
    );
  }
  if (!loaded || !loaded.exchange.takingPart || loaded.exchange.isOrganiser) {
    return (
      <InviteFrame>
        <NotAvailable />
      </InviteFrame>
    );
  }
  const { exchange, myList } = loaded;
  if (!myList) {
    return (
      <InviteFrame close={close}>
        <LoadError>{LIST_COPY.loadError}</LoadError>
      </InviteFrame>
    );
  }

  const timeZone = await readViewerTimeZone();
  // WHY its own catch: the promise lines are an extra, and with no answer about the settings none is made.
  const settings = await getNotificationSettings().catch(() => null);
  // WHY two extra guards on the join-by reminder (R1-1, R1-2): tick() only queues E23 while
  // the exchange is open AND the member joined at least 24 h before join-by. Showing the promise
  // outside those windows is false.
  const earlyEnough = isEarlyJoiner(exchange.joinedAt, exchange.joinByAt);
  const joinByReminderOn = settings?.joinByReminder === true && !exchange.joiningClosed && earlyEnough;
  const status = listStatus(myList, lastJoinDay(exchange, timeZone), joinByReminderOn);
  const how = howWeTellYou(settings, status.missing, exchange.joiningClosed, earlyEnough);
  const exchangePath = `/exchanges/${exchange.id}`;
  return (
    <InviteFrame
      close={close}
      footer={
        <Button href={exchangePath} fullWidth>
          {JOINED_COPY.goToExchange}
        </Button>
      }
    >
      <ExchangeTag name={exchange.name} tint={exchange.tint} size="header" />
      <header className="flex flex-col gap-8">
        <h1 className="text-heading-2">{JOINED_COPY.title}</h1>
        <p className="break-words text-body-base-regular text-text-secondary">{joinedLine(exchange.name)}</p>
      </header>

      <section aria-labelledby="next-heading" className="flex flex-col gap-20 rounded-2xl bg-surface-subtle p-24">
        <h2 id="next-heading" className="text-heading-4">
          {JOINED_COPY.next}
        </h2>
        <Timeline steps={joinedSteps(exchange, timeZone)} />
        <p className="text-body-sm-regular text-text-muted">
          {JOINED_COPY.zoneLine(zoneShortName(new Date(exchange.drawAt ?? exchange.joinByAt), timeZone))}
        </p>
      </section>

      <section aria-labelledby="list-heading" className="flex flex-col gap-4">
        <h2 id="list-heading" className="text-body-base-semibold text-text-default">
          {JOINED_COPY.listHeading}
        </h2>
        <ul>
          {status.missing ? (
            <ListRow title={status.title} sub={status.sub} />
          ) : (
            <ListRow
              title={status.title}
              sub={status.sub}
              href={`${exchangePath}/list`}
              underTag={overBudgetTag(myList.overBudgetCount)}
            />
          )}
        </ul>
        {status.below ? <p className="text-body-sm-regular text-text-muted">{status.below}</p> : null}
        {status.missing ? (
          <div className="mt-8 flex">
            <Button variant="secondary" icon={Plus} href={`${exchangePath}/list`}>
              {JOINED_COPY.addWishlist}
            </Button>
          </div>
        ) : null}
      </section>

      {how ? (
        <section aria-labelledby="how-heading" className="flex flex-col gap-8">
          <h2 id="how-heading" className="text-body-base-semibold text-text-default">
            {HOW_COPY.title}
          </h2>
          <ul className="flex flex-col gap-4 text-body-sm-regular text-text-secondary">
            {how.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <div className="flex">
            <Button variant="link" href="/profile/notifications">
              {HOW_COPY.chooseEmails}
            </Button>
          </div>
        </section>
      ) : null}
    </InviteFrame>
  );
}
