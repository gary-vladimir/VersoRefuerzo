// Home's entry to the curated paths. Server-renderable.

import Link from "next/link";
import { FEATURES } from "@/lib/i18n/features";
import { VerseIcon } from "@/components/icons/VerseIcons";
import { Chevron } from "@/components/icons/UiIcons";

export function PathsLink({ locale }: { locale: "es" | "en" }) {
  const t = FEATURES[locale].paths;
  return (
    <Link href="/paths" className="vr-press vr-tile vr-path-link">
      <span
        aria-hidden
        style={{
          width: 46,
          height: 46,
          borderRadius: 14,
          flexShrink: 0,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          background: "var(--brand-forest)",
        }}
      >
        <VerseIcon id="mountain" size={24} color="#fff" strokeWidth={2.1} />
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontFamily: "var(--font-display)", fontWeight: 700, fontSize: 15 }}>
          {t.title}
        </span>
        <span style={{ display: "block", marginTop: 2, fontSize: 12.5, color: "var(--c-muted)" }}>
          {t.cardBody}
        </span>
      </span>
      <Chevron size={18} color="var(--c-soft)" />
    </Link>
  );
}
