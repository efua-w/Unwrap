import { AuthFrame } from "@/components/auth/AuthFrame";
import { Skeleton } from "@/components/ui/Skeleton";
import { SkeletonRegion } from "@/components/ui/SkeletonRegion";

// No loading board for S06 Profile setup: reuses the existing skeleton primitives inside the
// screen's own frame, rather than inventing new UI.
export default function Loading() {
  return (
    <AuthFrame title="How should people see you?">
      <SkeletonRegion>
        <Skeleton shape="box" className="size-avatar-sm rounded-full" />
        <Skeleton shape="row" />
      </SkeletonRegion>
    </AuthFrame>
  );
}
