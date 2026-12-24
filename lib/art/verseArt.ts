"use client";

// Paints a verse as a picture: a phone wallpaper or a square to share, in
// three styles. "night" shows the user's sky with only this verse's star
// lit, in the place it really has in the Bible.

import { chapterIndexOf } from "@/lib/bible/chapters";
import type { CardColorId } from "@/lib/catalog";
import { drawSky } from "@/lib/sky/draw";
import { starPoint } from "@/lib/sky/layout";
import { fitText } from "./fitText";

export type ArtStyle = "color" | "night" | "paper";
export type ArtFormat = "wallpaper" | "square";

export type ArtVerse = {
  canonicalRef: string;
  label: string;
  version: string;
  text: string;
  color: CardColorId;
  copyright: string | null;
};

const WIDTH = 1080;
const MARGIN = 110;
// Height, and the band the verse may use. A lock screen keeps its clock in
// the top third, so the wallpaper leaves that free.
const FORMATS: Record<ArtFormat, { height: number; top: number; bottom: number }> = {
  wallpaper: { height: 1920, top: 620, bottom: 1640 },
  square: { height: 1080, top: 90, bottom: 930 },
};

const ICON = 124;
const LINE_HEIGHT = 1.42;

export async function drawVerseArt(
  canvas: HTMLCanvasElement,
  verse: ArtVerse,
  opts: {
    style: ArtStyle;
    format: ArtFormat;
    icon: SVGSVGElement;
    fonts: { serif: string; display: string };
  },
): Promise<void> {
  const { style, fonts } = opts;
  const { height, top, bottom } = FORMATS[opts.format];
  const [from, to] = cardGradient(verse.color);
  const ink = style === "paper" ? "#2a2340" : "#fff";
  const accent = style === "paper" ? to : "#fff";

  // The canvas silently falls back to another font if these are not loaded.
  await Promise.all([
    document.fonts.load(`500 40px ${fonts.serif}`),
    document.fonts.load(`700 40px ${fonts.display}`),
    document.fonts.load(`600 40px ${fonts.display}`),
  ]);
  const icon = await iconImage(opts.icon, accent);

  canvas.width = WIDTH;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const serif = (size: number) => `500 ${size}px ${fonts.serif}`;
  const fitted = fitText(
    (text, size) => {
      ctx.font = serif(size);
      return ctx.measureText(text).width;
    },
    verse.text,
    { width: WIDTH - MARGIN * 2, height: bottom - top - ICON - 170 },
    // Small enough for a whole chapter: a text that did not fit would run
    // over the citation and the publisher's notice.
    { max: 84, min: 6, lineHeight: LINE_HEIGHT },
  );

  // Icon, verse and citation form one block, centered in the band.
  const textHeight = fitted.lines.length * fitted.size * LINE_HEIGHT;
  const blockTop = top + (bottom - top - (ICON + 44 + textHeight + 110)) / 2;
  const iconY = blockTop + ICON / 2;

  if (style === "color") paintColor(ctx, height, from, to, icon);
  else if (style === "night") paintNight(ctx, height, iconY, verse);
  else paintPaper(ctx, height, to);
  // At night the verse's own star stands where the icon would be.
  if (style !== "night") ctx.drawImage(icon, (WIDTH - ICON) / 2, blockTop, ICON, ICON);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = ink;
  ctx.font = serif(fitted.size);
  fitted.lines.forEach((line, i) => {
    ctx.fillText(line, WIDTH / 2, blockTop + ICON + 44 + (i + 0.5) * fitted.size * LINE_HEIGHT);
  });

  const refY = blockTop + ICON + 44 + textHeight + 74;
  ctx.fillStyle = accent;
  ctx.globalAlpha = 0.5;
  ctx.fillRect(WIDTH / 2 - 32, refY - 46, 64, 4);
  ctx.globalAlpha = 1;
  ctx.font = `700 46px ${fonts.display}`;
  ctx.fillText(verse.label, WIDTH / 2, refY + 4, WIDTH - MARGIN * 2);

  // Version, app and the notice the publishers ask for.
  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.66;
  ctx.font = `600 24px ${fonts.display}`;
  ctx.fillText(`${verse.version} · versorefuerzo.web.app`, WIDTH / 2, bottom + 40);
  if (verse.copyright) {
    const small = (size: number) => `600 ${size}px ${fonts.display}`;
    const notice = fitText(
      (text, size) => {
        ctx.font = small(size);
        return ctx.measureText(text).width;
      },
      verse.copyright,
      { width: WIDTH - MARGIN * 2, height: 60 },
      { max: 16, min: 12, lineHeight: 1.3 },
    );
    ctx.font = small(notice.size);
    ctx.globalAlpha = 0.5;
    notice.lines.forEach((line, i) => {
      ctx.fillText(line, WIDTH / 2, bottom + 76 + i * notice.size * 1.3);
    });
  }
  ctx.globalAlpha = 1;
}

