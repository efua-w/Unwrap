"use client";

import { useState } from "react";
import { ExchangeTag, type ExchangeTint } from "@/components/ui/ExchangeTag";
import { AvatarStack } from "@/components/ui/AvatarStack";
import { Button } from "@/components/ui/Button";
import { firstName } from "@/features/joining/copy";
import { NUDGE_COPY } from "../copy";
import { waitingNames } from "../format";
import type { NudgeTarget } from "../types";
import { BlockCard } from "./BlockCard";
import { NudgeSheet } from "./NudgeSheet";

// Most circles in the face row: a 390 card holds about nine at 36 with the 6 overlap.
const FACES_MAX = 8;

type Props = {
  exchangeId: string;
  exchangeName: string;
  organiserFirst: string;
  /** "Fri 27 Nov" for an automatic draw, in the viewer's zone. Null when the organiser draws names themselves. */
  drawDay: string | null;
  /** Names of the people whose wishlist is in, for the face row: initials only, no list. */
  inNames: readonly string[];
  inCount: number;
  total: number;
  /** Everyone else with no wishlist yet, nudged recently or not. At least one. */
  missingNames: readonly string[];
  /** The ones a nudge would reach now. */
  targets: readonly NudgeTarget[];
  /** Home only (GC-006): the block names its exchange, as the join-request block does on Exchanges. Absent on the exchange page. */
  exchange?: { name: string; tint: ExchangeTint };
  /** Home only: put before the meta line, such as "You organise this. ". Absent: the meta reads as before. */
  metaPrefix?: string;
  /** Home only: after a nudge the body says who was nudged and the action goes to Participants (board HomeState-success). */
  afterNudge?: { participantsHref: string };
  /** Home only: the button is disabled while offline. */
  online?: boolean;
};

// GCO-006 readiness block (boards Exchange-Detail-obefore, -ojust: "Needs you by {day}" / "5 of 8 wishlists are in" /
// who is missing / "Nudge 3 people…"), with the Nudge sheet (S32). WHY a block and not avatars: the owner decided
// 2026-11-18 that readiness is this card. WHY names only: the organiser reads a yes or no and first names, never a
// list or its items (GCO-006). The button opens a dialog, so it carries aria-haspopup like the other sheet openers.
export function ReadinessBlock({ exchangeId, exchangeName, organiserFirst, drawDay, inNames, inCount, total, missingNames, targets, exchange, metaPrefix, afterNudge, online = true }: Props) {
  const copy = NUDGE_COPY;
  const [open, setOpen] = useState(false);
  // WHY client state only: the board shows the after-nudge block for this visit, and a reload reads the real state again.
  // WHY only the people the database queued (owner 2026-11-18 2): the sentence says what happened, to the organiser who sent it (R4).
  const [nudged, setNudged] = useState<string[] | null>(null);
  const [only] = missingNames;
  const single = missingNames.length === 1 && only !== undefined;
  const headingId = `readiness-${exchangeId}`;
  // WHY the targets when there are any: the button promises who the sheet will nudge. Everyone nudged lately still
  // opens the sheet, which says so (board Org-Nudge-recent).
  const [firstTarget] = targets;
  const buttonCount = targets.length > 0 ? targets.length : missingNames.length;
  const buttonFirst = firstName((targets.length > 0 ? firstTarget?.name : only) ?? "");
  const baseMeta = drawDay ? copy.cardMeta(drawDay) : copy.cardMetaManual;
  // WHY the full stop with a prefix: the board's line is a sentence ("You organise this. Needs you by Fri 27 Nov.").
  const meta = metaPrefix ? `${metaPrefix}${baseMeta}.` : baseMeta;
  const afterSend = afterNudge && nudged ? nudged : null;
  return (
    <>
      <BlockCard
        headingId={headingId}
        header={
          exchange ? (
            <div className="flex items-center gap-12">
              <ExchangeTag name={exchange.name} tint={exchange.tint} />
              <div className="flex min-w-0 flex-col">
                <span className="break-words text-body-base-semibold">{exchange.name}</span>
                <span className="text-body-sm-regular text-text-muted">{meta}</span>
              </div>
            </div>
          ) : undefined
        }
        meta={exchange ? undefined : meta}
        title={copy.cardTitle(inCount, total)}
        faces={
          <AvatarStack
            tone="on-subtle"
            max={FACES_MAX}
            // WHY the slice: every missing person keeps a dashed circle, so the faces give way first.
            people={inNames.slice(0, Math.max(0, FACES_MAX - missingNames.length)).map((name, i) => ({ id: String(i), name }))}
            missing={missingNames.length}
            label={copy.facesLabel(inCount, missingNames.length)}
          />
        }
        body={
          afterSend
            ? copy.nudgedBody(waitingNames(afterSend))
            : single
              ? copy.cardBodyOne(firstName(only))
              : copy.cardBodyMany(waitingNames(missingNames))
        }
        action={
          afterSend && afterNudge ? (
            <Button variant="secondary" href={afterNudge.participantsHref}>
              {copy.seeWhosIn}
            </Button>
          ) : (
            <Button variant="secondary" aria-haspopup="dialog" disabled={!online} onClick={() => setOpen(true)}>
              {copy.cardAction(buttonCount, buttonFirst)}
            </Button>
          )
        }
      />
      <NudgeSheet
        open={open}
        onClose={() => setOpen(false)}
        exchangeId={exchangeId}
        exchangeName={exchangeName}
        organiserFirst={organiserFirst}
        drawDay={drawDay}
        targets={targets}
        onSent={afterNudge ? setNudged : undefined}
        onUndone={afterNudge ? () => setNudged(null) : undefined}
      />
    </>
  );
}
