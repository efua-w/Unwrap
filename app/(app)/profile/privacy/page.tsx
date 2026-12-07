import { AppShell } from "@/components/layout/AppShell";
import { DataExportCard } from "@/features/account/DataExportCard";
import { DefaultVisibilityForm } from "@/features/account/DefaultVisibilityForm";
import { getDefaultVisibility, getExportAllowance, getMaskedEmail } from "@/features/account/queries";
import { WhoSeesWhat } from "@/features/account/WhoSeesWhat";
import { LoadError } from "@/features/wishlists/components/LoadError";
import { requireProfile } from "@/lib/auth/session";

// S45 Privacy (GC-027). Boards: Acc-Privacy-default, -link, -saveerror, -offline, -requested, -limit (m and d). Default for new wishlists,
// then "Your data" (an emailed copy, at most 3 a day) and "Who sees what". Back goes to Profile. The masked address and the allowance are
// read on the server. A load failure of either only drops the data card: the default and the explainer still work.
export default async function PrivacyPage() {
  const profile = await requireProfile("/profile/privacy");
  let initial;
  try {
    initial = await getDefaultVisibility();
  } catch {
    initial = null;
  }
  let exportCard: { masked: string; allowance: number | null } | null;
  try {
    const [masked, allowance] = await Promise.all([getMaskedEmail(), getExportAllowance()]);
    exportCard = { masked, allowance };
  } catch {
    exportCard = null;
  }
  return (
    <AppShell
      profile={{ name: profile.displayName }}
      hideTabs
      // Board Acc-Privacy-default: the back label is "Go back".
      back={{ label: "Go back", href: "/profile" }}
    >
      <div className="flex flex-col gap-32 md:max-w-dialog">
        <header className="flex flex-col gap-8">
          <h1 className="text-heading-1">Privacy</h1>
          <p className="text-body-base-regular text-text-secondary">Changes save as you make them.</p>
        </header>
        {initial === null ? (
          <LoadError title="We couldn't load your privacy settings." />
        ) : (
          <DefaultVisibilityForm initial={initial} />
        )}
        {exportCard === null ? null : <DataExportCard masked={exportCard.masked} allowance={exportCard.allowance} />}
        <WhoSeesWhat />
      </div>
    </AppShell>
  );
}
