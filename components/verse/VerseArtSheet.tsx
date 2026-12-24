"use client";

// "Crear imagen": turns a verse into a wallpaper or a picture to share.
// The choices redraw the preview at once; the picture is made on this
// device and only leaves it when the person shares it.

import { useEffect, useRef, useState } from "react";
import { VerseIcon } from "@/components/icons/VerseIcons";
import { Close, Share } from "@/components/icons/UiIcons";
import { downloadCanvas, shareCanvas } from "@/lib/art/shareCanvas";
import { drawVerseArt, type ArtFormat, type ArtStyle, type ArtVerse } from "@/lib/art/verseArt";
import { firstLetterRender } from "@/lib/bible/tokenize";
import type { VerseIconId } from "@/lib/catalog";
import { FEATURES } from "@/lib/i18n/features";

type Props = {
  verse: ArtVerse;
  icon: VerseIconId;
  locale: "es" | "en";
  onClose: () => void;
};

export function VerseArtSheet({ verse, icon, locale, onClose }: Props) {
  const t = FEATURES[locale].art;
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [style, setStyle] = useState<ArtStyle>("color");
  const [format, setFormat] = useState<ArtFormat>("wallpaper");
  const [content, setContent] = useState<"full" | "letters">("full");
  const [failed, setFailed] = useState(false);
  // Whether the canvas holds the picture for the current choices.
  const [drawn, setDrawn] = useState(false);
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    // The native dialog brings the focus trap, Escape and the backdrop.
    dialogRef.current?.showModal();
    const probe = new File([""], "a.png", { type: "image/png" });
    setCanShare(!!navigator.canShare?.({ files: [probe] }));
  }, []);

  useEffect(() => {
    let stale = false;
    setDrawn(false);
    const dialog = dialogRef.current!;
    // Drawn aside and copied when ready, so a quick second choice cannot be
    // painted over by the first.
    const draft = document.createElement("canvas");
    const text = content === "letters" ? firstLetterRender(verse.text, { thin: false }) : verse.text;
    drawVerseArt(draft, { ...verse, text }, {
      style,
      format,
      icon: dialog.querySelector<SVGSVGElement>(".vr-art-icon svg")!,
      fonts: {
        serif: getComputedStyle(dialog.querySelector(".vr-art-icon")!).fontFamily,
        display: getComputedStyle(dialog.querySelector("h2")!).fontFamily,
      },
    }).then(
      () => {
        const canvas = canvasRef.current;
        if (stale || !canvas) return;
        canvas.width = draft.width;
        canvas.height = draft.height;
        canvas.getContext("2d")!.drawImage(draft, 0, 0);
        setFailed(false);
        setDrawn(true);
      },
      () => !stale && setFailed(true),
    );
    return () => {
      stale = true;
    };
  }, [verse, style, format, content]);

  function send(how: typeof shareCanvas) {
    how(canvasRef.current!, `${fileName(verse.label)}.png`).catch(() => setFailed(true));
  }

  return (
    <dialog
      ref={dialogRef}
      className="vr-art"
      aria-labelledby="vr-art-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && dialogRef.current?.close()}
    >
      <div className="vr-art-body">
        <header>
          <h2 id="vr-art-title">{t.title}</h2>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label={t.close}
            className="vr-press vr-session-exit"
          >
            <Close size={17} />
          </button>
        </header>
        <span className="vr-art-icon" hidden>
          <VerseIcon id={icon} strokeWidth={1.7} />
        </span>

        <canvas ref={canvasRef} role="img" aria-label={`${t.preview}: ${verse.label}`} data-format={format} />
        {failed && (
          <p role="alert" className="vr-art-tip" style={{ color: "var(--tag-red-fg)" }}>
            {t.failed}
          </p>
        )}

        <Choice label={t.style} options={t.styles} value={style} onChange={setStyle} />
        <Choice label={t.format} options={t.formats} value={format} onChange={setFormat} />
        <Choice label={t.text} options={t.texts} value={content} onChange={setContent} />
        <p className="vr-art-tip">{t.lettersTip}</p>

        <div className="vr-actions">
          <button
            type="button"
            onClick={() => send(downloadCanvas)}
            disabled={!drawn}
            className={`vr-press ${canShare ? "vr-btn-quiet" : "vr-btn-main"}`}
          >
            {t.download}
          </button>
          {canShare && (
            <button
              type="button"
              onClick={() => send(shareCanvas)}
              disabled={!drawn}
              className="vr-press vr-btn-main"
            >
              <Share size={16} /> {t.share}
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}

function Choice<K extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Record<K, string>;
  value: K;
  onChange: (v: K) => void;
}) {
  return (
    <div role="group" aria-label={label} className="vr-art-choice">
      {(Object.keys(options) as K[]).map((k) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)} className="vr-press">
          {options[k]}
        </button>
      ))}
    </div>
  );
}

// "1 Crónicas 16:11" -> "1-cronicas-16-11"
function fileName(label: string): string {
  return label
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .toLowerCase();
}
