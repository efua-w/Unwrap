import type { HandOverCandidate } from "@/features/exchanges/types";

// GC-028: what the Delete account sheet is given. WHY these fields and no more: names and yes/no facts about the caller's OWN live exchanges.
// No address, no pair, and no person except the candidates the organiser already sees in the hand-over picker (owner C1).
export type DeletionExchange = {
  exchangeId: string;
  name: string;
  /** The caller organises it, so they must choose a new organiser (or it is cancelled when nobody can take over). */
  youOrganise: boolean;
  /** Drawn and the caller takes part: leaving needs a repair, which the organiser does blind. */
  drawn: boolean;
  /** People who could take over. Empty for an exchange the caller does not organise. */
  candidates: readonly HandOverCandidate[];
  /** The organiser's display name now (the caller's own, when they organise it). */
  organiserName: string;
};

export type DeletionHandover = { exchange: string; member: string };
