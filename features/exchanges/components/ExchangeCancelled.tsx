import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { CANCELLED_COPY } from "../finish-copy";
import type { CancelledExchangeView } from "../types";

// S47 Acc-NA-cancelled (GCO-013, owner Q12): a person who was in the exchange opens it after it was cancelled. It names the exchange and the
// canceller's first name, and nothing else about anyone. WHY the organiser sees the same page (owner OC-3): "{First} cancelled it" names them to
// themselves, which is logged in docs/copy-pending.md. WHY not NotAvailable: that state never names the exchange, and a member may know it.
export function ExchangeCancelled({ exchange }: { exchange: CancelledExchangeView }) {
  return (
    <EmptyState
      headingLevel={1}
      title={CANCELLED_COPY.title(exchange.exchangeName)}
      body={CANCELLED_COPY.body(exchange.cancelledByFirst)}
      action={<Button href="/home">{CANCELLED_COPY.cta}</Button>}
    />
  );
}
