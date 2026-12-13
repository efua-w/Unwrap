"use client";

import { useNetworkStatus } from "@/components/layout/NetworkStatusProvider";
import { HOME_COPY } from "../copy";
import { ReadinessBlock } from "@/features/participants/components/ReadinessBlock";

type Props = Omit<Parameters<typeof ReadinessBlock>[0], "online" | "afterNudge" | "metaPrefix">;

// Home's readiness block (GC-006, board HomeState-populated and -success): the shared block with its Home-only options on. WHY a
// wrapper: the block is shared with the exchange page, whose output must not change, and offline disables Nudge here only (AC-15).
export function HomeReadinessBlock(props: Props) {
  const { online } = useNetworkStatus();
  return (
    <ReadinessBlock
      {...props}
      online={online}
      metaPrefix={HOME_COPY.organiseMetaPrefix}
      afterNudge={{ participantsHref: `/exchanges/${props.exchangeId}/participants` }}
    />
  );
}
