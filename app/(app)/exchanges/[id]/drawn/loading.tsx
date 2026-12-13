import { ListSkeleton } from "@/features/exchange-list/components/ListSkeleton";
import { InviteFrame } from "@/features/joining/components/InviteFrame";

export default function Loading() {
  return (
    <InviteFrame>
      <ListSkeleton />
    </InviteFrame>
  );
}
