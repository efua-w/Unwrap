import { RouteLoading } from "@/components/layout/RouteLoading";
import { WishlistsLoading } from "./page";

export default function Loading() {
  return (
    <RouteLoading>
      <div className="flex flex-col gap-24">
        <WishlistsLoading />
      </div>
    </RouteLoading>
  );
}
