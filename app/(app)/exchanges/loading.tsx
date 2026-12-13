import { RouteLoading } from "@/components/layout/RouteLoading";
import { ExchangesLoading } from "./page";

export default function Loading() {
  return (
    <RouteLoading>
      <ExchangesLoading />
    </RouteLoading>
  );
}
