"use client";

// Renders "Mi verso universo" as a 1080 x 1350 picture and shares it.

import { shareCanvas } from "@/lib/art/shareCanvas";
import { FEATURES } from "@/lib/i18n/features";
import { skyTotals, type Constellation, type Star } from "./buildSky";
import { drawSky, FULL_VIEW } from "./draw";

export async function shareSky(
  stars: readonly Star[],
  constellations: readonly Constellation[],
  locale: "es" | "en",
  font: string,
): Promise<void> {
  const t = FEATURES[locale].sky;
  const width = 1080;
  const height = 1350;
  const sky = document.createElement("canvas");
  sky.width = width;
  sky.height = width;
  drawSky(sky.getContext("2d")!, {
    width,
    height: width,
    centerY: width / 2,
    radius: width / 2 - 40,
    view: FULL_VIEW,
    stars,
    constellations,
    activeConstellation: null,
    selection: null,
    locale,
    font,
    time: Infinity,
  });

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const night = ctx.createLinearGradient(0, 0, 0, height);
  night.addColorStop(0, "#0b0a1f");
  night.addColorStop(1, "#1e1b4b");
  ctx.fillStyle = night;
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(sky, 0, 40);
  ctx.textAlign = "center";
  ctx.fillStyle = "#fff";
  ctx.font = `700 62px ${font}`;
  ctx.fillText(t.shareLine(skyTotals(stars).lit), width / 2, 1192, width - 100);
  ctx.fillStyle = "rgba(255,255,255,0.65)";
  ctx.font = `600 32px ${font}`;
  ctx.fillText("versorefuerzo.web.app", width / 2, 1262);
  await shareCanvas(canvas, "versorefuerzo-universo.png");
}
