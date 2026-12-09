"use client";

import { useEffect, useState, type ReactNode } from "react";
import { initialCollapse, nextCollapsed, type CollapseState } from "@/lib/ui/collapse";

type Props = { label: string; className: string; children: ReactNode };

const MD_UP = "(min-width: 48rem)"; // the md breakpoint, as usePicker

// The ActionCard tray's shell (GC-006 In scope): below 768 the card shrinks to its button while the page scrolls down and
// comes back on a scroll up, at the top or at the bottom. WHY a client child and not the card itself: the card stays a server
// component (its icon is a component reference). The children carry `group-data-collapsed:` classes that hide the words.
// WHY collapsed is out of the accessibility tree (display: none on the words only): the button stays full width, visible and
// tappable, and the landmark keeps its name. WHY focus inside forces it open (WCAG 2.4.7, 2.4.11): a collapse must never drop or
// cover the focused control. WHY the first state is expanded: the server render and first paint match, so nothing mismatches.
export function TrayCollapse({ label, className, children }: Props) {
  const [state, setState] = useState<CollapseState>(initialCollapse);
  const [focusWithin, setFocusWithin] = useState(false);

  useEffect(() => {
    const query = window.matchMedia(MD_UP);
    let frame = 0;
    let current = initialCollapse;

    const apply = () => {
      frame = 0;
      const maxY = document.documentElement.scrollHeight - window.innerHeight;
      current = nextCollapsed(current, window.scrollY, maxY);
      setState(current);
    };
    const onScroll = () => {
      if (frame === 0) frame = requestAnimationFrame(apply);
    };
    const stop = () => {
      window.removeEventListener("scroll", onScroll);
      if (frame !== 0) cancelAnimationFrame(frame);
      frame = 0;
    };
    const sync = () => {
      stop();
      current = initialCollapse;
      setState(initialCollapse);
      // From 768 the card is a banner and nothing listens.
      if (!query.matches) window.addEventListener("scroll", onScroll, { passive: true });
    };
    sync();
    query.addEventListener("change", sync);
    return () => {
      query.removeEventListener("change", sync);
      stop();
    };
  }, []);

  const collapsed = state.collapsed && !focusWithin;
  return (
    <aside
      aria-label={label}
      data-collapsed={collapsed ? "" : undefined}
      onFocus={() => setFocusWithin(true)}
      onBlur={() => setFocusWithin(false)}
      className={className}
    >
      {children}
    </aside>
  );
}
