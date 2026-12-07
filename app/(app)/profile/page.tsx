import { AppShell } from "@/components/layout/AppShell";
import { ListRow } from "@/components/ui/ListRow";
import { PROFILE_COPY } from "@/features/account/account-copy";
import { LogOutButton } from "@/features/account/LogOutButton";
import { ProfileNameForm } from "@/features/account/ProfileNameForm";
import { getMaskedEmail } from "@/features/account/queries";
import { requireProfile } from "@/lib/auth/session";

// S42 Profile (GC-024). Boards: Acc-Profile-default-m and -d. The name (editable), the masked email, then Account, Notifications and
// Privacy in that order, then Log out. Not built: the photo button (slice 17, BC4) and the board's Phone row (not in v1, BC2).
// WHY the masked email is computed on the server: the page holds only "am•••••@gmail.com", never the address (AC-11).
export default async function ProfilePage() {
  const profile = await requireProfile("/profile");
  let masked: string | null;
  try {
    masked = await getMaskedEmail();
  } catch {
    masked = null;
  }
  return (
    <AppShell
      profile={{ name: profile.displayName }}
      hideTabs
      // Board Acc-Profile-default (-m and -d), re-read 2026-12-06: the label is "Go back", not the older
      // "Back to Exchanges" of the 2026-11-09 decision. Every Account-area board uses the same word, so the
      // four screens under /profile now match each other and the canvas.
      back={{ label: "Go back", href: "/exchanges" }}
    >
      <div className="flex flex-col items-start gap-32 md:max-w-dialog">
        <h1 className="text-heading-1">{PROFILE_COPY.title}</h1>
        <div className="w-full">
          <ProfileNameForm initialName={profile.displayName} />
        </div>
        <section aria-labelledby="sign-in-details" className="flex w-full flex-col gap-8">
          <h2 id="sign-in-details" className="text-body-lg-semibold">
            {PROFILE_COPY.signInTitle}
          </h2>
          {masked === null ? null : (
            <dl className="flex min-h-row items-center justify-between gap-16">
              <dt className="text-body-base-semibold">{PROFILE_COPY.emailRow}</dt>
              <dd className="break-all text-body-base-regular text-text-secondary">{masked}</dd>
            </dl>
          )}
          <p className="text-body-sm-regular text-text-muted">{PROFILE_COPY.signInNote}</p>
        </section>
        <section aria-labelledby="settings" className="flex w-full flex-col gap-8">
          <h2 id="settings" className="text-body-lg-semibold">
            {PROFILE_COPY.settingsTitle}
          </h2>
          <ul>
            <ListRow href="/profile/account" title={PROFILE_COPY.accountRow} sub={PROFILE_COPY.accountSub} />
            <ListRow href="/profile/notifications" title={PROFILE_COPY.notificationsRow} sub={PROFILE_COPY.notificationsSub} divider />
            <ListRow href="/profile/privacy" title={PROFILE_COPY.privacyRow} sub={PROFILE_COPY.privacySub} divider />
          </ul>
        </section>
        <LogOutButton />
      </div>
    </AppShell>
  );
}
