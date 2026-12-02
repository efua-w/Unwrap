"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { ListRow } from "@/components/ui/ListRow";
import { DRAW_COPY } from "@/features/draw/copy";
import { DrawSheet, type DrawSheetData } from "@/features/draw/components/DrawSheet";
import { EXCLUSIONS_COPY, pairCountLabel } from "@/features/exclusions/copy";
import type { ExclusionsEntry } from "@/features/exclusions/types";
import { EXCHANGE_COPY } from "../copy";
import { CANCEL_COPY, HAND_OVER_COPY } from "../finish-copy";
import type { HandOverCandidate } from "../types";
import { CancelExchangeSheet } from "./CancelExchangeSheet";
import { HandOverSheet } from "./HandOverSheet";
import { InvitePeopleSheet } from "./InvitePeopleSheet";

type Props = {
  exchangeId: string;
  exchangeName: string;
  /** The last day people can join, as the viewer sees it. */
  lastJoinDay: string;
  /** Built on the server. Organiser-only (GCO-004, GCO-005). Null once joining has closed: no Invite people row then. */
  inviteUrl: string | null;
  approvalRequired: boolean;
  /** Names of people waiting for approval (the organiser may read them). */
  waitingNames: readonly string[];
  /** Null when pairs cannot be set (the event has passed or the exchange is complete): no Exclusions row (GCO-009, Q5b). */
  exclusions: ExclusionsEntry | null;
  /** The Draw names now… row and its sheet. Null once names are drawn (or joining state forbids it): only Exclusions remains (owner Q8). */
  draw: { sub: string; sheet: DrawSheetData } | null;
  /** Link to the edit page. Present for all organiser states that allow editing (GCO-010, slice 13 Q9). */
  editHref?: string;
  /** A line under Edit details (the board's "After the draw, only the budget and gift day can change."). */
  editSub?: string;
  /** The people who can take over, names only (owner C1). Empty: no hand-over row and no "Hand over organising instead". */
  handOverCandidates: readonly HandOverCandidate[];
  /** The organiser takes part in the exchange (decides the hand-over confirmation). */
  takingPart: boolean;
  /** The Cancel exchange… button below the list, on every organiser state (GCO-013). */
  cancel: { drawn: boolean; alone: boolean };
};

// GCO-005 Organiser tools: the Invite people row, which opens the shared sheet (boards
// Exchange-Detail-oattached, Org-Invite-*), the Exclusions row with its pair count (GCO-009, owner Q6) and the Draw names
// now… row with its sheet (GCO-011, board Exchange-Detail-obefore). After the draw, Exclusions and Edit details remain
// (GCO-010 slice 13 Q9, 2026-11-29). Slice 15 adds Hand over organising… (a row) and Cancel exchange… (a button below the list).
export function OrganiserTools({ exchangeId, exchangeName, lastJoinDay, inviteUrl, approvalRequired, waitingNames, exclusions, draw, editHref, editSub, handOverCandidates, takingPart, cancel }: Props) {
  const copy = EXCHANGE_COPY.detail;
  const [open, setOpen] = useState(false);
  const [drawOpen, setDrawOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [handOverOpen, setHandOverOpen] = useState(false);
  const canHandOver = handOverCandidates.length > 0;
  return (
    <section aria-labelledby="tools-heading" className="flex flex-col gap-4">
      <h2 id="tools-heading" className="text-heading-4">
        {copy.toolsTitle}
      </h2>
      <ul>
        {inviteUrl ? <ListRow title={copy.toolInvite} sub={copy.toolInviteSub(lastJoinDay)} onClick={() => setOpen(true)} /> : null}
        {exclusions ? (
          <ListRow
            title={EXCLUSIONS_COPY.title}
            sub={exclusions.count === null ? undefined : pairCountLabel(exclusions.count)}
            href={`/exchanges/${exchangeId}/exclusions`}
            divider={inviteUrl !== null}
          />
        ) : null}
        {draw ? (
          <ListRow
            title={DRAW_COPY.rowTitle}
            sub={draw.sub}
            onClick={() => setDrawOpen(true)}
            divider={inviteUrl !== null || exclusions !== null}
          />
        ) : null}
        {editHref ? (
          // WHY always shown for the organiser (GCO-010, slice 13 Q9): available before and after the draw.
          <ListRow
            title={EXCHANGE_COPY.edit.editExchangeLink}
            sub={editSub}
            href={editHref}
            divider={inviteUrl !== null || exclusions !== null || draw !== null}
          />
        ) : null}
        {canHandOver ? (
          <ListRow
            title={HAND_OVER_COPY.row}
            sub={HAND_OVER_COPY.rowSub}
            onClick={() => setHandOverOpen(true)}
            divider={inviteUrl !== null || exclusions !== null || draw !== null || editHref !== undefined}
          />
        ) : null}
      </ul>
      {/* GCO-013: Cancel is a button below the list, not a row in it (boards Exchange-Detail-obefore, -odrawn, -ojust, -ofailed, -ocomplete).
          WHY -mx-24: the destructive-text variant carries the shared pill's horizontal padding, which indented the label past the
          content edge at every width (owner, 2026-12-02). The negative margin pulls the label flush while the padding keeps the full
          touch target and the hover area intact. */}
      <div className="flex -mx-24">
        <Button variant="destructive-text" onClick={() => setCancelOpen(true)}>
          {CANCEL_COPY.action}
        </Button>
      </div>
      <CancelExchangeSheet
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        exchangeId={exchangeId}
        exchangeName={exchangeName}
        drawn={cancel.drawn}
        alone={cancel.alone}
        onHandOver={
          canHandOver
            ? () => {
                setCancelOpen(false);
                setHandOverOpen(true);
              }
            : undefined
        }
      />
      {canHandOver ? (
        <HandOverSheet
          open={handOverOpen}
          onClose={() => setHandOverOpen(false)}
          exchangeId={exchangeId}
          exchangeName={exchangeName}
          candidates={handOverCandidates}
          organiserTakingPart={takingPart}
        />
      ) : null}
      {draw ? (
        <DrawSheet
          {...draw.sheet}
          open={drawOpen}
          onClose={() => setDrawOpen(false)}
          onInvite={inviteUrl ? () => setOpen(true) : undefined}
        />
      ) : null}
      {inviteUrl ? (
        <InvitePeopleSheet
          open={open}
          onClose={() => setOpen(false)}
          exchangeId={exchangeId}
          exchangeName={exchangeName}
          lastJoinDay={lastJoinDay}
          inviteUrl={inviteUrl}
          approvalRequired={approvalRequired}
          waitingNames={waitingNames}
        />
      ) : null}
    </section>
  );
}
