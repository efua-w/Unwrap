import { RouteLoading } from "@/components/layout/RouteLoading";
import { EditLoading } from "./page";

export default function Loading() {
  return (
    <RouteLoading>
      <EditLoading />
    </RouteLoading>
  );
}
