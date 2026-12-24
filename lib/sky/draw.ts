// Paints the sky onto a 2D canvas. One function serves the interactive view,
// the Home preview and the shareable picture, so all three always agree.
// It knows nothing about React, pointers or the DOM.

import { CHAPTERS } from "@/lib/bible/chapters";
import { bookName } from "@/lib/bible/reference";
import { COLLECTION_COLORS, type CardColorId } from "@/lib/catalog";
import { BOOK_ANCHORS, CHAPTER_POINTS, CHAPTER_SECTIONS, constellationLines, type Section } from "./layout";
import type { Constellation, Star } from "./buildSky";

// Zoom and pan. `scale` 1 fits the whole galaxy; `x` and `y` are the sky
// coordinates shown at the center of the canvas.
export type View = { scale: number; x: number; y: number };
export const FULL_VIEW: View = { scale: 1, x: 0, y: 0 };

export type Selection = { kind: "star"; id: string } | { kind: "chapter"; index: number };

export type Scene = {
  width: number;
  height: number;
  // Where the middle of the view lands vertically: the center of the canvas,
  // or of the part that overlays leave free.
  centerY: number;
  // Galaxy radius in pixels at scale 1.
  radius: number;
  view: View;
  stars: readonly Star[];
  constellations: readonly Constellation[];
  activeConstellation: string | null;
  selection: Selection | null;
  locale: "es" | "en";
  font: string;
  // Milliseconds since the sky was opened: drives the opening animation and
  // the twinkle. Infinity draws the finished, still sky.
  time: number;
};

export const INTRO_MS = 2600;
const INTRO_DUST_MS = 1500;

// The card colors, lightened so they glow on a night background (the
// "midnight" card would otherwise be invisible here).
const STAR_RGB: Record<CardColorId, string> = {
  indigo: "165,180,252",
  violet: "196,181,253",
  rose: "249,168,212",
  amber: "252,211,77",
  emerald: "110,231,183",
  sky: "125,211,252",
  crimson: "252,165,165",
  midnight: "199,210,254",
};

export const SECTION_COLOR: Record<Section, string> = {
  law: "#fcd34d",
  history: "#fda4af",
  poetry: "#c4b5fd",
  prophets: "#93c5fd",
  gospels: "#fef3c7",
  letters: "#6ee7b7",
  revelation: "#f9a8d4",
};

// Zoom levels at which names and numbers appear.
const BOOK_NAMES_FROM = 1.7;
const STAR_NAMES_FROM = 2.6;
const CHAPTER_NUMBERS_FROM = 5;

type Camera = Pick<Scene, "width" | "centerY" | "radius" | "view">;

export function toScreen(scene: Camera, x: number, y: number) {
  const k = scene.radius * scene.view.scale;
  return {
    x: scene.width / 2 + (x - scene.view.x) * k,
    y: scene.centerY + (y - scene.view.y) * k,
  };
}

export function toSky(scene: Camera, px: number, py: number) {
  const k = scene.radius * scene.view.scale;
  return {
    x: (px - scene.width / 2) / k + scene.view.x,
    y: (py - scene.centerY) / k + scene.view.y,
  };
}

