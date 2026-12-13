import { RouteLoading } from "@/components/layout/RouteLoading";
import { ActivityLoading } from "./page";

export default function Loading() {
  return (
    <RouteLoading>
      <div className="flex flex-col gap-24 md:max-w-reading-max">
        <ActivityLoading />
      </div>
    </RouteLoading>
  );
}
