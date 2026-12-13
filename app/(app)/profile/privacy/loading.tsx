import { RouteLoading } from "@/components/layout/RouteLoading";
import { Skeleton } from "@/components/ui/Skeleton";
import { SkeletonRegion } from "@/components/ui/SkeletonRegion";

// No loading board for S45 Privacy: reuses the existing skeleton primitives (heading, the subtitle
// line, then blocks standing in for the visibility form, the data-export card and the explainer).
export default function Loading() {
  return (
    <RouteLoading>
      <div className="flex flex-col gap-32 md:max-w-dialog">
        <div className="flex flex-col gap-8">
          <Skeleton shape="line" text="lg" className="w-1/3" />
          <Skeleton shape="line" text="sm" className="w-3/4" />
        </div>
        <SkeletonRegion>
          <Skeleton shape="block" />
          <Skeleton shape="block" />
          <Skeleton shape="block" />
        </SkeletonRegion>
      </div>
    </RouteLoading>
  );
}
