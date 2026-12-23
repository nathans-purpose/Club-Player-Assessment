import Link from "next/link";
import { MetalSymbol } from "@/components/metal-logo";
import { t } from "@/lib/i18n";

/**
 * The top bar of the public pages (start page and Så fungerar det): the same
 * bar as inside the app, without the coloured band, and only the symbol as
 * logo; the wordmark stands large on the start page (TJ, 2026-12-23).
 * Clubs come in by invitation for now, so the button leads to the contact
 * form instead of creating a club.
 */
export function SiteHeader() {
  return (
    <header className="border-b border-b-[var(--glass-edge)] bg-surface/95">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-2 sm:px-6">
        <Link
          href="/"
          className="flex min-h-11 items-center font-semibold focus-visible:outline-2 focus-visible:outline-primary-ink"
        >
          <MetalSymbol
            className="h-8 w-8"
            scale={1}
            speed={0.5}
            intro={false}
          />
          <span className="sr-only">Regia</span>
        </Link>
        <nav
          aria-label={t("landing.nav", "Huvudmeny")}
          className="flex items-center gap-3 text-sm font-medium"
        >
          {/* The same glass as the tabs and buttons inside the app. */}
          <div className="glass flex rounded-full">
            <Link
              href="/sa-fungerar-det"
              className="hidden min-h-11 items-center rounded-full px-4 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink sm:inline-flex"
            >
              {t("landing.nav.how", "Så fungerar det")}
            </Link>
            <Link
              href="/logga-in"
              className="inline-flex min-h-11 items-center rounded-full px-4 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
            >
              {t("landing.nav.login", "Logga in")}
            </Link>
          </div>
          <Link
            href="/#kontakt"
            className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 font-semibold text-on-primary hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
          >
            {t("landing.nav.contact", "Kontakta oss")}
          </Link>
        </nav>
      </div>
    </header>
  );
}
