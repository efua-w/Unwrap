"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AVATAR_BASE, SIZE_CLASS, TONE_CLASS } from "@/components/ui/Avatar";
import { cx } from "@/components/ui/cx";
import { initials } from "@/components/ui/initials";
import { DRAW_DUR, STAGE_H, STAGE_W, UNWRAP_DUR, ZOOM_START, drawFrame, pickCircle, textFrame, unwrapFrame, type Target } from "../motion";
import { NAME_PLACEHOLDER, REVEAL_CARD, RevealedPerson, Ribbons } from "./RevealCardParts";

// WHY the real Avatar's own classes: every circle avatar is drawn at the landed size and only scaled, so the frame at the handover
// is the real Avatar's pixels (same border, font, weight), with no per-frame width, height or font-size.
const CIRCLE_AVATAR = cx(AVATAR_BASE, TONE_CLASS.default, SIZE_CLASS.profile);

type Props = {
  /** The card's usual two lines (exchange name, "waiting"). */
  checkText: ReactNode;
  /** The person's name once the server has answered, else null. WHY not initials from the parent: only the name is the one fact. */
  name: string | null;
  /** Initials of everyone else taking part (D1). Never names. */
  others: string[];
  /** The zoom has begun: the page below starts its cross-fade. */
  onZoom: () => void;
  /** The motion is over: the page swaps to the plain Revealed screen. */
  onDone: () => void;
};

type Circle = { initials: string[]; matchedIndex: number };
type Part2 = { start: number; target: Target; scale: number; cx: number; cy: number; base: number; zoomed: boolean };

// GC-014 reveal motion (docs/tasks/GC-014-reveal-motion.md; Motion artifact). Part 1 unties the ribbons at the tap. Part 2 draws
// the matched person out of a circle and flies them to the real avatar's place. WHY frames are written to the elements through
// refs and not React state: sixty renders a second would be wasted work, and the tokens check forbids inline style props
// (the values here are computed every frame, not design values). WHY part 2 waits for the name (D7): the matched person must be
// known before anyone appears in the circle, so the card holds empty until the server has answered.
export function RevealMotion({ checkText, name, others, onZoom, onDone }: Props) {
  const cardRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const horizontalRef = useRef<HTMLSpanElement>(null);
  const verticalRef = useRef<HTMLSpanElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const nameRef = useRef<HTMLSpanElement>(null);
  const avatarRefs = useRef<(HTMLSpanElement | null)[]>([]);

  const [circle, setCircle] = useState<Circle | null>(null);
  const nameLive = useRef<string | null>(name);
  const othersLive = useRef<string[]>(others);
  const callbacks = useRef({ onZoom, onDone });
  const part2 = useRef<Part2 | null>(null);
  const circleLive = useRef<Circle | null>(null);

  useEffect(() => {
    nameLive.current = name;
    othersLive.current = others;
    callbacks.current = { onZoom, onDone };
  });

  // Part 2 is armed once its avatars are in the page: measure the real avatar's place, then start its clock.
  useLayoutEffect(() => {
    circleLive.current = circle;
    const card = cardRef.current;
    const slot = slotRef.current;
    if (!circle || !card || !slot) return;
    const c = card.getBoundingClientRect();
    const s = slot.getBoundingClientRect();
    // WHY the smaller of the two ratios: the card is not always 4:3, and a ring sized by width alone would be cut off by a short card.
    const scale = Math.min(c.width / STAGE_W, c.height / STAGE_H);
    part2.current = {
      start: performance.now(),
      scale,
      cx: c.width / 2,
      cy: c.height / 2,
      base: s.width,
      target: { x: (s.left + s.width / 2 - c.left - c.width / 2) / scale, y: (s.top + s.height / 2 - c.top - c.height / 2) / scale, diameter: s.width / scale },
      zoomed: false,
    };
  }, [circle]);

  useEffect(() => {
    const t0 = performance.now();
    let decided = false;
    let raf = 0;

    const tick = (now: number) => {
      const t = (now - t0) / 1000;
      const u = unwrapFrame(Math.min(t, UNWRAP_DUR));
      if (textRef.current) {
        textRef.current.style.opacity = String(u.textOpacity);
        textRef.current.style.transform = `translateY(${u.textY}px)`;
      }
      if (horizontalRef.current) {
        horizontalRef.current.style.opacity = String(u.ribbonOpacity);
        horizontalRef.current.style.transform = `translateX(${u.horizontalPct}%)`;
      }
      if (verticalRef.current) {
        verticalRef.current.style.opacity = String(u.ribbonOpacity);
        verticalRef.current.style.transform = `translateY(${u.verticalPct}%)`;
      }

      // D7: the draw starts at the later of the unwrap's end and the answer.
      const answer = nameLive.current;
      if (!decided && t >= UNWRAP_DUR && answer !== null) {
        decided = true;
        setCircle(pickCircle(othersLive.current, initials(answer)));
      }

      const p = part2.current;
      if (p) {
        const t2 = (now - p.start) / 1000;
        if (t2 >= DRAW_DUR) {
          // Hand over to the real avatar: the copy that flew is hidden in the same frame the real one appears.
          if (slotRef.current) slotRef.current.style.opacity = "1";
          if (layerRef.current) layerRef.current.style.display = "none";
          callbacks.current.onDone();
          return;
        }
        if (!p.zoomed && t2 >= ZOOM_START) {
          p.zoomed = true;
          callbacks.current.onZoom();
        }
        applyDraw(t2, p);
      }
      raf = requestAnimationFrame(tick);
    };

    function applyDraw(t2: number, p: Part2) {
      const state = circleLive.current;
      if (!state) return;
      const n = state.initials.length;
      if (layerRef.current) layerRef.current.style.opacity = "1";
      state.initials.forEach((_, i) => {
        const el = avatarRefs.current[i];
        if (!el) return;
        const f = drawFrame(t2, i, n, state.matchedIndex, p.target);
        // WHY transform only: the box stays at its landed size and is scaled about its centre, so nothing re-lays out per frame.
        const k = (f.diameter * p.scale) / p.base;
        el.style.opacity = String(f.opacity);
        el.style.transform = `translate(${p.cx + f.x * p.scale - p.base / 2}px, ${p.cy + f.y * p.scale - p.base / 2}px) scale(${k})`;
      });
      const tf = textFrame(t2);
      if (labelRef.current) {
        labelRef.current.style.opacity = String(tf.labelOpacity);
        labelRef.current.style.transform = `translateY(${tf.labelY}px)`;
      }
      if (nameRef.current) {
        nameRef.current.style.opacity = String(tf.nameOpacity);
        nameRef.current.style.transform = `translateY(${tf.nameY}px)`;
      }
    }

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div ref={cardRef} className={`${REVEAL_CARD} grid`}>
      <Ribbons horizontalRef={horizontalRef} verticalRef={verticalRef} />
      <div ref={textRef} aria-hidden="true" className="relative col-start-1 row-start-1 flex flex-col gap-8 self-end">
        {checkText}
      </div>
      <div className="col-start-1 row-start-1 self-end">
        <RevealedPerson name={name ?? NAME_PLACEHOLDER} motion={{ slot: slotRef, label: labelRef, name: nameRef }} />
      </div>
      {circle ? (
        <div ref={layerRef} aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-0">
          {circle.initials.map((text, i) => (
            <span
              // WHY the index as key: the circle is fixed for the whole motion and nothing reorders.
              key={i}
              ref={(el) => {
                avatarRefs.current[i] = el;
              }}
              className={`${CIRCLE_AVATAR} absolute left-0 top-0`}
            >
              {text}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
