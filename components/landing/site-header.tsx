import Link from "next/link";
import { t } from "@/lib/i18n";

const tile =
  "glass inline-flex min-h-11 items-center rounded-full px-2.5 whitespace-nowrap min-[380px]:px-3 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink sm:px-4";

/**
 * The top menu of the public pages (start page and Så fungerar det). TJ,
 * 2026-12-23: no logo and no bar of its own, so the page's moving background
 * reaches the top edge; three glass tiles float over it, Kontakta oss first.
 * It scrolls away with the page. Pages other than the start page get a tile
 * back to it (`back`); `back` is only used on Så fungerar det.
 */
export function SiteHeader({ back = false }: { back?: boolean }) {
  return (
    <header className="relative z-10">
      <div className={`mx-auto flex w-full max-w-6xl items-center gap-2 px-3 pt-3 sm:justify-between sm:px-6 sm:pt-4 ${back ? "justify-between" : "justify-center"}`}>
        {back ? (
          <Link href="/" className={tile} aria-label={t("landing.nav.home", "Till startsidan")}>
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M15 6l-6 6 6 6" />
            </svg>
            <span className="ml-1 hidden sm:inline">{t("landing.nav.homeShort", "Startsidan")}</span>
          </Link>
        ) : (
          <span className="max-sm:hidden" />
        )}
        <nav aria-label={t("landing.nav", "Huvudmeny")} className="flex items-center gap-1 text-sm font-medium min-[380px]:gap-1.5 sm:gap-2">
          <Link href="/#kontakt" className={tile}>
            {t("landing.nav.contact", "Kontakta oss")}
          </Link>
          {/* On its own page, phones leave it out to make room for the back tile. */}
          <Link
            href="/sa-fungerar-det"
            className={back ? `${tile} max-sm:hidden` : tile}
            aria-current={back ? "page" : undefined}
          >
            {t("landing.nav.how", "Så fungerar det")}
          </Link>
          <Link href="/logga-in" className={tile}>
            {t("landing.nav.login", "Logga in")}
          </Link>
        </nav>
      </div>
    </header>
  );
}
