"use client";

// "Mi verso universo", full screen: the canvas plus what floats over it. Header with
// totals, constellation chips (one per collection), camera buttons, and a
// panel that explains whatever is selected.

import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import { CHAPTERS } from "@/lib/bible/chapters";
import { bookName } from "@/lib/bible/reference";
import { COLLECTION_COLORS } from "@/lib/catalog";
import { FEATURES } from "@/lib/i18n/features";
import { skyTotals, type Constellation, type Star } from "@/lib/sky/buildSky";
import type { Selection } from "@/lib/sky/draw";
import { shareSky } from "@/lib/sky/shareSky";
import { Close, Minus, Plus, Refresh, Share } from "@/components/icons/UiIcons";
import { MobileLanguageToggle } from "@/components/i18n/LanguageToggle";
import { SkyCanvas, type SkyCanvasHandle } from "./SkyCanvas";

type Props = { stars: Star[]; constellations: Constellation[]; locale: "es" | "en" };

export function SkyView({ stars, constellations, locale }: Props) {
  const t = FEATURES[locale].sky;
  const sky = useRef<SkyCanvasHandle | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const select = useCallback((s: Selection | null) => setSelection(s), []);
  const totals = skyTotals(stars);
  const star = selection?.kind === "star" ? stars.find((s) => s.id === selection.id) : undefined;

  return (
    <main className="vr-sky">
      <div style={{ position: "absolute", inset: 0 }}>
        <SkyCanvas
          ref={sky}
          stars={stars}
          constellations={constellations}
          locale={locale}
          label={t.canvasLabel(stars.length)}
          interactive
          activeConstellation={active}
          selection={selection}
          onSelect={select}
          insetTop={88}
          insetBottom={215}
        />
      </div>

      <header className="vr-sky-overlay" style={{ top: 0, padding: "28px 20px 0" }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1
              ref={titleRef}
              style={{
                margin: 0,
                fontFamily: "var(--font-display)",
                fontWeight: 700,
                fontSize: 26,
                letterSpacing: "-0.6px",
              }}
            >
              {t.title}
            </h1>
            <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "rgba(255,255,255,0.72)" }}>
              {t.totals(stars.length, totals.chapters, totals.books)}
            </p>
          </div>
          <MobileLanguageToggle tone="dark" />
        </div>
      </header>

      <div className="vr-sky-overlay vr-sky-tools">
        <ToolButton label={t.zoomIn} onClick={() => sky.current?.zoomBy(1.6)}>
          <Plus size={18} />
        </ToolButton>
        <ToolButton label={t.zoomOut} onClick={() => sky.current?.zoomBy(1 / 1.6)}>
          <Minus size={18} />
        </ToolButton>
        {stars.length > 0 && (
          <>
            <ToolButton label={t.replay} onClick={() => sky.current?.replay()}>
              <Refresh size={17} />
            </ToolButton>
            <ToolButton
              label={t.share}
              onClick={() =>
                void shareSky(stars, constellations, locale, getComputedStyle(titleRef.current!).fontFamily)
              }
            >
              <Share size={17} />
            </ToolButton>
          </>
        )}
      </div>

      <div className="vr-sky-overlay vr-sky-bottom">
        {constellations.length > 0 && (
          <div role="group" aria-label={t.constellations} className="vr-sky-chips">
            <Chip on={active === null} onClick={() => setActive(null)}>
              {t.all}
            </Chip>
            {constellations.map((c) => (
              <Chip
                key={c.id}
                on={active === c.id}
                dot={COLLECTION_COLORS.find((k) => k.id === c.colorKey)?.dot}
                onClick={() => {
                  setSelection(null);
                  setActive(active === c.id ? null : c.id);
                }}
              >
                {c.name}
              </Chip>
            ))}
          </div>
        )}

        <div aria-live="polite" className="vr-sky-panel">
          {star ? (
            <>
              <PanelTitle onClose={() => setSelection(null)} closeLabel={t.close}>
                {star.label}
              </PanelTitle>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: star.isDue ? "var(--c-amber-400)" : "var(--c-indigo-200)",
                }}
              >
                {star.isNew
                  ? t.notLit
                  : star.isDue
                    ? t.memoryDue(Math.round(star.memory * 100))
                    : t.memory(Math.round(star.memory * 100))}
              </div>
              {star.text && <p className="vr-sky-verse">{star.text}</p>}
              <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                <Link
                  href={{ pathname: "/practice/classic", query: { verse: star.id } }}
                  className="vr-press vr-sky-cta"
                >
                  {t.practice}
                </Link>
                <Link href={`/verses/${star.id}`} className="vr-press vr-sky-cta vr-sky-cta-quiet">
                  {t.open}
                </Link>
              </div>
            </>
          ) : selection?.kind === "chapter" ? (
            <DarkChapter index={selection.index} locale={locale} onClose={() => setSelection(null)} />
          ) : (
            <>
              <PanelTitle>{stars.length > 0 ? t.introTitle : t.emptyTitle}</PanelTitle>
              <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: "rgba(255,255,255,0.78)" }}>
                {stars.length > 0 ? t.introBody : t.emptyBody}
              </p>
              <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                <Link href="/paths" className="vr-press vr-sky-cta">
                  {FEATURES[locale].paths.explore}
                </Link>
                {stars.length > 0 && (
                  <Link href="/library?tab=all" className="vr-press vr-sky-cta vr-sky-cta-quiet">
                    {t.list}
                  </Link>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

function DarkChapter({
  index,
  locale,
  onClose,
}: {
  index: number;
  locale: "es" | "en";
  onClose: () => void;
}) {
  const t = FEATURES[locale].sky;
  const { book, chapter } = CHAPTERS[index]!;
  const name = `${bookName(book, locale)} ${chapter}`;
  return (
    <>
      <PanelTitle onClose={onClose} closeLabel={t.close}>
        {name}
      </PanelTitle>
      <p style={{ margin: 0, fontSize: 13, color: "rgba(255,255,255,0.78)" }}>{t.darkChapter}</p>
      <div style={{ display: "flex", marginTop: 12 }}>
        <Link
          href={{ pathname: "/verses/new", query: { ref: `${name}:1` } }}
          className="vr-press vr-sky-cta"
        >
          {t.addHere}
        </Link>
      </div>
    </>
  );
}

function PanelTitle({
  children,
  onClose,
  closeLabel,
}: {
  children: React.ReactNode;
  onClose?: () => void;
  closeLabel?: string;
}) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
      <h2
        style={{
          flex: 1,
          margin: 0,
          fontFamily: "var(--font-display)",
          fontWeight: 700,
          fontSize: 17,
          letterSpacing: "-0.3px",
        }}
      >
        {children}
      </h2>
      {onClose && (
        <button type="button" onClick={onClose} aria-label={closeLabel} className="vr-press vr-sky-close">
          <Close size={15} />
        </button>
      )}
    </div>
  );
}

function ToolButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="vr-press vr-sky-tool"
    >
      {children}
    </button>
  );
}

function Chip({
  on,
  dot,
  onClick,
  children,
}: {
  on: boolean;
  dot?: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className="vr-press vr-sky-chip">
      {dot && (
        <span
          aria-hidden
          style={{ width: 8, height: 8, borderRadius: "50%", background: dot, flexShrink: 0 }}
        />
      )}
      {children}
    </button>
  );
}