function paintColor(ctx: CanvasRenderingContext2D, height: number, from: string, to: string, icon: HTMLImageElement) {
  const g = ctx.createLinearGradient(0, 0, WIDTH, height);
  g.addColorStop(0, from);
  g.addColorStop(1, to);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, WIDTH, height);
  // The soft circles of the verse card, and its icon as a watermark.
  ctx.fillStyle = "rgba(255,255,255,0.13)";
  disc(ctx, WIDTH - 90, 110, 330);
  ctx.fillStyle = "rgba(255,255,255,0.07)";
  disc(ctx, 60, height - 60, 400);
  ctx.save();
  ctx.globalAlpha = 0.09;
  ctx.translate(WIDTH - 210, height - 230);
  ctx.rotate(-0.22);
  ctx.drawImage(icon, -340, -340, 680, 680);
  ctx.restore();
}

function paintNight(ctx: CanvasRenderingContext2D, height: number, starY: number, verse: ArtVerse) {
  const g = ctx.createLinearGradient(0, 0, 0, height);
  g.addColorStop(0, "#0b0a1f");
  g.addColorStop(1, "#1e1b4b");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, WIDTH, height);

  const chapter = chapterIndexOf(verse.canonicalRef) ?? 0;
  const at = starPoint(chapter, 0);
  const sky = document.createElement("canvas");
  sky.width = WIDTH;
  sky.height = height;
  drawSky(sky.getContext("2d")!, {
    width: WIDTH,
    height,
    centerY: starY,
    radius: 860,
    view: { scale: 1, ...at },
    stars: [
      {
        id: "verse",
        label: "",
        ...at,
        chapter,
        color: verse.color,
        memory: 1,
        mastery: 1,
        isNew: false,
        isDue: false,
        order: 0,
        text: null,
      },
    ],
    constellations: [],
    activeConstellation: null,
    selection: null,
    locale: "es",
    font: "sans-serif",
    time: Infinity,
  });
  ctx.drawImage(sky, 0, 0);
}

function paintPaper(ctx: CanvasRenderingContext2D, height: number, accent: string) {
  ctx.fillStyle = "#fbf6e9";
  ctx.fillRect(0, 0, WIDTH, height);
  const edge = ctx.createRadialGradient(WIDTH / 2, height / 2, height / 4, WIDTH / 2, height / 2, height * 0.72);
  edge.addColorStop(0, "rgba(180,140,70,0)");
  edge.addColorStop(1, "rgba(180,140,70,0.16)");
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, WIDTH, height);
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 3;
  ctx.strokeRect(38, 38, WIDTH - 76, height - 76);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(50, 50, WIDTH - 100, height - 100);
  ctx.globalAlpha = 1;
}

function disc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

// The two ends of a card's gradient, read from styles/tokens.css.
function cardGradient(color: CardColorId): [string, string] {
  const css = getComputedStyle(document.documentElement).getPropertyValue(`--card-${color}-bg`);
  const [from = "#6366f1", to = "#8b5cf6"] = css.match(/#[0-9a-f]{3,8}/gi) ?? [];
  return [from, to];
}

async function iconImage(svg: SVGSVGElement, color: string): Promise<HTMLImageElement> {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute("stroke", color);
  copy.style.color = color;
  // Large enough for the watermark; it is scaled down for the small one.
  copy.setAttribute("width", "720");
  copy.setAttribute("height", "720");
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  await img.decode();
  return img;
}
