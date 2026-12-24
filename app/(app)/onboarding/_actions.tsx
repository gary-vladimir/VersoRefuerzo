"use client";

import { useState } from "react";

export default function OnboardingActions({
  primaryLabel,
  primaryHref,
  pathsLabel,
  skipLabel,
}: {
  primaryLabel: string;
  primaryHref: string;
  pathsLabel: string;
  skipLabel: string;
}) {
  const [loading, setLoading] = useState<null | "primary" | "paths" | "skip">(null);

  async function complete(target: string, which: "primary" | "paths" | "skip") {
    setLoading(which);
    await fetch("/api/me", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ hasCompletedOnboarding: true }),
    });
    // Hard nav so the (app) layout re-runs without the onboarding redirect.
    window.location.href = target;
  }

  return (
    <div
      style={{
        marginTop: "var(--s-8)",
        display: "flex",
        flexDirection: "column",
        gap: "var(--s-3)",
        width: "100%",
        maxWidth: 320,
      }}
    >
      <button
        type="button"
        // §17.7: opens New Verse pre-filled with Juan 14:6.
        onClick={() => complete(primaryHref, "primary")}
        disabled={loading !== null}
        className="vr-press"
        style={{
          background: "var(--brand-primary)",
          color: "#fff",
          border: "none",
          borderRadius: "var(--r-full)",
          padding: "16px 24px",
          height: 56,
          fontFamily: "var(--font-display)",
          fontWeight: 600,
          fontSize: 17,
          letterSpacing: "-0.1px",
          boxShadow:
            "0 8px 20px rgba(99,102,241,0.35), inset 0 1px 0 rgba(255,255,255,0.2)",
          cursor: loading ? "wait" : "pointer",
          opacity: loading && loading !== "primary" ? 0.5 : 1,
        }}
      >
        {loading === "primary" ? "…" : primaryLabel}
      </button>
      <button
        type="button"
        onClick={() => complete("/paths", "paths")}
        disabled={loading !== null}
        className="vr-press"
        style={{
          background: "#fff",
          color: "var(--c-indigo-700)",
          border: "none",
          borderRadius: "var(--r-full)",
          height: 52,
          fontFamily: "var(--font-display)",
          fontWeight: 700,
          fontSize: 15,
          boxShadow: "inset 0 0 0 1.5px var(--c-indigo-200)",
          cursor: loading ? "wait" : "pointer",
          opacity: loading && loading !== "paths" ? 0.5 : 1,
        }}
      >
        {loading === "paths" ? "…" : pathsLabel}
      </button>
      <button
        type="button"
        onClick={() => complete("/", "skip")}
        disabled={loading !== null}
        className="vr-press"
        style={{
          background: "transparent",
          color: "var(--c-muted)",
          border: "none",
          padding: "12px 18px",
          fontFamily: "var(--font-sans)",
          fontWeight: 600,
          fontSize: 14,
          cursor: loading ? "wait" : "pointer",
          opacity: loading && loading !== "skip" ? 0.5 : 1,
        }}
      >
        {loading === "skip" ? "…" : skipLabel}
      </button>
    </div>
  );
}
