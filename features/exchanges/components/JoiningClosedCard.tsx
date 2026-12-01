import { Button } from "@/components/ui/Button";
import { EXCHANGE_COPY } from "../copy";

type Props = {
  exchangeId: string;
};

// Board Exchange-Detail-oclosed (m, d), UwCard block without a header: replaces "Share the invite link"
// once joining has closed (GCO-004, owner request 2026-11-14). The "Edit exchange" action and the
// "To let more people in…" sentence are added in slice 13 (GCO-010, item 82, copy-pending line 85).
export function JoiningClosedCard({ exchangeId }: Props) {
  const copy = EXCHANGE_COPY.detail;
  const editCopy = EXCHANGE_COPY.edit;
  return (
    <section aria-labelledby="closed-heading" className="flex flex-col gap-12 rounded-2xl bg-surface-subtle p-24">
      <span className="text-body-sm-semibold text-text-muted">{copy.closedMeta}</span>
      <h2 id="closed-heading" className="text-heading-4">
        {copy.closedTitle}
      </h2>
      <p className="text-body-sm-regular text-text-secondary md:text-body-base-regular">{copy.closedBody}</p>
      <p className="text-body-sm-regular text-text-secondary md:text-body-base-regular">{editCopy.joinByHint}</p>
      <div className="flex flex-col md:items-start">
        <Button href={`/exchanges/${exchangeId}/edit`} fullWidth className="md:w-auto">
          {editCopy.editExchangeLink}
        </Button>
      </div>
    </section>
  );
}
