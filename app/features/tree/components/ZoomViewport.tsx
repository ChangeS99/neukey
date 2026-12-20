import { useEffect, useRef } from "react";
import type React from "react";
import type { ReactNode } from "react";
import { CircleHelp, Maximize, Minus, Plus } from "lucide-react";
import type { ReactZoomPanPinchRef } from "react-zoom-pan-pinch";
import { TransformComponent, TransformWrapper, useControls } from "react-zoom-pan-pinch";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useViewportStore } from "@/lib/stores/viewport";
import { cn } from "@/lib/utils";
import { COMPACT_BELOW_SCALE, MAX_SCALE, MIN_SCALE } from "../utility/semantic-zoom";

const HELP_TEXT = "Click a box to expand it. Drag to pan, Ctrl + scroll or the buttons to zoom.";

/** Zoom buttons plus a `?` tooltip explaining how to move around the graph. */
function ZoomControls({
  width,
  height,
  frameRef,
  helpText,
}: {
  width: number;
  height: number;
  frameRef: React.RefObject<HTMLDivElement | null>;
  helpText: string;
}) {
  const { zoomIn, zoomOut, centerView } = useControls();
  const fitToView = () => {
    const el = frameRef.current;
    if (!el || width <= 0 || height <= 0) {
      centerView(1, 200);
      return;
    }
    const pad = 64;
    const scaleX = el.clientWidth / (width + pad);
    const scaleY = el.clientHeight / (height + pad);
    const fitScale = Math.min(1, Math.max(MIN_SCALE, Math.min(scaleX, scaleY)));
    centerView(fitScale, 200);
  };
  const btn = "rounded-md p-1.5 text-muted-foreground hover:bg-muted";
  return (
    <div className="absolute right-2 top-2 z-10 flex gap-0.5 rounded-lg border bg-background p-0.5">
      <button type="button" aria-label="Zoom out" className={btn} onClick={() => zoomOut(0.3)}>
        <Minus className="size-4" aria-hidden />
      </button>
      <button type="button" aria-label="Fit to view" className={btn} onClick={fitToView}>
        <Maximize className="size-4" aria-hidden />
      </button>
      <button type="button" aria-label="Zoom in" className={btn} onClick={() => zoomIn(0.3)}>
        <Plus className="size-4" aria-hidden />
      </button>
      <Tooltip>
        <TooltipTrigger asChild>
          <button type="button" aria-label="How to use the graph" className={btn}>
            <CircleHelp className="size-4" aria-hidden />
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom" align="end" className="max-w-56">
          {helpText}
        </TooltipContent>
      </Tooltip>
    </div>
  );
}

type Props = {
  width: number;
  height: number;
  /** Floating UI drawn over the canvas (not panned or zoomed), e.g. an empty-state card. */
  overlay?: ReactNode;
  /** Overrides the default full-page height of the canvas frame. */
  frameClassName?: string;
  /** Replaces the `?` tooltip text when the graph behaves differently. */
  helpText?: string;
  /** Zooms out once on mount so the whole graph fits the frame (never above 1x). */
  fitOnInit?: boolean;
  children: ReactNode;
};

/**
 * Pannable, zoomable canvas for the graph. Drag pans; Ctrl/Cmd + wheel, pinch
 * or the buttons zoom. Crossing the compact threshold flips the viewport store
 * so boxes can drop their detail. The canvas fills the viewport below the page
 * header by default, with a floor so it stays usable on short screens.
 */
export function ZoomViewport({
  width,
  height,
  overlay,
  frameClassName,
  helpText = HELP_TEXT,
  fitOnInit = false,
  children,
}: Props) {
  const setCompact = useViewportStore((s) => s.setCompact);
  const frame = useRef<HTMLDivElement>(null);
  const api = useRef<ReactZoomPanPinchRef>(null);
  const fitted = useRef(false);

  // Fit once, after the wrapper has initialized. Expanding a box later must
  // keep the user's current pan and zoom.
  useEffect(() => {
    if (!fitOnInit || fitted.current) return;
    const el = frame.current;
    if (!el || width <= 0 || height <= 0) return;
    const raf = requestAnimationFrame(() => {
      fitted.current = true;
      const pad = 64;
      const scaleX = el.clientWidth / (width + pad);
      const scaleY = el.clientHeight / (height + pad);
      const fitScale = Math.min(1, Math.max(MIN_SCALE, Math.min(scaleX, scaleY)));
      api.current?.centerView(fitScale, 0);
    });
    return () => cancelAnimationFrame(raf);
  }, [fitOnInit, width, height]);

  // Ctrl/Cmd + wheel (and trackpad pinch, which arrives the same way) must
  // zoom the graph, not the browser page. That needs a non-passive listener so
  // preventDefault works, which the library's own wheel handling doesn't give us.
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const t = api.current;
      if (!t) return;
      const { scale, positionX, positionY } = t.state;
      const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale * Math.exp(-e.deltaY * 0.0025)));
      const r = el.getBoundingClientRect();
      const cx = e.clientX - r.left;
      const cy = e.clientY - r.top;
      const k = next / scale;
      t.setTransform(cx - (cx - positionX) * k, cy - (cy - positionY) * k, next, 0);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  return (
    <div
      ref={frame}
      className={cn(
        "relative overflow-hidden rounded-xl border bg-muted/30",
        frameClassName ?? "h-[max(420px,calc(100dvh-13rem))]",
      )}
    >
      <TooltipProvider delayDuration={200}>
        <TransformWrapper
          ref={api}
          minScale={MIN_SCALE}
          maxScale={MAX_SCALE}
          initialScale={1}
          limitToBounds={false}
          centerOnInit
          doubleClick={{ disabled: true }}
          wheel={{ disabled: true }}
          panning={{ velocityDisabled: true, excluded: ["graph-box", "canvas-overlay"] }}
          onTransform={(_, state) => setCompact(state.scale < COMPACT_BELOW_SCALE)}
        >
          <ZoomControls width={width} height={height} frameRef={frame} helpText={helpText} />
          <TransformComponent wrapperStyle={{ width: "100%", height: "100%" }}>
            <div style={{ width, height }} className="relative m-8">
              {children}
            </div>
          </TransformComponent>
          {overlay && <div className="pointer-events-none absolute inset-0 z-10">{overlay}</div>}
        </TransformWrapper>
      </TooltipProvider>
    </div>
  );
}
