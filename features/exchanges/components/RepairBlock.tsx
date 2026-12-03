"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { ExchangeTag, type ExchangeTint } from "@/components/ui/ExchangeTag";
import { BlockCard } from "@/features/participants/components/BlockCard";
import { formatYmdDay } from "@/lib/dates/format";
import { otherNames, repairAction, repairBody, repairHeadline } from "../repair";
import { REPAIR_COPY } from "../repair-copy";
import type { OrganiserRepairStatus } from "../types";
import { CancelExchangeSheet } from "./CancelExchangeSheet";
import { RepairConfirmSheet } from "./RepairConfirmSheet";
import { ReopenJoiningSheet } from "./ReopenJoiningSheet";

type Props = {
  exchangeId: string;
  exchangeName: string;
  status: OrganiserRepairStatus;
  /** The organiser's own display name, to find "you" among the people still in. */
  viewerName: string;
  takingPart: boolean;
  /** The viewer's zone, for the Reopen sheet's date. */
  timeZone: string;
  /** Set on Exchanges, where the block names its exchange; absent on the exchange's own page. */
  exchange?: { name: string; tint: ExchangeTint };
};

// GCO-006, GC-017, GCO-007 the organiser's "Needs you now" repair block (S37, S38; boards Exchange-Detail-orepair, Org-Repair-default,
// -redraw, -several, -assign, Org-Reopen-block), on the exchange page and on Exchanges rows (owner Q10). WHY one component: the two
// places are the same card and must not drift. WHY nothing here names a pair: the status is a kind, a count and the leavers'
// names. "reopened" has no block (only the banner on the page), so it renders nothing.
export function RepairBlock({ exchangeId, exchangeName, status, viewerName, takingPart, timeZone, exchange }: Props) {
  const [open, setOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const title = repairHeadline(status, viewerName, takingPart);
  const body = repairBody(status, formatYmdDay(status.giftDay) ?? "");
  const action = repairAction(status.kind);
  if (!title || !body || !action) return null;

  const copy = REPAIR_COPY;
  return (
    <>
      <BlockCard
        headingId={`repair-${exchangeId}`}
        header={
          exchange ? (
            <div className="flex items-center gap-12">
              <ExchangeTag name={exchange.name} tint={exchange.tint} />
              <div className="flex min-w-0 flex-col">
                <span className="break-words text-body-base-semibold">{exchange.name}</span>
                <span className="text-body-sm-regular text-text-muted">{copy.meta}</span>
              </div>
            </div>
          ) : undefined
        }
        meta={exchange ? undefined : copy.meta}
        title={title}
        body={body}
        action={
          <Button variant="secondary" onClick={() => setOpen(true)}>
            {action}
          </Button>
        }
      />
      {status.kind === "only_two" ? (
        <>
          <ReopenJoiningSheet
            open={open}
            onClose={() => setOpen(false)}
            exchangeId={exchangeId}
            giftDay={status.giftDay}
            otherNames={otherNames(status.remainingNames, viewerName, takingPart)}
            takingPart={takingPart}
            timeZone={timeZone}
            onCancelInstead={() => {
              setOpen(false);
              setCancelOpen(true);
            }}
          />
          {/* WHY drawn and not alone, and no hand-over alternative: only 2 left means names were drawn and someone else is in; the picker needs the candidates, which this card does not carry. */}
          <CancelExchangeSheet
            open={cancelOpen}
            onClose={() => setCancelOpen(false)}
            exchangeId={exchangeId}
            exchangeName={exchangeName}
            drawn
            alone={false}
          />
        </>
      ) : (
        <RepairConfirmSheet
          open={open}
          onClose={() => setOpen(false)}
          kind={status.kind === "rematch" || status.kind === "redraw" || status.kind === "assign" ? status.kind : "rematch"}
          exchangeId={exchangeId}
          exchangeName={exchangeName}
          leaverNames={status.leaverNames}
          peopleNeeding={status.peopleNeeding}
        />
      )}
    </>
  );
}
