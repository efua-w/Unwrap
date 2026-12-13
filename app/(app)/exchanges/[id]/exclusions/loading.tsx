import { RouteLoading } from "@/components/layout/RouteLoading";
import { ExclusionsLoading } from "@/features/exclusions/components/ExclusionsContent";

export default function Loading() {
  return (
    <RouteLoading>
      <ExclusionsLoading />
    </RouteLoading>
  );
}
