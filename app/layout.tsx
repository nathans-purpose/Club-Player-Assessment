import { Suspense } from "react";
import { UsageTracker } from "@/components/usage/usage-tracker";
import { AppPageBridge } from "@/components/app-bridge";
import type { Metadata } from "next";
import { Archivo, Barlow, Geist_Mono, Sora } from "next/font/google";
import { MENU_SCRIPT, THEME_SCRIPT } from "@/lib/boot-scripts";
import { LiquidGlassFilter, REFRACT_SCRIPT } from "@/components/liquid-glass-filter";
import Link from "next/link";
import { RegiaLogo } from "@/components/brand";
import { APP_NAME } from "@/lib/config";
import { ERROR_CAPTURE_SCRIPT } from "@/lib/error-report";
import { t } from "@/lib/i18n";
import "./globals.css";

// Sora (SIL Open Font License, free on the web, full Swedish å ä ö): the
// typeface of the Regia logo, used for all text. Chosen by TJ 2026-12-23
// (replaced Source Sans 3). Numbers keep Barlow.
const sora = Sora({
  variable: "--font-sans-text",
  subsets: ["latin"],
});

// Barlow (SIL Open Font License): numbers, i.e. key figures and figures in
// lists. Tight digits with a small decimal comma. Chosen by TJ.
const barlow = Barlow({
  variable: "--font-barlow",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

// Big key numbers (condensed, heavy), and the fallback for a club's licensed
// display font until its file is uploaded: the width axis covers condensed and
// extended faces (spec §7.2). SIL Open Font License.
const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: APP_NAME,
  applicationName: APP_NAME,
  description: "Bedöm klubbens spelare tillsammans med de andra ledarna.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="sv" suppressHydrationWarning className={`${sora.variable} ${barlow.variable} ${geistMono.variable} ${archivo.variable} h-full antialiased`}>
      <head>
        {/* First: notes errors on the page for Felanmälan, also those before the app has loaded. */}
        <script dangerouslySetInnerHTML={{ __html: ERROR_CAPTURE_SCRIPT }} />
        {/* Light or dark before the first paint, from the choice stored on this device. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        {/* The side menu kept open or folded to icons, from the choice stored on this device. */}
        <script dangerouslySetInnerHTML={{ __html: MENU_SCRIPT }} />
        {/* Refraction in the glass where the browser can draw it (Chromium). */}
        <script dangerouslySetInnerHTML={{ __html: REFRACT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        <LiquidGlassFilter />
        {children}
        {/* Counts pages and time on them, without cookies (app/api/matning). */}
        <Suspense fallback={null}>
          <UsageTracker />
          {/* Regia's iPhone app (ios/): which page is open. Does nothing in a browser. */}
          <AppPageBridge />
        </Suspense>
        <footer className="site-footer mt-auto border-t border-border">
          <nav
            aria-label={t("footer.label", "Om tjänsten")}
            className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-2 px-4 py-2 text-sm text-muted"
          >
            <span className="mr-auto flex items-center gap-2.5 px-2">
              <RegiaLogo className="h-5 w-auto" />
            </span>
            <Link href="/integritet" className="inline-flex min-h-11 items-center px-2 underline">
              {t("footer.privacy", "Integritet")}
            </Link>
            <Link href="/villkor" className="inline-flex min-h-11 items-center px-2 underline">
              {t("footer.terms", "Villkor")}
            </Link>
          </nav>
        </footer>
      </body>
    </html>
  );
}
