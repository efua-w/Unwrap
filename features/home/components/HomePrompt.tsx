import { Button } from "@/components/ui/Button";
import { PromptCard } from "@/components/ui/PromptCard";
import { cardKey } from "@/features/draw/card-dismiss";
import { CardDismissButton, CardGate } from "@/features/draw/components/CardDismiss";

type Props = {
  /** Which prompt: one remembered key each (owner Q4). */
  subject: "no-wishlists" | "another-round";
  prompt: string;
  linkLabel: string;
  href: string;
  /** The heading that takes focus once the card is dismissed. */
  focusId: string;
};

// A Home prompt card (boards HomeState-nowishlists, -pastonly) that a device can dismiss for good (GC-006, owner Q4).
// WHY the link and the close are siblings: a link can't contain a button. WHY the existing card gate: one device store, one rule.
export function HomePrompt({ subject, prompt, linkLabel, href, focusId }: Props) {
  const key = cardKey("prompt", subject);
  return (
    <CardGate cardKey={key}>
      <PromptCard
        prompt={prompt}
        action={
          <Button variant="link" href={href}>
            {linkLabel}
          </Button>
        }
        dismiss={<CardDismissButton cardKey={key} focusId={focusId} />}
      />
    </CardGate>
  );
}
