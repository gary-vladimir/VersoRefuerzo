"use client";

// Home's window into "Mi verso universo": a small live preview of the galaxy with the
// new / learning / mastered counts, leading to the full view.

import Link from "next/link";
import { FEATURES } from "@/lib/i18n/features";
import { T } from "@/lib/i18n/strings";
import { skyTotals, type Constellation, type Star } from "@/lib/sky/buildSky";
import { SkyCanvas } from "@/components/sky/SkyCanvas";
import { Chevron } from "@/components/icons/UiIcons";

type Props = {
  stars: Star[];
  constellations: Constellation[];
  counts: { new: number; learning: number; mastered: number };
  locale: "es" | "en";
};

export function SkyCard({ stars, constellations, counts, locale }: Props) {
  const t = T[locale];
  const sky = FEATURES[locale].sky;
  const stats = [
    { label: t.statNew, value: counts.new, color: "var(--c-sky-400)" },
    { label: t.statLearning, value: counts.learning, color: "var(--c-amber-400)" },
    { label: t.statMastered, value: counts.mastered, color: "var(--c-emerald-400)" },
  ];
  return (
    <Link href="/sky" className="vr-lift vr-sky-card">
      <div className="vr-sky-card-canvas">
        <SkyCanvas
          stars={stars}
          constellations={constellations}
          locale={locale}
          label={sky.previewLabel}
        />
      </div>
      <div style={{ position: "relative", flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontFamily: "var(--font-display)",
            fontWeight: 700,
            fontSize: 19,
            letterSpacing: "-0.4px",
          }}
        >
          {sky.title}
        </div>
        <div style={{ marginTop: 2, fontSize: 12, lineHeight: 1.4, color: "rgba(255,255,255,0.74)" }}>
          {sky.shareLine(skyTotals(stars).lit)}
        </div>
        <dl style={{ display: "flex", gap: 14, margin: "14px 0 12px" }}>
          {stats.map((s) => (
            <div key={s.label} style={{ display: "flex", flexDirection: "column-reverse" }}>
              <dt style={{ fontSize: 9.5, fontWeight: 600, color: "rgba(255,255,255,0.66)" }}>{s.label}</dt>
              <dd
                className="vr-count-pop"
                style={{
                  margin: 0,
                  fontFamily: "var(--font-display)",
                  fontWeight: 700,
                  fontSize: 22,
                  lineHeight: 1.1,
                  color: s.color,
                }}
              >
                {s.value}
              </dd>
            </div>
          ))}
        </dl>
        <span
          style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12.5, fontWeight: 600 }}
        >
          {sky.homeCta} <Chevron size={14} strokeWidth={2.6} />
        </span>
      </div>
    </Link>
  );
}
