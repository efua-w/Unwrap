import type { Ref } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { DRAW_COPY } from "../copy";

// The pieces the Reveal card is made of (boards Exchange-Reveal-before, -revealed). WHY shared: the plain card, the card that
// plays the motion and the Revealed card must line up to the pixel, or the avatar would jump when the motion hands over.
// WHY pt-80 below md: the person block (80 avatar + 8 + 21 label + 8 + 39 name) sets the height, so 80 + 156 + 24 = 260, the
// board's card height; from md the 48px name makes 120 + 179 + 24 ≈ 320 (boards Exchange-Reveal-before/-revealed, review R2-1).
export const REVEAL_CARD = "relative overflow-hidden rounded-2xl bg-surface-inverse px-24 pb-24 pt-80 md:pt-120";

export function Ribbons({ horizontalRef, verticalRef }: { horizontalRef?: Ref<HTMLSpanElement>; verticalRef?: Ref<HTMLSpanElement> }) {
  return (
    <>
      <span ref={verticalRef} aria-hidden="true" className="absolute inset-y-0 right-64 w-12 bg-surface-brand" />
      <span ref={horizontalRef} aria-hidden="true" className="absolute inset-x-0 top-40 h-12 bg-surface-brand" />
    </>
  );
}

export type PersonMotionRefs = {
  slot?: Ref<HTMLDivElement>;
  label?: Ref<HTMLSpanElement>;
  name?: Ref<HTMLSpanElement>;
};

/** A line of height with no text, so the name's line has its size before the name is known. */
// WHY fromCharCode: a literal no-break space looks like a space and can be normalised away by tooling (review R2-2).
export const NAME_PLACEHOLDER = String.fromCharCode(0xa0);

// WHY a card sizer: the card is one grid cell holding the check text and the person, so its height is the taller of the two from
// before the tap to the end (no jump at the tap, when the name arrives or at the handover). Before the tap the person is not
// known (AC-12), so this is a name-less copy of the block, invisible and hidden from assistive tech.
export function PersonSizer() {
  return (
    <div aria-hidden="true" className="invisible col-start-1 row-start-1 self-end">
      <RevealedPerson name={NAME_PLACEHOLDER} motion={{}} />
    </div>
  );
}

// The person on the dark card: avatar, "You're buying for", name. With `motion` the pieces start invisible and the motion
// brings them in, the whole block is hidden from assistive tech (the real heading takes focus at the handover), and the heading
// is a plain block (the page's h1 is still the privacy check until the motion is done).
export function RevealedPerson({
  name,
  headingRef,
  motion,
}: {
  name: string;
  headingRef?: Ref<HTMLHeadingElement>;
  motion?: PersonMotionRefs;
}) {
  const label = (
    <span ref={motion?.label} className={`text-body-sm-semibold text-text-brand-inverse${motion ? " opacity-0" : ""}`}>
      {DRAW_COPY.buyingFor}
    </span>
  );
  const person = (
    <span ref={motion?.name} className={`break-words font-heading text-heading-1 text-text-inverse${motion ? " opacity-0" : ""}`}>
      {name}
    </span>
  );
  return (
    // WHY centred: owner decision 2026-12-20 (D8) overrides the left-aligned Revealed boards; the motion lands on the measured slot.
    <div aria-hidden={motion ? "true" : undefined} className="relative flex flex-col items-center gap-8 text-center">
      <div ref={motion?.slot} className={motion ? "opacity-0" : undefined}>
        <Avatar name={name} size="profile" decorative />
      </div>
      {motion ? (
        <div className="flex flex-col items-center gap-8">
          {label}
          {person}
        </div>
      ) : (
        <h1 ref={headingRef} tabIndex={-1} className="flex flex-col items-center gap-8 focus:outline-none">
          {label}
          {person}
        </h1>
      )}
    </div>
  );
}
