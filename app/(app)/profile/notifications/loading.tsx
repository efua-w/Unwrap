import { RouteLoading } from "@/components/layout/RouteLoading";
import { Skeleton } from "@/components/ui/Skeleton";
import { SkeletonRegion } from "@/components/ui/SkeletonRegion";

// No loading board for S44 Notifications: reuses the existing skeleton primitives (heading, the
// subtitle line, then rows standing in for the four toggles).
export default function Loading() {
  return (
    <RouteLoading>
      <div className="flex flex-col gap-32 md:max-w-dialog">
        <div className="flex flex-col gap-8">
          <Skeleton shape="line" text="lg" className="w-1/2" />
          <Skeleton shape="line" text="sm" className="w-3/4" />
        </div>
        <SkeletonRegion>
          <Skeleton shape="row" />
          <Skeleton shape="row" />
          <Skeleton shape="row" />
          <Skeleton shape="row" />
        </SkeletonRegion>
      </div>
    </RouteLoading>
  );
}
