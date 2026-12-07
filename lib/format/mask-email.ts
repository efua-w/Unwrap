// GC-024, GC-025, GC-027: the masked address on Profile, Account, Privacy and Change email, "am•••••@gmail.com" (board Acc-*): the
// first two characters, five bullets, then the domain. WHY a fixed number of bullets: the mask must not reveal how long the name is.
// WHY computed on the server (AC-11): the page the browser receives holds only the masked text, never the address.
const BULLETS = "•••••";

export function maskEmail(address: string): string {
  const at = address.lastIndexOf("@");
  if (at < 1) return BULLETS;
  const local = address.slice(0, at);
  const domain = address.slice(at);
  // WHY at least one character stays hidden: a short name would otherwise show whole. The old `Math.max(1, …)` floor meant a
  // one-letter name ("a@x.com") still showed in full, which the comment claimed it did not. Showing nothing is right there:
  // the bullets alone are a truthful mask. Whole characters, so an accented or emoji letter is never cut in half.
  const chars = Array.from(local);
  const shown = chars.slice(0, Math.min(2, chars.length - 1)).join("");
  return `${shown}${BULLETS}${domain}`;
}
