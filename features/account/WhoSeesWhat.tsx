import { ListRow } from "@/components/ui/ListRow";
import { WHO_SEES_COPY } from "./account-copy";

// GC-027 / S45 Privacy, "Who sees what": a read-only explainer, three rows and a footnote (board Acc-Privacy-default). The Organisers row says
// they see addresses, which the owner decision of 2026-11-15 made true; it also says "never who got whom". The footnote is GC-030's RAIDS line:
// deleting an attached list does not take it away from the giver, and the Privacy copy has to say so plainly.
export function WhoSeesWhat() {
  return (
    <section aria-labelledby="who-sees-what" className="flex flex-col gap-8">
      <h2 id="who-sees-what" className="text-body-lg-semibold">
        {WHO_SEES_COPY.title}
      </h2>
      <ul>
        {WHO_SEES_COPY.rows.map((row, index) => (
          <ListRow key={row.title} title={row.title} sub={row.sub} divider={index > 0} />
        ))}
      </ul>
      <p className="text-body-sm-regular text-text-muted">{WHO_SEES_COPY.footnote}</p>
    </section>
  );
}
