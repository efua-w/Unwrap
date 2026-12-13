import { RouteLoading } from "@/components/layout/RouteLoading";
import { Skeleton } from "@/components/ui/Skeleton";
import { SkeletonRegion } from "@/components/ui/SkeletonRegion";

// No loading board for S43 Account: reuses the existing skeleton primitives (heading, the sign-in
// row, the email row, then a block standing in for the delete section).
export default function Loading() {
  return (
    <RouteLoading>
      <div className="flex flex-col gap-32 md:max-w-dialog">
        <Skeleton shape="line" text="lg" className="w-1/2" />
        <SkeletonRegion>
          <Skeleton shape="row" />
          <Skeleton shape="row" />
          <Skeleton shape="block" />
        </SkeletonRegion>
      </div>
    </RouteLoading>
  );
}
