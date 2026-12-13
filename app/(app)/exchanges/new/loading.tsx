import { AuthFrame } from "@/components/auth/AuthFrame";
import { Skeleton } from "@/components/ui/Skeleton";
import { SkeletonRegion } from "@/components/ui/SkeletonRegion";
import { EXCHANGE_COPY } from "@/features/exchanges/copy";

// No loading board for S26 Start an exchange (step 1, Basics): reuses the existing skeleton
// primitives inside the flow's own frame, rather than inventing new UI.
export default function Loading() {
  const copy = EXCHANGE_COPY.flow;
  return (
    <AuthFrame title={copy.basics.title} intro={copy.basics.intro} eyebrow={copy.eyebrow(1)}>
      <SkeletonRegion>
        <Skeleton shape="line" text="sm" className="w-1/3" />
        <Skeleton shape="row" />
        <Skeleton shape="line" text="sm" className="w-1/2" />
        <Skeleton shape="row" />
      </SkeletonRegion>
    </AuthFrame>
  );
}
