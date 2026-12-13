import { RouteLoading } from "@/components/layout/RouteLoading";
import { DetailLoading } from "./page";

export default function Loading() {
  return (
    <RouteLoading>
      <DetailLoading />
    </RouteLoading>
  );
}
