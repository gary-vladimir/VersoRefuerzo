"use client";

// The canvas behind "Mi verso universo". Owns sizing, the frame loop and, when
// `interactive`, the gestures: drag to pan, pinch or wheel to zoom, tap to
// select, arrow keys to walk from star to star. What it paints lives in
// lib/sky/draw.ts.

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import type { Constellation, Star } from "@/lib/sky/buildSky";
import { CHAPTER_POINTS } from "@/lib/sky/layout";
import { drawSky, FULL_VIEW, INTRO_MS, toSky, type Scene, type Selection, type View } from "@/lib/sky/draw";

export type SkyCanvasHandle = {
  zoomBy: (factor: number) => void;
  replay: () => void;
};

type Props = {
  stars: Star[];
  constellations: Constellation[];
  locale: "es" | "en";
  label: string;
  interactive?: boolean;
  activeConstellation?: string | null;
  selection?: Selection | null;
  onSelect?: (s: Selection | null) => void;
  // Height in pixels that overlays cover at each end.
  insetTop?: number;
  insetBottom?: number;
  ref?: Ref<SkyCanvasHandle>;
};

const MAX_SCALE = 9;
const TAP_SLOP = 6;
const STAR_REACH = 26;

export function SkyCanvas({
  stars,
  constellations,
  locale,
  label,
  interactive = false,
  activeConstellation = null,
  selection = null,
  onSelect,
  insetTop = 0,
  insetBottom = 0,
  ref,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // Where the camera is, and where it is gliding to.
  const viewRef = useRef<View>(FULL_VIEW);
  const targetRef = useRef<View>(FULL_VIEW);
  const startRef = useRef<number | null>(null);
  const busyUntilRef = useRef(0);
  const sizeRef = useRef({ width: 0, height: 0, centerY: 0, radius: 1 });

  // The frame loop reads the latest props without restarting.
  const propsRef = useRef({ stars, constellations, locale, activeConstellation, selection });
  propsRef.current = { stars, constellations, locale, activeConstellation, selection };

  function moveTo(next: View, instant = false) {
    const scale = Math.min(MAX_SCALE, Math.max(1, next.scale));
    // The further in, the further you may wander; zoomed out it recenters.
    const reach = 1 - 1 / scale;
    const clampAxis = (n: number) => Math.max(-reach, Math.min(reach, n));
    const view = { scale, x: clampAxis(next.x), y: clampAxis(next.y) };
    targetRef.current = view;
    if (instant) viewRef.current = view;
    busyUntilRef.current = performance.now() + 1200;
  }

  useImperativeHandle(ref, () => ({
    zoomBy: (factor) => moveTo({ ...targetRef.current, scale: targetRef.current.scale * factor }),
    replay: () => {
      startRef.current = null;
      busyUntilRef.current = performance.now() + INTRO_MS + 500;
    },
  }));

  // Choosing a constellation flies the camera to frame it.
  useEffect(() => {
    if (!interactive) return;
    const ids = constellations.find((c) => c.id === activeConstellation)?.starIds;
    const members = stars.filter((s) => ids?.includes(s.id));
    if (members.length === 0) {
      moveTo(FULL_VIEW);
      return;
    }
    const xs = members.map((s) => s.x);
    const ys = members.map((s) => s.y);
    const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 0.25);
    moveTo({
      scale: 1.35 / span,
      x: (Math.max(...xs) + Math.min(...xs)) / 2,
      y: (Math.max(...ys) + Math.min(...ys)) / 2,
    });
    // Only a new choice moves the camera, not a data refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConstellation]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const font = getComputedStyle(canvas).fontFamily;
    let frame = 0;
    let raf = 0;
    let before = performance.now();

    const paint = (time: number) => {
      const scene: Scene = { ...propsRef.current, ...sizeRef.current, view: viewRef.current, font, time };
      drawSky(ctx, scene);
    };

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      frame += 1;
      startRef.current ??= now;
      const time = now - startRef.current;
      const v = viewRef.current;
      const goal = targetRef.current;
      // By the clock, not by the frame, so every screen glides equally fast.
      const ease = reduced ? 1 : 1 - Math.exp(-Math.max(0, now - before) / 95);
      before = now;
      viewRef.current = {
        scale: v.scale + (goal.scale - v.scale) * ease,
        x: v.x + (goal.x - v.x) * ease,
        y: v.y + (goal.y - v.y) * ease,
      };
      // Idle twinkling does not need sixty frames a second.
      const idle = time > INTRO_MS && now > busyUntilRef.current;
      if (idle && frame % 3 !== 0) return;
      paint(reduced ? Infinity : time);
      // The preview settles into a still picture once it has opened.
      if (!interactive && (reduced || time > INTRO_MS + 500)) cancelAnimationFrame(raf);
    };

    const resize = () => {
      const { width, height } = canvas.getBoundingClientRect();
      if (width === 0 || height === 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const free = height - insetTop - insetBottom;
      sizeRef.current = {
        width,
        height,
        centerY: insetTop + free / 2,
        radius: Math.max(40, Math.min(width, free) / 2 - 10),
      };
      const elapsed = startRef.current === null ? 0 : performance.now() - startRef.current;
      paint(reduced ? Infinity : elapsed);
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    raf = requestAnimationFrame(loop);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
    };
    // A finished preview has no loop running, so new stars restart it; the
    // clock is kept, which paints the final picture without replaying.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interactive, insetTop, insetBottom, interactive ? null : stars]);

  // Gestures. Attached by hand because React registers wheel listeners as
  // passive, which would let the page scroll while the sky zooms.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !interactive) return;
    const pointers = new Map<number, { x: number; y: number }>();
    let travelled = 0;
    let pinched = false;

    const local = (e: { clientX: number; clientY: number }) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    // Zoom while keeping the sky under (px, py) where it is.
    const zoomAt = (px: number, py: number, factor: number, instant: boolean) => {
      const from = { ...sizeRef.current, view: targetRef.current };
      const anchor = toSky(from, px, py);
      const scale = Math.min(MAX_SCALE, Math.max(1, from.view.scale * factor));
      const k = from.radius * scale;
      moveTo(
        { scale, x: anchor.x - (px - from.width / 2) / k, y: anchor.y - (py - from.centerY) / k },
        instant,
      );
    };

    const down = (e: PointerEvent) => {
      if (pointers.size === 0) {
        travelled = 0;
        pinched = false;
      }
      pointers.set(e.pointerId, local(e));
      canvas.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const before = pointers.get(e.pointerId);
      if (!before) return;
      const after = local(e);
      travelled += Math.hypot(after.x - before.x, after.y - before.y);
      const other = [...pointers].find(([id]) => id !== e.pointerId)?.[1];
      pointers.set(e.pointerId, after);
      if (other) {
        pinched = true;
        const was = Math.hypot(before.x - other.x, before.y - other.y);
        const is = Math.hypot(after.x - other.x, after.y - other.y);
        if (was > 0) zoomAt((after.x + other.x) / 2, (after.y + other.y) / 2, is / was, true);
      } else if (travelled > TAP_SLOP) {
        const v = targetRef.current;
        const k = sizeRef.current.radius * v.scale;
        moveTo({ ...v, x: v.x - (after.x - before.x) / k, y: v.y - (after.y - before.y) / k }, true);
      }
    };
    const up = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId)) return;
      if (e.type === "pointerup" && !pinched && travelled <= TAP_SLOP) {
        const at = local(e);
        onSelect?.(pick(propsRef.current.stars, { ...sizeRef.current, view: viewRef.current }, at.x, at.y));
      }
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const at = local(e);
      zoomAt(at.x, at.y, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), false);
    };

    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("wheel", wheel, { passive: false });
    return () => {
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("wheel", wheel);
    };
  }, [interactive, onSelect]);

  function onKeyDown(e: React.KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (step && stars.length > 0) {
      e.preventDefault();
      const at = selection?.kind === "star" ? stars.findIndex((s) => s.id === selection.id) : -1;
      const next = stars[at < 0 ? (step > 0 ? 0 : stars.length - 1) : (at + step + stars.length) % stars.length]!;
      onSelect?.({ kind: "star", id: next.id });
      if (targetRef.current.scale > 1.2) moveTo({ ...targetRef.current, x: next.x, y: next.y });
    } else if (e.key === "+" || e.key === "=") {
      moveTo({ ...targetRef.current, scale: targetRef.current.scale * 1.5 });
    } else if (e.key === "-") {
      moveTo({ ...targetRef.current, scale: targetRef.current.scale / 1.5 });
    } else if (e.key === "Escape") {
      onSelect?.(null);
    }
  }

  return (
    <canvas
      ref={canvasRef}
      role={interactive ? "application" : "img"}
      aria-label={label}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={interactive ? onKeyDown : undefined}
      style={{
        display: "block",
        width: "100%",
        height: "100%",
        fontFamily: "var(--font-display)",
        touchAction: interactive ? "none" : undefined,
        cursor: interactive ? "grab" : undefined,
      }}
    />
  );
}

// What was tapped: the closest star within reach, else the closest chapter.
function pick(
  stars: readonly Star[],
  scene: Pick<Scene, "width" | "centerY" | "radius" | "view">,
  px: number,
  py: number,
): Selection | null {
  const at = toSky(scene, px, py);
  const k = scene.radius * scene.view.scale;
  const nearest = (points: readonly { x: number; y: number }[], reach: number) => {
    let best = -1;
    let bestD = reach / k;
    points.forEach((p, i) => {
      const d = Math.hypot(p.x - at.x, p.y - at.y);
      if (d < bestD) {
        best = i;
        bestD = d;
      }
    });
    return best;
  };
  const star = nearest(stars, STAR_REACH);
  if (star >= 0) return { kind: "star", id: stars[star]!.id };
  const chapter = nearest(CHAPTER_POINTS, STAR_REACH);
  return chapter >= 0 ? { kind: "chapter", index: chapter } : null;
}
