import type { ReactNode } from "react";
import { cx } from "./cx";

type Props = {
  /** One plain sentence, such as "Ready for another round?". Copy comes from the caller's copy file. */
  prompt: string;
  /** The one next step, as a link-variant Button. */
  action: ReactNode;
  /** The close control, a sibling of the action (never inside it). The caller owns where a dismissal is remembered. */
  dismiss?: ReactNode;
  className?: string;
};

// Board UwCard kind "prompt" (HomeState-nowishlists, HomeState-pastonly): a bordered nudge with a sentence, a link and a close.
// WHY not EmptyState: that is a filled panel with a title for "there is nothing here"; this is a quiet invitation that can be
// dismissed. WHY the action and the dismiss are slots: the card stays a server component and knows nothing about storage.
export function PromptCard({ prompt, action, dismiss, className }: Props) {
  return (
    <div className={cx("flex items-center gap-12 rounded-2xl border-1 border-border-subtle p-16", className)}>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-4">
        <p className="break-words text-body-sm-regular text-text-secondary">{prompt}</p>
        {action}
      </div>
      {dismiss}
    </div>
  );
}
