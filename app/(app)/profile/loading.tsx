import { RouteLoading } from "@/components/layout/RouteLoading";
import { Skeleton } from "@/components/ui/Skeleton";
import { SkeletonRegion } from "@/components/ui/SkeletonRegion";

// No loading board for S42 Profile: this reuses the existing skeleton primitives (heading, the name
// field, the masked-email line, then the three settings rows) rather than inventing new UI.
export default function Loading() {
  return (
    <RouteLoading>
      <div className="flex flex-col items-start gap-32 md:max-w-dialog">
        <Skeleton shape="line" text="lg" className="w-1/2" />
        <SkeletonRegion>
          <Skeleton shape="row" />
          <Skeleton shape="line" text="sm" className="w-2/3" />
          <Skeleton shape="row" />
          <Skeleton shape="row" />
          <Skeleton shape="row" />
        </SkeletonRegion>
      </div>
    </RouteLoading>
  );
}
