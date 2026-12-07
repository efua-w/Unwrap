import { DELETE_COPY } from "./account-copy";
import type { DeletionExchange, DeletionHandover } from "./types";

// GC-028, BC1: the pure rules of the Delete account sheet, kept out of the component so they can be tested. The database decides again
// (delete_my_account re-checks every choice in one transaction); nothing here is access control.

/** The exchanges the caller organises that someone could take over: one choice each before Delete is enabled (story edge case). */
export function needsChoice(plan: readonly DeletionExchange[]): DeletionExchange[] {
  return plan.filter((x) => x.youOrganise && x.candidates.length > 0);
}

/** A choice counts only if it names a person who is still one of that exchange's candidates. */
export function validChoice(x: DeletionExchange, choices: Readonly<Record<string, string>>): string | null {
  const member = choices[x.exchangeId];
  return member !== undefined && x.candidates.some((c) => c.memberId === member) ? member : null;
}

export function canDelete(plan: readonly DeletionExchange[], choices: Readonly<Record<string, string>>): boolean {
  return needsChoice(plan).every((x) => validChoice(x, choices) !== null);
}

/** The body of delete_my_account's p_handovers: {exchange, member} for each choice, nothing for exchanges that will be cancelled. */
export function toHandovers(plan: readonly DeletionExchange[], choices: Readonly<Record<string, string>>): DeletionHandover[] {
  return needsChoice(plan).flatMap((x) => {
    const member = validChoice(x, choices);
    return member === null ? [] : [{ exchange: x.exchangeId, member }];
  });
}

export type SummaryLine = { key: string; text: string };

// What Delete is about to do, in the boards' words in the future tense (P5, P6, P7). A hand-over line appears once the person is chosen.
// WHY the pair line names the organiser who will repair and never a pair: after a hand-over that is the person chosen here, otherwise the
// organiser now. Nobody is named as a giver or receiver (pair secrecy).
export function summaryLines(plan: readonly DeletionExchange[], choices: Readonly<Record<string, string>>): SummaryLine[] {
  const lines: SummaryLine[] = [];
  for (const x of plan) {
    if (x.youOrganise) {
      if (x.candidates.length === 0) {
        lines.push({ key: `${x.exchangeId}-cancel`, text: DELETE_COPY.willCancel(x.name) });
        continue;
      }
      const chosen = x.candidates.find((c) => c.memberId === validChoice(x, choices));
      if (!chosen) continue;
      lines.push({ key: `${x.exchangeId}-organise`, text: DELETE_COPY.willOrganise(chosen.name, x.name) });
      if (x.drawn) lines.push({ key: `${x.exchangeId}-pairs`, text: DELETE_COPY.fixPairs(x.name, chosen.name) });
    } else if (x.drawn) {
      lines.push({ key: `${x.exchangeId}-pairs`, text: DELETE_COPY.fixPairs(x.name, x.organiserName) });
    }
  }
  return lines;
}
