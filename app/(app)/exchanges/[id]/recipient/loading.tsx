import { RouteLoading } from "@/components/layout/RouteLoading";
import { RecipientLoading } from "./page";

export default function Loading() {
  return (
    <RouteLoading>
      <RecipientLoading />
    </RouteLoading>
  );
}
