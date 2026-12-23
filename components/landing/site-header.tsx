import Link from "next/link";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";

/** The top bar of the public pages (start page and Så fungerar det). */
export function SiteHeader() {
  return (
    <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
      <Link
        href="/"
        className="flex min-h-11 items-center gap-2 font-semibold focus-visible:outline-2 focus-visible:outline-primary-ink"
      >
        <span aria-hidden="true" className="h-3 w-3 rounded-full bg-primary shadow-[0_0_0_4px_var(--tile)]" />
        {APP_NAME}
      </Link>
      <nav aria-label={t("landing.nav", "Huvudmeny")} className="flex items-center gap-1 text-sm font-medium">
        <Link
          href="/sa-fungerar-det"
          className="hidden min-h-11 items-center rounded-full px-3 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink sm:inline-flex"
        >
          {t("landing.nav.how", "Så fungerar det")}
        </Link>
        <Link
          href="/logga-in"
          className="inline-flex min-h-11 items-center rounded-full px-3 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
        >
          {t("landing.nav.login", "Logga in")}
        </Link>
        <Link
          href="/kom-igang"
          className="inline-flex min-h-11 items-center rounded-full bg-primary px-4 font-semibold text-on-primary hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
        >
          {t("landing.nav.start", "Skapa klubb")}
        </Link>
      </nav>
    </header>
  );
}
