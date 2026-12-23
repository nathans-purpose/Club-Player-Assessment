import Link from "next/link";
import { MetalLogo } from "@/components/metal-logo";
import { t } from "@/lib/i18n";

/**
 * The top bar of the public pages (start page and Så fungerar det): the same
 * bar as inside the app, with the band in the brand colour along the top.
 */
export function SiteHeader() {
  return (
    <header className="border-t-4 border-b border-t-brand-stripe border-b-[var(--glass-edge)] bg-surface/95">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-2 sm:px-6">
        <Link
          href="/"
          className="flex min-h-11 items-center font-semibold focus-visible:outline-2 focus-visible:outline-primary-ink"
        >
          <MetalLogo height={32} />
        </Link>
        <nav
          aria-label={t("landing.nav", "Huvudmeny")}
          className="flex items-center gap-2 text-sm font-medium"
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
            href="/kom-igang"
            className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 font-semibold text-on-primary hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
          >
            {t("landing.nav.start", "Skapa klubb")}
          </Link>
        </nav>
      </div>
    </header>
  );
}