export function drawSky(ctx: CanvasRenderingContext2D, scene: Scene): void {
  const { width, height, radius, view, stars, time } = scene;
  const still = !Number.isFinite(time);
  const zoom = Math.sqrt(view.scale);
  // Star sizes follow the size of the drawing, so a large picture does not
  // end up with pinpricks.
  const unit = Math.max(0.8, radius / 190);
  const visible = (p: { x: number; y: number }, pad = 40) =>
    p.x > -pad && p.y > -pad && p.x < width + pad && p.y < height + pad;

  ctx.clearRect(0, 0, width, height);
  ctx.save();

  // Glow at the center of the galaxy, where Genesis begins.
  const center = toScreen(scene, 0, 0);
  const glowRadius = radius * view.scale;
  const glow = ctx.createRadialGradient(center.x, center.y, 0, center.x, center.y, glowRadius);
  glow.addColorStop(0, "rgba(253,230,138,0.20)");
  glow.addColorStop(0.18, "rgba(167,139,250,0.17)");
  glow.addColorStop(0.6, "rgba(99,102,241,0.09)");
  glow.addColorStop(1, "rgba(99,102,241,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Dust: one speck per chapter, appearing from Genesis outward.
  const shown = still ? CHAPTERS.length : Math.min(1, time / INTRO_DUST_MS) * CHAPTERS.length;
  const speck = 1.25 * unit * zoom;
  for (let i = 0; i < shown; i++) {
    const p = toScreen(scene, CHAPTER_POINTS[i]!.x, CHAPTER_POINTS[i]!.y);
    if (!visible(p, 4)) continue;
    const shimmer = still ? 0 : 0.12 * Math.sin(time / 900 + i * 1.7);
    ctx.globalAlpha = 0.34 + 0.16 * Math.sin(i * 12.9898) + shimmer;
    ctx.fillStyle = SECTION_COLOR[CHAPTER_SECTIONS[i]!];
    ctx.fillRect(p.x - speck / 2, p.y - speck / 2, speck, speck);
  }
  ctx.globalAlpha = 1;

  if (view.scale >= BOOK_NAMES_FROM) drawNames(ctx, scene, visible);

  const starById = new Map(stars.map((s) => [s.id, s]));

  // Constellations: one per collection, drawn once their stars are up.
  const linesAlpha = still ? 1 : clamp01((time - INTRO_MS * 0.8) / 500);
  const active = scene.activeConstellation;
  for (const c of scene.constellations) {
    const members = c.starIds.flatMap((id) => starById.get(id) ?? []);
    const isActive = active === c.id;
    ctx.strokeStyle = COLLECTION_COLORS.find((k) => k.id === c.colorKey)?.dot ?? "#a5b4fc";
    ctx.globalAlpha = linesAlpha * (isActive ? 0.95 : active ? 0.07 : 0.38);
    ctx.lineWidth = (isActive ? 1.8 : 1) * unit;
    ctx.beginPath();
    for (const [a, b] of constellationLines(members)) {
      const from = toScreen(scene, members[a]!.x, members[a]!.y);
      const to = toScreen(scene, members[b]!.x, members[b]!.y);
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
    }
    ctx.stroke();
  }

  const activeIds = active
    ? new Set(scene.constellations.find((c) => c.id === active)?.starIds ?? [])
    : null;

  for (const s of stars) {
    const born = still ? 1 : starBirth(s.order, stars.length, time);
    if (born <= 0) continue;
    const p = toScreen(scene, s.x, s.y);
    if (!visible(p)) continue;
    const dimmed = activeIds !== null && !activeIds.has(s.id);
    drawStar(ctx, s, p, { size: unit * zoom, born, dimmed, time: still ? 0 : time });

    const isSelected = scene.selection?.kind === "star" && scene.selection.id === s.id;
    if (isSelected) ring(ctx, p, 13 * unit * Math.min(zoom, 2), "#fff", 1.6 * unit);
    if (!dimmed && (isSelected || activeIds !== null || view.scale >= STAR_NAMES_FROM)) {
      label(ctx, scene.font, s.label, p.x, p.y + 20 * unit * Math.min(zoom, 1.8), 11.5 * unit, "#fff");
    }
  }

  if (scene.selection?.kind === "chapter") {
    const at = CHAPTER_POINTS[scene.selection.index]!;
    ring(ctx, toScreen(scene, at.x, at.y), 9 * unit, "rgba(255,255,255,0.85)", 1.4 * unit);
  }
  ctx.restore();
}

// Stars appear one by one in the order the user added them, so the opening
// animation replays the story of the library.
function starBirth(order: number, total: number, time: number): number {
  const start = 500 + (order / Math.max(total, 1)) * (INTRO_MS - 1000);
  return clamp01((time - start) / 450);
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  s: Star,
  p: { x: number; y: number },
  o: { size: number; born: number; dimmed: boolean; time: number },
) {
  const rgb = STAR_RGB[s.color];
  const alpha = o.dimmed ? 0.16 : 1;
  // Overshoot a little on the way in.
  const pop = o.born < 1 ? Math.sin(o.born * Math.PI) * 0.8 + o.born : 1;

  // Not practiced yet: the star is there, but it is not lit.
  if (s.isNew) {
    ctx.globalAlpha = 0.75 * alpha * o.born;
    ring(ctx, p, 2.7 * o.size, `rgb(${rgb})`, 1.1 * o.size);
    ctx.globalAlpha = 1;
    return;
  }

  const twinkle = 1 + 0.07 * Math.sin(o.time / 420 + s.order * 2.3);
  const halo = (9 + 11 * s.memory + 7 * s.mastery) * o.size * pop * twinkle;
  const strength = (0.25 + 0.75 * s.memory) * alpha;
  const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, halo);
  g.addColorStop(0, `rgba(255,255,255,${strength})`);
  g.addColorStop(0.16, `rgba(${rgb},${0.85 * strength})`);
  g.addColorStop(0.45, `rgba(${rgb},${0.22 * strength})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(p.x - halo, p.y - halo, halo * 2, halo * 2);

  // Time to review: a slow amber pulse asks for attention.
  if (s.isDue && !o.dimmed) {
    const pulse = o.time ? (o.time / 2200 + s.order * 0.13) % 1 : 0.35;
    ctx.globalAlpha = (1 - pulse) * 0.8 * o.born;
    ring(ctx, p, (4 + 9 * pulse) * o.size, "#fbbf24", 1.2 * o.size);
    ctx.globalAlpha = 1;
  }
}

function drawNames(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  visible: (p: { x: number; y: number }, pad?: number) => boolean,
) {
  const { scale } = scene.view;
  ctx.globalAlpha = clamp01((scale - BOOK_NAMES_FROM) / 0.6) * 0.72;
  // Tiny books sit a few pixels apart; skip a name that would land on
  // another one until zooming makes room for it.
  const taken: Array<{ x: number; y: number }> = [];
  for (const { book, index } of BOOK_ANCHORS) {
    const at = CHAPTER_POINTS[index]!;
    const p = toScreen(scene, at.x, at.y);
    if (!visible(p) || taken.some((t) => Math.abs(t.x - p.x) < 74 && Math.abs(t.y - p.y) < 15)) continue;
    taken.push(p);
    label(ctx, scene.font, bookName(book, scene.locale), p.x, p.y - 9, 11, SECTION_COLOR[CHAPTER_SECTIONS[index]!]);
  }
  if (scale >= CHAPTER_NUMBERS_FROM) {
    ctx.globalAlpha = clamp01(scale - CHAPTER_NUMBERS_FROM) * 0.5;
    CHAPTERS.forEach((c, i) => {
      const p = toScreen(scene, CHAPTER_POINTS[i]!.x, CHAPTER_POINTS[i]!.y);
      if (visible(p, 0)) label(ctx, scene.font, String(c.chapter), p.x, p.y + 9, 9, "#fff");
    });
  }
  ctx.globalAlpha = 1;
}

function label(
  ctx: CanvasRenderingContext2D,
  font: string,
  text: string,
  x: number,
  y: number,
  size: number,
  color: string,
) {
  ctx.font = `600 ${size}px ${font}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = size / 3.5;
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(15,12,41,0.85)";
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function ring(ctx: CanvasRenderingContext2D, p: { x: number; y: number }, r: number, color: string, width: number) {
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}
