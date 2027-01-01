import Link from "next/link";
import { t } from "@/lib/i18n";
import { HeaderReveal } from "./header-reveal";
import { ThemeIconButton } from "@/components/theme-toggle";

const tile =
  "glass inline-flex min-h-11 items-center rounded-full px-2.5 whitespace-nowrap min-[380px]:px-3 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink sm:px-4";

// TJ, 2026-12-29: on the start page and Så fungerar det the links are only
// text over the page; the glass and its outline show while the pointer is on
// one (or it has keyboard focus).
const plainTile =
  "site-link inline-flex min-h-11 items-center rounded-full border border-transparent px-1 whitespace-nowrap max-[379px]:text-[13px] min-[380px]:px-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink sm:px-4";

/**
 * The top menu of the public pages. TJ, 2026-12-23: no logo and no bar of its
 * own, so the page's moving background reaches the top edge; Kontakta oss
 * first. Pages other than the start page get a link back to it (`back`).
 *
 * `plain` (TJ, 2026-12-29): the menu stays at the top while the page scrolls,
 * and the links are bare text until hovered. `reveal` (start page only): the
 * menu stays hidden until the visitor first scrolls, clicks, touches or uses
 * the keyboard, so the first screen is the logo alone.
 */
export function SiteHeader({
  back = false,
  plain = false,
  reveal = false,
}: {
  back?: boolean;
  plain?: boolean;
  reveal?: boolean;
}) {
  const cls = plain ? plainTile : tile;
  const bar = (
    <div className={`mx-auto flex w-full max-w-6xl items-center gap-2 px-2 pt-3 min-[380px]:px-3 sm:justify-between sm:px-6 sm:pt-4 ${back ? "justify-between" : "justify-center"}`}>
      {back ? (
        <Link href="/" className={cls} aria-label={t("landing.nav.home", "Till startsidan")}>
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
      <nav aria-label={t("landing.nav", "Huvudmeny")} className="flex items-center gap-0.5 text-sm font-medium min-[380px]:gap-1.5 sm:gap-2">
        <Link href="/#kontakt" className={cls}>
          {t("landing.nav.contact", "Kontakta oss")}
        </Link>
        {/* On its own page, phones leave it out to make room for the back link. */}
        <Link
          href="/sa-fungerar-det"
          className={back ? `${cls} max-sm:hidden` : cls}
          aria-current={back ? "page" : undefined}
        >
          {t("landing.nav.how", "Så fungerar det")}
        </Link>
        <Link href="/logga-in" className={cls}>
          {t("landing.nav.login", "Logga in")}
        </Link>
        {/* TJ, 2027-01-01: light/dark switch right of Logga in, discreet.
            Only on the plain menu, so the paused /arena page is untouched. */}
        {plain && (
          <ThemeIconButton
            label={t("nav.darkMode", "Mörkt läge")}
            toDark={t("landing.nav.toDark", "Byt till mörkt läge")}
            toLight={t("landing.nav.toLight", "Byt till ljust läge")}
            className="-ml-1 max-[379px]:w-8 sm:ml-0"
          />
        )}
      </nav>
    </div>
  );

  if (!plain) return <header className="relative z-10">{bar}</header>;
  return (
    <>
      {/* Holds the menu's place at the top of pages that start below it. */}
      {!reveal && <div aria-hidden="true" className="h-14 sm:h-15" />}
      <HeaderReveal reveal={reveal}>{bar}</HeaderReveal>
    </>
  );
}
