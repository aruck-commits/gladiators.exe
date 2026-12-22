import type { Metadata } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import { Suspense } from "react";
import "./globals.css";
import { AppShell } from "@/components/shell/AppShell";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  style: ["normal", "italic"],
  display: "swap",
  variable: "--font-playfair",
});

export const metadata: Metadata = {
  title: "DPRIV — Private documents, done right.",
  description:
    "Scan, redact, encrypt and share documents on your own terms. Privacy Scan runs locally in your browser and nothing is uploaded.",
};

/**
 * Blocking pre-paint theme script. Reads the persisted settings and sets
 * data-theme / data-density / data-reduce-motion on <html> before first paint
 * so a light-theme user never sees a dark flash. The landing hero theme is a
 * separate, independent preference (data-hero-theme / dpriv.landing-theme.v1).
 * No eval, no external calls;
 * the storage keys must stay in sync with src/lib/settings/settings-types.ts
 * and src/lib/landing-theme.ts.
 */
const THEME_BOOTSTRAP = `(function(){try{var s=JSON.parse(localStorage.getItem("dpriv.settings.v1")||"{}");var r=document.documentElement;var m=window.matchMedia;var t=s.theme==="light"?"light":s.theme==="dark"?"dark":s.theme==="system"&&m&&m("(prefers-color-scheme: dark)").matches?"dark":"dark";r.dataset.theme=t;r.dataset.density=s.density==="comfortable"?"comfortable":"compact";var rm=s.reduceMotion==="on"?"on":s.reduceMotion==="off"?"off":m&&m("(prefers-reduced-motion: reduce)").matches?"on":"off";r.dataset.reduceMotion=rm;var h=localStorage.getItem("dpriv.landing-theme.v1")==="light"?"light":"dark";r.dataset.heroTheme=h;}catch(e){var r2=document.documentElement;r2.dataset.theme="dark";r2.dataset.density="compact";r2.dataset.reduceMotion="off";r2.dataset.heroTheme="dark";}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${playfair.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script>{THEME_BOOTSTRAP}</script>
      </head>
      <body className="min-h-full bg-canvas">
        <Suspense fallback={<div className="min-h-screen bg-app-bg" aria-label="Loading workspace" />}>
          <AppShell>{children}</AppShell>
        </Suspense>
      </body>
    </html>
  );
}
