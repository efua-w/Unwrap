import { describe, expect, it } from "vitest";
import {
  DRAW_DUR,
  RING_DIAMETER,
  UNWRAP_DUR,
  ZOOM_START,
  drawFrame,
  eio,
  eo,
  hash,
  lerp,
  pickCircle,
  seg,
  textFrame,
  unwrapFrame,
} from "@/features/draw/motion";

// A repeatable "random": cycles through a fixed list.
function seq(...values: number[]): () => number {
  let k = 0;
  return () => values[k++ % values.length] as number;
}

describe("easing helpers", () => {
  it("seg clamps and eases hold their ends", () => {
    expect(seg(-1, 0, 2)).toBe(0);
    expect(seg(1, 0, 2)).toBe(0.5);
    expect(seg(5, 0, 2)).toBe(1);
    for (const f of [eo, eio]) {
      expect(f(0)).toBe(0);
      expect(f(1)).toBe(1);
    }
    expect(eio(0.5)).toBeCloseTo(0.5);
    expect(lerp(10, 20, 0.25)).toBe(12.5);
  });

  it("hash is in [0, 1) and repeatable", () => {
    for (let i = 0; i < 20; i += 1) {
      const h = hash(i);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThan(1);
      expect(hash(i)).toBe(h);
    }
  });
});

describe("unwrapFrame (part 1)", () => {
  it("starts untouched", () => {
    const f = unwrapFrame(0);
    expect(f.textOpacity).toBe(1);
    expect(f.ribbonOpacity).toBe(1);
    expect(f.textY).toBeCloseTo(0);
    expect(f.horizontalPct).toBeCloseTo(0);
    expect(f.verticalPct).toBeCloseTo(0);
  });

  it("fades the text out by 0.1875 s and moves it up 10", () => {
    const f = unwrapFrame(0.1875);
    expect(f.textOpacity).toBeCloseTo(0);
    expect(f.textY).toBeCloseTo(-10);
  });

  it("slides the horizontal ribbon over 0.625 s and the vertical one from 0.25 s to 0.875 s", () => {
    expect(unwrapFrame(0.625).horizontalPct).toBeCloseTo(-110);
    expect(unwrapFrame(0.25).verticalPct).toBeCloseTo(0);
    expect(unwrapFrame(0.875).verticalPct).toBeCloseTo(110);
    expect(unwrapFrame(0.4).verticalPct).toBeGreaterThan(0);
  });

  it("fades both ribbons between 0.875 s and 1.125 s and ends clear", () => {
    expect(unwrapFrame(0.875).ribbonOpacity).toBe(1);
    expect(unwrapFrame(1.125).ribbonOpacity).toBeCloseTo(0);
    expect(unwrapFrame(UNWRAP_DUR).ribbonOpacity).toBeCloseTo(0);
  });
});

describe("drawFrame (part 2)", () => {
  const target = { x: -300, y: 200, diameter: 100 };

  it("holds invisible for 0.1 s then fades the layer in over 0.6 s", () => {
    expect(drawFrame(0, 1, 6, 0, target).opacity).toBe(0);
    expect(drawFrame(0.1, 1, 6, 0, target).opacity).toBe(0);
    expect(drawFrame(0.7, 1, 6, 0, target).opacity).toBeCloseTo(1);
  });

  it("holds the ring still until 0.55 s, then turns it a full circle by 2.15 s", () => {
    const a = drawFrame(0.5, 1, 6, 0, target);
    const b = drawFrame(0.55, 1, 6, 0, target);
    expect(a.x).toBeCloseTo(b.x);
    expect(a.y).toBeCloseTo(b.y);
    const mid = drawFrame(1.35, 1, 6, 0, target);
    expect(Math.hypot(mid.x - b.x, mid.y - b.y)).toBeGreaterThan(1);
    // A whole turn: back where it began.
    const end = drawFrame(ZOOM_START, 1, 6, 0, target);
    expect(end.x).toBeCloseTo(b.x);
    expect(end.y).toBeCloseTo(b.y);
  });

  it("flies the matched avatar to the target between 2.15 s and 2.775 s, shrinking to the real size", () => {
    const before = drawFrame(ZOOM_START, 2, 6, 2, target);
    expect(before.diameter).toBe(RING_DIAMETER);
    const after = drawFrame(2.775, 2, 6, 2, target);
    expect(after.x).toBeCloseTo(target.x);
    expect(after.y).toBeCloseTo(target.y);
    expect(after.diameter).toBeCloseTo(target.diameter);
    expect(after.opacity).toBe(1);
    expect(drawFrame(DRAW_DUR, 2, 6, 2, target).x).toBeCloseTo(target.x);
  });

  it("shrinks the others to 112 and fades them out between 2.15 s and 2.525 s", () => {
    expect(drawFrame(ZOOM_START, 1, 6, 2, target).opacity).toBe(1);
    const end = drawFrame(2.525, 1, 6, 2, target);
    expect(end.diameter).toBeCloseTo(112);
    expect(end.opacity).toBeCloseTo(0);
  });
});

describe("textFrame", () => {
  it("brings the label in over 2.8375 to 3.0875 and the name over 3.025 to 3.3375", () => {
    expect(textFrame(2.8375)).toMatchObject({ labelOpacity: 0, labelY: 10, nameOpacity: 0, nameY: 14 });
    const mid = textFrame(3.0875);
    expect(mid.labelOpacity).toBe(1);
    expect(mid.labelY).toBe(0);
    expect(mid.nameOpacity).toBeGreaterThan(0);
    const end = textFrame(3.3375);
    expect(end.nameOpacity).toBe(1);
    expect(end.nameY).toBe(0);
  });
});

describe("pickCircle", () => {
  it("keeps everyone when there are few, with the matched person included once", () => {
    const { initials, matchedIndex } = pickCircle(["AB", "CD", "EF"], "CD", 8, seq(0.1, 0.9));
    expect([...initials].sort()).toEqual(["AB", "CD", "EF"]);
    expect(initials[matchedIndex]).toBe("CD");
  });

  it("takes out only one occurrence when two people share initials", () => {
    const { initials } = pickCircle(["JO", "JO", "AB"], "JO", 8, seq(0.3));
    expect(initials.filter((x) => x === "JO")).toHaveLength(2);
    expect(initials).toHaveLength(3);
  });

  it("adds the matched person when a stale list no longer holds them", () => {
    const { initials, matchedIndex } = pickCircle(["AB", "CD"], "ZZ", 8, seq(0.5));
    expect(initials).toHaveLength(3);
    expect(initials[matchedIndex]).toBe("ZZ");
  });

  it("caps the circle at 8 and keeps the matched person in it", () => {
    const others = Array.from({ length: 20 }, (_, i) => `P${i}`);
    for (let round = 0; round < 25; round += 1) {
      const { initials, matchedIndex } = pickCircle(others, "P7");
      expect(initials).toHaveLength(8);
      expect(initials[matchedIndex]).toBe("P7");
      expect(initials.filter((x) => x === "P7")).toHaveLength(1);
    }
  });

  it("still works with nobody else: just the matched person", () => {
    expect(pickCircle([], "AB")).toEqual({ initials: ["AB"], matchedIndex: 0 });
  });

  it("puts the matched person at the index the random number picks", () => {
    const first = pickCircle(["A", "B", "C"], "X", 8, seq(0, 0));
    expect(first.matchedIndex).toBe(0);
    const last = pickCircle(["A", "B", "C"], "X", 8, seq(0.999));
    expect(last.matchedIndex).toBe(3);
  });
});
