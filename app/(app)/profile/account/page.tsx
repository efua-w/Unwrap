import { AppShell } from "@/components/layout/AppShell";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { ACCOUNT_COPY } from "@/features/account/account-copy";
import { DeleteAccountSheet } from "@/features/account/DeleteAccountSheet";
import { EmailChangedToast } from "@/features/account/EmailChangedToast";
import { getDeletionPlan, getMaskedEmail } from "@/features/account/queries";
import { LoadError } from "@/features/wishlists/components/LoadError";
import { requireProfile } from "@/lib/auth/session";

// S43 Account (GC-025, GC-028). Boards: Acc-Account-default-m and -d, -emailchanged. Not built: the board's Phone section and its "never your
// phone" wording (phone is not in v1, owner 2026-11-03 and BC2). WHY the masked address and the exchange facts are read here, on the server:
// the page the browser gets holds no full address (AC-11), and the Delete sheet is given names and yes/no facts only.
export default async function AccountPage({ searchParams }: { searchParams: Promise<{ changed?: string }> }) {
  const profile = await requireProfile("/profile/account");
  const { changed } = await searchParams;
  let loaded: { masked: string; plan: Awaited<ReturnType<typeof getDeletionPlan>> } | null;
  try {
    const [masked, plan] = await Promise.all([getMaskedEmail(), getDeletionPlan()]);
    loaded = { masked, plan };
  } catch {
    loaded = null;
  }
  // Board Acc-Account-default: the back label is "Go back".
  return (
    <AppShell profile={{ name: profile.displayName }} hideTabs back={{ label: "Go back", href: "/profile" }}>
      <div className="flex flex-col gap-32 md:max-w-dialog">
        <h1 className="text-heading-1">{ACCOUNT_COPY.title}</h1>
        {loaded === null ? (
          <LoadError title={ACCOUNT_COPY.loadError} />
        ) : (
          <>
            {changed === "1" ? <EmailChangedToast masked={loaded.masked} /> : null}
            <dl className="flex min-h-row items-center justify-between gap-16">
              <dt className="text-body-base-semibold">{ACCOUNT_COPY.signsInWith}</dt>
              <dd className="text-body-base-regular text-text-secondary">{ACCOUNT_COPY.emailCode}</dd>
            </dl>
            <section aria-labelledby="account-email" className="flex flex-col gap-8">
              <h2 id="account-email" className="text-body-lg-semibold">
                {ACCOUNT_COPY.emailTitle}
              </h2>
              <div className="flex items-center justify-between gap-16">
                <p className="break-all text-body-base-regular">{loaded.masked}</p>
                <Button variant="link" href="/profile/account/email">
                  {ACCOUNT_COPY.change}
                </Button>
              </div>
              <Alert variant="privacy">{ACCOUNT_COPY.privacy}</Alert>
            </section>
            <section aria-labelledby="account-delete" className="flex flex-col items-start gap-8">
              <h2 id="account-delete" className="text-body-lg-semibold">
                {ACCOUNT_COPY.deleteTitle}
              </h2>
              <p className="text-body-sm-regular text-text-secondary">{ACCOUNT_COPY.deleteBody}</p>
              <DeleteAccountSheet plan={loaded.plan} />
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}
