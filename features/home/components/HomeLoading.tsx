import { Skeleton } from "@/components/ui/Skeleton";
import { SkeletonRegion } from "@/components/ui/SkeletonRegion";
import { HOME_COPY } from "../copy";
import { DateGreeting } from "./DateGreeting";

// For the route's `loading.tsx`, mounted before the signed-in profile (and so the name the
// greeting needs) is known. Same block below the greeting as HomeLoading, without it.
export function HomeLoadingShell() {
  return (
    <div className="md:max-w-reading-max">
      <SkeletonRegion>
        <Skeleton shape="block" />
        <p className="text-body-lg-semibold">{HOME_COPY.exchangesTitle}</p>
        <Skeleton shape="row" />
        <Skeleton shape="row" />
        <Skeleton shape="row" />
        <p className="text-body-lg-semibold">{HOME_COPY.wishlistsTitle}</p>
        <Skeleton shape="row" />
      </SkeletonRegion>
    </div>
  );
}

// Board HomeState-loading: the date and greeting, then a block, three exchange rows and one wishlist row. SkeletonRegion already
// waits 300 ms and shows the slow line at 8 s (GC-006). WHY the greeting here is always the returning one: the data that tells a
// first-timer is not in yet; a first-timer sees it swap for "Welcome" when the content arrives (server-streamed, not a mismatch).
export function HomeLoading({ now, timeZone, name }: { now: Date; timeZone: string; name: string }) {
  return (
    <div className="flex flex-col gap-32 md:gap-40">
      <DateGreeting now={now} timeZone={timeZone} name={name} />
      <div className="md:max-w-reading-max">
        <SkeletonRegion>
          <Skeleton shape="block" />
          <p className="text-body-lg-semibold">{HOME_COPY.exchangesTitle}</p>
          <Skeleton shape="row" />
          <Skeleton shape="row" />
          <Skeleton shape="row" />
          <p className="text-body-lg-semibold">{HOME_COPY.wishlistsTitle}</p>
          <Skeleton shape="row" />
        </SkeletonRegion>
      </div>
    </div>
  );
}
