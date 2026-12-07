import { redirect } from "next/navigation";
import { ChangeEmailForm } from "@/features/account/ChangeEmailForm";
import { getMaskedEmail } from "@/features/account/queries";
import { requireProfile } from "@/lib/auth/session";

// S43 Change email (GC-025). Boards: Acc-Email-default-m and -d, -inuse. The current address is masked on the server. A read that fails sends the
// person back to Account, whose own load error offers Try again, rather than showing a form that cannot say which address is changing.
export default async function ChangeEmailPage() {
  await requireProfile("/profile/account/email");
  let masked: string;
  try {
    masked = await getMaskedEmail();
  } catch {
    redirect("/profile/account");
  }
  return <ChangeEmailForm masked={masked} />;
}
