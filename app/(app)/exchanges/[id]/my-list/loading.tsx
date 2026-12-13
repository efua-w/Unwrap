import { RouteLoading } from "@/components/layout/RouteLoading";
import { ListSkeleton } from "@/features/exchange-list/components/ListSkeleton";

export default function Loading() {
  return (
    <RouteLoading>
      <ListSkeleton />
    </RouteLoading>
  );
}
