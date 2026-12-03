import { COMPLETE_COPY } from "../finish-copy";

// GCO-015 / GC-013 the "Finished" section of a complete exchange (boards Exchange-Detail-complete, Org-Complete-done). One component for both
// readers so the two lines cannot drift; only the sentence differs.
export function FinishedSection({ role }: { role: "organiser" | "member" }) {
  return (
    <section aria-labelledby="finished-heading" className="flex flex-col gap-8">
      <h2 id="finished-heading" className="text-heading-4">
        {COMPLETE_COPY.finishedTitle}
      </h2>
      <p className="text-body-base-regular text-text-secondary">
        {role === "organiser" ? COMPLETE_COPY.finishedOrganiser : COMPLETE_COPY.finishedMember}
      </p>
    </section>
  );
}
