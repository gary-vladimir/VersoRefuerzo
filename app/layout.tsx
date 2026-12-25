import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

// The font files live in the repo, so a build needs nothing from Google.
// Each file holds the Latin characters in every weight of its range.
const plusJakartaSans = localFont({
  src: "../assets/fonts/plus-jakarta-sans.woff2",
  weight: "400 700",
  variable: "--font-display-loaded",
});

const inter = localFont({
  src: "../assets/fonts/inter.woff2",
  weight: "400 700",
  variable: "--font-sans-loaded",
});

const lora = localFont({
  src: [
    { path: "../assets/fonts/lora.woff2", weight: "400 600", style: "normal" },
    { path: "../assets/fonts/lora-italic.woff2", weight: "400 600", style: "italic" },
  ],
  variable: "--font-serif-loaded",
  adjustFontFallback: "Times New Roman",
});

const jetBrainsMono = localFont({
  src: "../assets/fonts/jetbrains-mono.woff2",
  weight: "400 500",
  variable: "--font-mono-loaded",
});

export const metadata: Metadata = {
  title: "VersoRefuerzo",
  description: "Memoriza la Palabra. Una tarjeta a la vez.",
  // The app is designed light-only, with its own dark login and summary
  // screens (specs.md §7.8). Dark Reader and similar extensions repaint it
  // anyway: dark boxes behind the logo and headings, a dark Google button.
  // This tag tells Dark Reader to leave the page alone.
  other: { "darkreader-lock": "true" },
};

// viewportFit: "cover" is what activates env(safe-area-inset-*) on notched
// devices — without it every safe-area helper in the app is a no-op. We
// deliberately do NOT lock zoom (maximumScale / userScalable) so the app
// stays accessible to low-vision users.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#faf9fe",
  // Tell the browser the page is light, so it does not apply its own
  // automatic dark-mode recoloring to form controls and backgrounds.
  colorScheme: "light",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="es"
      className={`${plusJakartaSans.variable} ${inter.variable} ${lora.variable} ${jetBrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body>{children}</body>
    </html>
  );
}
