import { RouteLoading } from "@/components/layout/RouteLoading";
import { ListSkeleton } from "@/features/exchange-list/components/ListSkeleton";

// Reached either standalone (from Join) or in-app (from the exchange page); `loading.tsx` gets no
// search params, so it shows the bare skeleton rather than guessing which frame applies.
export default function Loading() {
  return (
    <RouteLoading>
      <ListSkeleton />
    </RouteLoading>
  );
}
