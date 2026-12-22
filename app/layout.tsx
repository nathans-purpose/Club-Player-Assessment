import type { Metadata } from "next";
import { Archivo, Geist_Mono, Inter } from "next/font/google";
import { THEME_SCRIPT } from "@/components/theme-toggle";
import Link from "next/link";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import "./globals.css";

// Inter (SIL Open Font License, free on the web, full Swedish å ä ö) with its
// optical-size axis: tighter, display-like letters in headings, open ones in text.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  axes: ["opsz"],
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
  description: "Bedöm klubbens spelare tillsammans med de andra ledarna.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="sv" suppressHydrationWarning className={`${inter.variable} ${geistMono.variable} ${archivo.variable} h-full antialiased`}>
      <head>
        {/* Light or dark before the first paint, from the choice stored on this device. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        {children}
        <footer className="mt-auto border-t border-border">
          <nav
            aria-label={t("footer.label", "Om tjänsten")}
            className="mx-auto flex max-w-6xl flex-wrap gap-x-2 px-4 py-2 text-sm text-muted"
          >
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
