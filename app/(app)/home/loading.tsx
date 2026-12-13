import { RouteLoading } from "@/components/layout/RouteLoading";
import { HomeLoadingShell } from "@/features/home/components/HomeLoading";

export default function Loading() {
  return (
    <RouteLoading>
      <HomeLoadingShell />
    </RouteLoading>
  );
}
