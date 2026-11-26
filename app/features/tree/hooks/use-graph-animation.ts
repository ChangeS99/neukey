import { useCallback, useEffect, useRef, useState } from "react";
import type { Point } from "@/lib/domain/graph-layout";
import { NODE_H, NODE_W } from "@/lib/domain/graph-layout";

type Animated = Point & { opacity: number };

const HALF_LIFE_MS = 70;
const EPSILON = 0.4;

export function connectorPath(a: Point, b: Point) {
  const x1 = a.x + NODE_W;
  const y1 = a.y + NODE_H / 2;
  const x2 = b.x;
  const y2 = b.y + NODE_H / 2;
  const mx = (x1 + x2) / 2;
  return `M${x1} ${y1}C${mx} ${y1},${mx} ${y2},${x2} ${y2}`;
}

/**
 * Animates graph boxes and their connectors without re-rendering React per
 * frame: a rAF loop eases each box toward its target and writes `transform`,
 * `opacity` and the connector `d` straight to the DOM. React only re-renders
 * when the set of boxes changes.
 *
 * New boxes grow out of their parent; removed boxes slide back into the
 * nearest visible ancestor, fade, and are then dropped.
 */
export function useGraphAnimation(targets: Record<string, Point>, parentOf: Readonly<Record<string, string | null>>) {
  const cur = useRef<Record<string, Animated>>({});
  const boxEls = useRef(new Map<string, HTMLElement>());
  const pathEls = useRef(new Map<string, SVGPathElement>());
  const [, rerender] = useState(0);

  // Seed new boxes during render so the first paint (and SSR) has positions.
  const first = Object.keys(cur.current).length === 0;
  for (const id of Object.keys(targets)) {
    if (cur.current[id]) continue;
    const parent = parentOf[id] ? cur.current[parentOf[id]] : undefined;
    cur.current[id] = first || !parent ? { ...targets[id], opacity: 1 } : { x: parent.x, y: parent.y, opacity: 0 };
  }

  const registerBox = useCallback((id: string, el: HTMLElement | null) => {
    if (el) boxEls.current.set(id, el);
    else boxEls.current.delete(id);
  }, []);
  const registerPath = useCallback((id: string, el: SVGPathElement | null) => {
    if (el) pathEls.current.set(id, el);
    else pathEls.current.delete(id);
  }, []);

  const frame = useRef(0);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const anchorFor = (id: string): Point | undefined => {
      for (let p = parentOf[id]; p; p = parentOf[p]) if (targets[p]) return targets[p];
      return undefined;
    };

    const paint = () => {
      for (const [id, el] of boxEls.current) {
        const c = cur.current[id];
        if (!c) continue;
        el.style.transform = `translate(${c.x}px, ${c.y}px)`;
        el.style.opacity = String(c.opacity);
        // Fading boxes (entering or leaving) shouldn't catch clicks.
        el.style.pointerEvents = c.opacity < 0.5 ? "none" : "";
      }
      for (const [id, el] of pathEls.current) {
        const c = cur.current[id];
        const p = parentOf[id] ? cur.current[parentOf[id]] : undefined;
        if (!c || !p) continue;
        el.setAttribute("d", connectorPath(p, c));
        el.setAttribute("opacity", String(Math.min(p.opacity, c.opacity)));
      }
    };

    let last = performance.now();
    const step = (now: number) => {
      const k = 1 - 2 ** (-(now - last) / HALF_LIFE_MS);
      last = now;
      let moving = false;
      let dropped = false;
      for (const [id, c] of Object.entries(cur.current)) {
        const live = targets[id];
        const goal = live ?? anchorFor(id) ?? c;
        const goalOpacity = live ? 1 : 0;
        if (reduce) {
          if (!live) {
            delete cur.current[id];
            dropped = true;
          } else cur.current[id] = { ...goal, opacity: 1 };
          continue;
        }
        const x = c.x + (goal.x - c.x) * k;
        const y = c.y + (goal.y - c.y) * k;
        const opacity = c.opacity + (goalOpacity - c.opacity) * k;
        const settled =
          Math.abs(goal.x - x) < EPSILON && Math.abs(goal.y - y) < EPSILON && Math.abs(goalOpacity - opacity) < 0.02;
        if (!live && (settled || opacity < 0.05)) {
          delete cur.current[id];
          dropped = true;
        } else if (settled) cur.current[id] = { ...goal, opacity: goalOpacity };
        else {
          cur.current[id] = { x, y, opacity };
          moving = true;
        }
      }
      paint();
      if (dropped) rerender((n) => n + 1);
      if (moving) frame.current = requestAnimationFrame(step);
    };
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame.current);
  }, [targets, parentOf]);

  return { positions: cur.current, registerBox, registerPath };
}
