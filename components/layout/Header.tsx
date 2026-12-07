import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { Avatar } from "@/components/ui/Avatar";
import { Icon } from "@/components/ui/Icon";
import { PROFILE_HREF } from "./nav-items";
import type { ShellProfile } from "./Sidebar";

export type BackLink = { label: string; href: string };

type Props = { variant?: "top"; profile: ShellProfile } | { variant: "back"; back: BackLink };

/** The labelled Back link (UwButton "back"). WHY a plain link with no background or hover fill:
 * it only navigates, so it must not look like a button (owner, 2026-11-09).
 *
 * WHY it goes to the parent page and not back through history (owner, 2026-11-03, re-affirmed 2026-12-06): it never
 * leaves the app, and a plain link needs no client code. The label is "Go back" on the Account screens because their
 * boards say so, but the destination is still the parent.
 *
 * Real history-back was attempted twice and is NOT built. Slice 0a built `history-depth.ts`, failed review three
 * rounds and was removed. Slice 16 tried again and gated on `window.history.state.idx`, which is a Pages Router
 * field the App Router never writes, so `router.back()` was unreachable and the behaviour silently stayed as it is
 * here (reviewer R2-1). Anything built next must handle entries reached by redirect(), `router.refresh()` rewriting
 * history state, hash entries from the Skip link, and `/profile/account/verify` redirecting forward when its cookie
 * has gone — which would make a real Back a dead press. See progress.md item 166.
 */
export function BackButton({ back }: { back: BackLink }) {
  return (
    <Link
      href={back.href}
      className="inline-flex min-h-touch-target items-center gap-4 rounded-lg pr-4 text-body-sm-semibold text-text-default hover:underline focus-ring"
    >
      <Icon icon={CaretLeft} />
      {back.label}
    </Link>
  );
}

// Below 768 only. From 768 the Sidebar carries the wordmark and profile, and Back sits inside the page.
export function Header(props: Props) {
  if (props.variant === "back") {
    return (
      <div className="pt-8 md:hidden">
        <header className="flex min-h-48 items-center gap-4 px-16">
          <BackButton back={props.back} />
        </header>
      </div>
    );
  }
  return (
    <div className="pt-16 md:hidden">
      <header className="flex h-48 items-center justify-between px-20">
        <p className="font-heading text-heading-4">Unwrap</p>
        <ProfileLink profile={props.profile} />
      </header>
    </div>
  );
}

export function ProfileLink({ profile }: { profile: ShellProfile }) {
  return (
    // WHY: a text name instead of aria-label, because the avatar shows initials and an aria-label
    // that does not contain the visible text fails WCAG 2.5.3 (found by axe).
    <Link href={PROFILE_HREF} className="rounded-full focus-ring">
      <Avatar name={profile.name} size="nav" decorative />
      <span className="sr-only">Profile and settings</span>
    </Link>
  );
}
