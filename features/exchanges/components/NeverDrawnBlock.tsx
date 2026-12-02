import { Button } from "@/components/ui/Button";
import { BlockCard } from "@/features/participants/components/BlockCard";
import { NEVER_DRAWN_COPY } from "../finish-copy";

// GCO-015 Edge 2 (owner Q13, OC-5): the event date has passed and names were never drawn. Organiser only. There is no board; the sentence is the
// story's own, and the button leads to Edit details, where a new gift day can be set (update_exchange accepts it in this state). Cancel is the
// Organiser tools button below. WHY nothing about why the draw never ran: that reason is organiser-only and stale by now.
export function NeverDrawnBlock({ exchangeId }: { exchangeId: string }) {
  return (
    <BlockCard
      headingId={`never-drawn-${exchangeId}`}
      meta={NEVER_DRAWN_COPY.meta}
      title={NEVER_DRAWN_COPY.title}
      action={
        <Button variant="secondary" href={`/exchanges/${exchangeId}/edit`}>
          {NEVER_DRAWN_COPY.action}
        </Button>
      }
    />
  );
}
