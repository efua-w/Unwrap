import Link from "next/link";
import { Avatar } from "@/components/ui/Avatar";
import { Wordmark } from "@/components/ui/Wordmark";
import { PROFILE_HREF } from "./nav-items";
import type { ShellProfile } from "./Sidebar";
// WHY BackButton is its own module: it needs client code to go back through history (owner, 2026-12-07), and this file is
// imported by server components. Re-exported so every existing caller keeps working unchanged.
import { BackButton, type BackLink } from "./BackButton";

export { BackButton, type BackLink };

type Props = { variant?: "top"; profile: ShellProfile } | { variant: "back"; back: BackLink };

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
        <Wordmark height={31} />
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
