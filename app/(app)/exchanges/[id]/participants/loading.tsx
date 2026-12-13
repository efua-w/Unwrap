import { RouteLoading } from "@/components/layout/RouteLoading";
import { ParticipantsLoading } from "@/features/participants/components/ParticipantsContent";

export default function Loading() {
  return (
    <RouteLoading>
      <ParticipantsLoading />
    </RouteLoading>
  );
}
