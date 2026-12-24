"use client";

// One curated path: cover, the verses it holds, how many are already in the
// library, and the button that adds the rest.

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { VerseIcon } from "@/components/icons/VerseIcons";
import { Check } from "@/components/icons/UiIcons";
import { useToast } from "@/components/ui/Toast";
import { FEATURES } from "@/lib/i18n/features";
import type { CardColorId, VerseIconId } from "@/lib/catalog";

export type PathCardData = {
  id: string;
  icon: VerseIconId;
  color: CardColorId;
  title: string;
  body: string;
  verses: { label: string; owned: boolean }[];
  collectionId: string | null;
};

export function PathCard({ path, locale }: { path: PathCardData; locale: "es" | "en" }) {
  const t = FEATURES[locale].paths;
  const router = useRouter();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const owned = path.verses.filter((v) => v.owned).length;
  const missing = path.verses.length - owned;

  async function add() {
    setAdding(true);
    try {
      const res = await fetch(`/api/paths/${path.id}`, { method: "POST" });
      if (!res.ok) throw new Error(String(res.status));
      const { added } = (await res.json()) as { added: number };
      toast.show({ message: t.added(added) });
      router.refresh();
    } catch {
      toast.show({ message: t.failed });
    } finally {
      setAdding(false);
    }
  }

  return (
    <article className="vr-path">
      <div className="vr-path-cover" style={{ background: `var(--card-${path.color}-bg)` }}>
        <span aria-hidden className="vr-path-watermark">
          <VerseIcon id={path.icon} size={128} color="#fff" strokeWidth={1.3} />
        </span>
        <h2>{path.title}</h2>
        <p>{path.body}</p>
      </div>

      <div className="vr-path-body">
        <ul className="vr-path-verses">
          {path.verses.map((v) => (
            <li key={v.label} data-owned={v.owned}>
              {v.owned && <Check size={11} strokeWidth={3.4} />}
              {v.label}
            </li>
          ))}
        </ul>

        {owned > 0 && (
          <div>
            <div className="vr-path-track">
              <div
                style={{
                  width: `${(owned / path.verses.length) * 100}%`,
                  background: `var(--card-${path.color}-bg)`,
                }}
              />
            </div>
            <div style={{ marginTop: 6, fontSize: 12, fontWeight: 600, color: "var(--c-muted)" }}>
              {t.progress(owned, path.verses.length)}
            </div>
          </div>
        )}

        <div style={{ display: "flex", gap: 8, marginTop: "auto" }}>
          {/* Also offered when every verse is owned but was never gathered:
              it files them together, which draws the constellation. */}
          {(missing > 0 || !path.collectionId) && (
            <button type="button" onClick={add} disabled={adding} className="vr-press vr-path-cta">
              {adding ? t.adding : owned > 0 && missing > 0 ? t.complete(missing) : t.start}
            </button>
          )}
          {path.collectionId && missing === 0 && (
            <Link
              href={{
                pathname: "/practice/classic",
                query: { source: "collection", collectionId: path.collectionId, scope: "all" },
              }}
              className="vr-press vr-path-cta"
            >
              {t.practice}
            </Link>
          )}
          {path.collectionId && (
            <Link
              href={`/library/collections/${path.collectionId}`}
              className="vr-press vr-path-cta vr-path-cta-quiet"
            >
              {t.view}
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
