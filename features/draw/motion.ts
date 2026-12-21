// GC-014 reveal motion: the frame-by-frame maths from the Motion artifact (docs/tasks/GC-014-reveal-motion.md). WHY pure and
// apart from the component: no DOM here, so a unit test can pin every timing. Lengths are in stage units (the stage is 1600 wide
// and 1200 high); the component scales them by the card's size.

export const STAGE_W = 1600;
export const STAGE_H = 1200;
export const RING_DIAMETER = 140;
export const RING_RADIUS = 320;
export const RING_RADIUS_JITTER = 40;
export const ANGLE_JITTER_DEG = 20;
export const OTHERS_END_DIAMETER = 112;

/** Part 1 (the unwrap) lasts this long, in seconds from the tap. */
export const UNWRAP_DUR = 1.125;
/** Part 2 (the draw) lasts this long, in seconds from its start. */
export const DRAW_DUR = 4.65;
export const HOLD_END = 0.55;
export const ROT_DUR = 1.6;
export const ZOOM_START = 2.15;
/** The most avatars the circle shows, the matched person included (D2). */
export const MAX_CIRCLE = 8;

export function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

/** 0 before a, 1 after b, a straight line between. */
export function seg(t: number, a: number, b: number): number {
  return clamp01((t - a) / (b - a));
}

/** Ease out (cubic). */
export function eo(x: number): number {
  return 1 - Math.pow(1 - x, 3);
}

/** Ease in-out (cubic). */
export function eio(x: number): number {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function lerp(a: number, b: number, x: number): number {
  return a + (b - a) * x;
}

/** A repeatable number in [0, 1) for an index, so the ring's jitter is the same on every run. */
export function hash(i: number): number {
  const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function shuffled<T>(items: readonly T[], rng: () => number): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const a = out[i] as T;
    out[i] = out[j] as T;
    out[j] = a;
  }
  return out;
}

/**
 * The initials in the circle (D1, D2): up to `max` avatars, the matched person always among them. `others` is everyone taking
 * part except the viewer, matched person included; one occurrence of `matched` is taken out (two people can share initials), and a
 * stale list that no longer holds it is fine. The matched person lands at a random place in the ring.
 */
export function pickCircle(
  others: readonly string[],
  matched: string,
  max: number = MAX_CIRCLE,
  rng: () => number = Math.random,
): { initials: string[]; matchedIndex: number } {
  const rest = others.slice();
  const at = rest.indexOf(matched);
  if (at >= 0) rest.splice(at, 1);
  const picked = shuffled(rest, rng).slice(0, Math.max(0, max - 1));
  const matchedIndex = Math.min(picked.length, Math.floor(rng() * (picked.length + 1)));
  picked.splice(matchedIndex, 0, matched);
  return { initials: picked, matchedIndex };
}

export type UnwrapFrame = {
  textOpacity: number;
  /** In pixels, 0 down to -10 is applied by the component as translateY. */
  textY: number;
  /** Percent of the ribbon's own length, negative: the horizontal ribbon slides left. */
  horizontalPct: number;
  /** Percent of the ribbon's own length: the vertical ribbon slides down. */
  verticalPct: number;
  ribbonOpacity: number;
};

/** Part 1, `t` seconds from the tap. */
export function unwrapFrame(t: number): UnwrapFrame {
  const text = eo(seg(t, 0, 0.1875));
  const h = eio(seg(t, 0, 0.625));
  const v = eio(seg(t, 0.25, 0.875));
  const fade = eo(seg(t, 0.875, 1.125));
  return {
    textOpacity: 1 - text,
    textY: -10 * text,
    horizontalPct: -h * 110,
    verticalPct: v * 110,
    ribbonOpacity: 1 - fade,
  };
}

export type Target = { x: number; y: number; diameter: number };

export type AvatarFrame = {
  /** Centre, in stage units from the stage centre. */
  x: number;
  y: number;
  diameter: number;
  opacity: number;
};

/** Where avatar `i` of `n` sits on the ring when the circle has turned by `spin` (0 to 1). */
export function ringPosition(i: number, n: number, spin: number): { x: number; y: number } {
  const angle = ((360 * i) / n + (hash(i) - 0.5) * 2 * ANGLE_JITTER_DEG) * (Math.PI / 180) + spin * 2 * Math.PI;
  const radius = RING_RADIUS + (hash(i + 37) - 0.5) * 2 * RING_RADIUS_JITTER;
  return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
}

/** Part 2, avatar `i` of `n`, `t` seconds from its start. `target` is where the real avatar sits in the Revealed layout. */
export function drawFrame(t: number, i: number, n: number, matchedIndex: number, target: Target): AvatarFrame {
  const layer = eo(seg(t, 0.1, 0.7));
  const spin = clamp01((t - HOLD_END) / ROT_DUR);
  const ring = ringPosition(i, n, spin);
  if (i === matchedIndex) {
    const p = eio(seg(t, ZOOM_START, 2.775));
    const diameter = lerp(RING_DIAMETER, target.diameter, p);
    return { x: lerp(ring.x, target.x, p), y: lerp(ring.y, target.y, p), diameter, opacity: layer };
  }
  const gone = eo(seg(t, ZOOM_START, 2.525));
  const diameter = lerp(RING_DIAMETER, OTHERS_END_DIAMETER, gone);
  return { x: ring.x, y: ring.y, diameter, opacity: layer * (1 - gone) };
}

export type TextFrame = { labelOpacity: number; labelY: number; nameOpacity: number; nameY: number };

/** The "You're buying for" line and the name rising in, part 2. Offsets are in pixels, ending at 0. */
export function textFrame(t: number): TextFrame {
  const label = eo(seg(t, 2.8375, 3.0875));
  const name = eo(seg(t, 3.025, 3.3375));
  return { labelOpacity: label, labelY: lerp(10, 0, label), nameOpacity: name, nameY: lerp(14, 0, name) };
}
