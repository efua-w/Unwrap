"use client";

import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MouseEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { canGoBack } from "@/lib/navigation/can-go-back";

export type BackLink = { label: string; href: string };

/**
 * The labelled Back link (UwButton "back"). WHY a plain link with no background or hover fill: it only navigates, so it
 * must not look like a button (owner, 2026-11-09).
 *
 * WHY it goes back through history (owner, 2026-12-06, re-affirmed 2026-12-07, superseding the 2026-11-03 decision that
 * Back always went to the parent): the label says "Go back", so it must return to the page the person came from. The
 * desktop board Acc-Profile-default uses `history.back()` for the same reason.
 *
 * WHY it is still a real <a> with a real href, and still falls back to it: the href is what runs when the browser has no
 * Navigation API, when the entry behind us belongs to another site, and when this is the first page in the tab — so Back
 * can never throw someone out of the app, which is what the 2026-11-03 decision protected. It also keeps middle-click,
 * open-in-new-tab and a JS failure working. See `lib/navigation/can-go-back.ts` for why that check is the browser's job
 * and not ours, and open item 166 for the two attempts that got this wrong.
 */
export function BackButton({ back }: { back: BackLink }) {
  const router = useRouter();

  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    // WHY a modified click is left alone: the person is asking for a new tab or window, and the href is right for that.
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    const navigation = (window as unknown as { navigation?: Parameters<typeof canGoBack>[0] }).navigation;
    if (!canGoBack(navigation, window.location.origin)) return; // let the href take over
    event.preventDefault();
    router.back();
  }

  return (
    <Link
      href={back.href}
      onClick={onClick}
      className="inline-flex min-h-touch-target items-center gap-4 rounded-lg pr-4 text-body-sm-semibold text-text-default hover:underline focus-ring"
    >
      <Icon icon={CaretLeft} />
      {back.label}
    </Link>
  );
}
