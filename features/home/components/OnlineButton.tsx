"use client";

import { Envelope, Plus } from "@phosphor-icons/react/dist/ssr";
import type { ReactNode } from "react";
import { useNetworkStatus } from "@/components/layout/NetworkStatusProvider";
import { Button } from "@/components/ui/Button";

// WHY a name and not an icon component: a component cannot cross from a server page into a client component.
const ICONS = { envelope: Envelope, plus: Plus } as const;

type Props = {
  href: string;
  variant?: "primary" | "brand" | "secondary";
  icon?: keyof typeof ICONS;
  fullWidth?: boolean;
  className?: string;
  children: ReactNode;
};

// A link Button that is disabled while offline (GC-006, boards HomeState-offline: the action card and the caught-up CTA read
// "disabled"). WHY a wrapper: the page is a server component and cannot know the network state.
export function OnlineButton({ icon, ...props }: Props) {
  const { online } = useNetworkStatus();
  return <Button {...props} icon={icon ? ICONS[icon] : undefined} disabled={!online} />;
}
