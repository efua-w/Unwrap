import { redirect } from "next/navigation";
import { VerifyEmailChangeForm } from "@/features/account/VerifyEmailChangeForm";
import { readEmailChangeCookie } from "@/lib/auth/email-change-cookie";
import { requireProfile } from "@/lib/auth/session";

// S43 Enter the code for the new email (GC-025, owner Q6: /profile/account/verify, so Back and a reload behave like sign-in's Verify). Reopens from
// the cookie the change-email step wrote. With no cookie (expired after 10 minutes, or never sent) there is nothing to verify, so it goes back to
// Change email.
export default async function VerifyEmailChangePage() {
  await requireProfile("/profile/account/verify");
  const state = await readEmailChangeCookie();
  if (!state) redirect("/profile/account/email");
  return <VerifyEmailChangeForm address={state.email} />;
}
