import Link from "next/link";
import { Suspense } from "react";
import { TextEditBar, TextEditProvider, TextEditToggle } from "@/components/text-edit";
import { PhoneIntroToggle } from "@/components/phone-intro";
import { ThemeToggle } from "@/components/theme-toggle";
import { loadClubContext } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { loadAppliedTheme } from "@/lib/identity/data";
import { CLUB_ITEMS, MENU_ALSO, MENU_LABELS, MENU_PATHS, type MenuItem } from "@/lib/navigation/menu";
import { loadClubNav } from "@/lib/navigation/data";
import { todoCount } from "@/lib/navigation/notices";
import { t } from "@/lib/i18n";
import { signOut } from "../../logga-in/actions";
import { AccountMenu } from "./account-menu";
import { MobileMenu, SideMenu, type NavCopy, type NavGroups, type NavLink } from "./club-nav";
import { SeasonPicker } from "./season-picker";
import { viewSeason } from "./season-actions";

export default function ClubLayout({ children, params }: LayoutProps<"/klubb/[clubId]">) {
  return (
    <TextEditProvider>
      <div className="relative flex flex-1 flex-col pb-20 max-sm:pb-0">
        {/* The club's visual identity, once an admin has applied it. */}
        <Suspense fallback={null}>
          <ClubTheme params={params} />
        </Suspense>
        {/*
          On a phone there is no bar: only the club's stripe, and the menu
          button left of the page's heading. Club, season and settings are in
          the menu there.
        */}
        <header className="sticky top-0 z-40 border-t-4 border-b border-t-brand-stripe border-b-[var(--glass-edge)] bg-surface/95 max-sm:static max-sm:border-b-0 max-sm:bg-transparent">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-x-3 px-4 py-2 max-sm:block max-sm:h-0 max-sm:p-0">
            <div className="flex min-w-0 items-center gap-3">
              {/* Reads the URL and the user's role, so it streams in after the static shell. */}
              <Suspense fallback={null}>
                <div className="lg:hidden max-sm:absolute max-sm:top-2.5 max-sm:left-3 max-sm:z-30">
                  <Menu params={params} mobile />
                </div>
              </Suspense>
              <Link href="/" className="hidden min-h-11 items-center font-semibold sm:inline-flex">
                {APP_NAME}
              </Link>
            </div>
            <Suspense fallback={null}>
              <div className="max-sm:hidden">
                <ClubBadge params={params} />
              </div>
            </Suspense>
            {/* On a phone only the Spara / Ångra bar (fixed at the bottom) shows from here. */}
            <div className="flex items-center justify-end gap-1">
              <Suspense fallback={null}>
                <TopLinks params={params} />
              </Suspense>
            </div>
          </div>
        </header>
        <div className="flex flex-1">
          <aside className="hidden w-64 shrink-0 p-3 pr-0 lg:block">
            <div className="card sticky top-[4.75rem] flex h-[calc(100dvh-5.5rem)] flex-col overflow-y-auto px-3 py-4">
              <Suspense fallback={null}>
                <Menu params={params} />
              </Suspense>
            </div>
          </aside>
          <div className="club-page flex min-w-0 flex-1 flex-col">
            <PhoneIntroToggle />
            <Suspense fallback={null}>
              <PastSeasonBanner params={params} />
            </Suspense>
            {children}
          </div>
        </div>
      </div>
    </TextEditProvider>
  );
}

async function ClubTheme({ params }: Pick<LayoutProps<"/klubb/[clubId]">, "params">) {
  const { clubId } = await params;
  const context = await loadClubContext(clubId);
  const theme = context && (await loadAppliedTheme(context.supabase, clubId));
  // The CSS is built from checked values only (lib/identity/theme.ts).
  return theme?.css ? <style>{theme.css}</style> : null;
}

/**
 * Which club, team and season the person is in, centred in the top bar: the
 * club's main logo (or its crest from Kom igång), the club's name, the team
 * (its level, e.g. Herr A) and the season.
 */
async function ClubBadge({ params }: Pick<LayoutProps<"/klubb/[clubId]">, "params">) {
  const { clubId } = await params;
  const context = await loadClubContext(clubId);
  if (!context) return null;
  const theme = await loadAppliedTheme(context.supabase, clubId);
  const src = theme?.logoUrl ?? context.club.crestUrl;
  return (
    <div className="flex min-w-0 items-center justify-center gap-1" data-testid="club-badge">
      <Link
        href={`/klubb/${clubId}/hem`}
        className="flex min-h-11 min-w-0 items-center gap-2.5 rounded-xl px-2 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
      >
        {src && (
          // eslint-disable-next-line @next/next/no-img-element -- a club's own file from Storage, any size
          <img src={src} alt="" className="h-8 w-auto max-w-24 shrink-0 object-contain" />
        )}
        <span className="min-w-0 truncate text-[15px] font-semibold">{context.club.name}</span>
        {context.team?.name && <span className="hidden shrink-0 text-sm text-muted md:inline">{context.team.name}</span>}
      </Link>
      {/* The year is the season picker: always says which season is on screen and opens earlier ones. */}
      {context.season && (
        <SeasonPicker
          clubId={clubId}
          seasons={context.seasons.map((s) => ({ id: s.id, label: s.label, isActive: s.isActive }))}
          viewedId={context.season.id}
          copy={{
            season: t("chapter.season", "Säsong"),
            label: t("chapter.pick", "Välj säsong"),
            current: t("chapter.current", "pågår"),
            closed: t("chapter.closed", "avslutad"),
            hint: t("chapter.hint", "Avslutade säsonger går att läsa men inte ändra."),
          }}
        />
      )}
    </div>
  );
}

/** Shown on every page while a closed season is open. */
async function PastSeasonBanner({ params }: Pick<LayoutProps<"/klubb/[clubId]">, "params">) {
  const { clubId } = await params;
  const context = await loadClubContext(clubId);
  if (!context?.viewingPast || !context.season) return null;
  return (
    <div
      role="status"
      data-testid="past-season-banner"
      className="mx-4 mt-3 flex flex-wrap max-sm:ml-16 items-center gap-x-3 gap-y-1 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-950 lg:mx-6 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-100"
    >
      <span className="flex-1">
        {t("chapter.viewing", "Du tittar på säsong {label}, ett avslutat kapitel. Här går det bara att läsa.").replace(
          "{label}",
          context.season.label,
        )}
      </span>
      <form action={viewSeason.bind(null, clubId, null, `/klubb/${clubId}/hem`)}>
        <button type="submit" className="min-h-11 font-semibold text-primary-ink underline-offset-2 hover:underline">
          {t("chapter.back", "Tillbaka till {label}").replace("{label}", context.activeSeason?.label ?? "")} ›
        </button>
      </form>
    </div>
  );
}

const topLink =
  "flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink";

/** Admins get Inställningar; leaders only Så räknas det, the one settings page open to them. */
function SettingsLink({
  clubId,
  isAdmin,
  className = topLink,
}: {
  clubId: string;
  isAdmin: boolean;
  className?: string;
}) {
  return isAdmin ? (
    <Link href={`/klubb/${clubId}/installningar`} className={className}>
      {t("nav.settings", "Inställningar")}
    </Link>
  ) : (
    <Link href={`/klubb/${clubId}/installningar/sa-raknas-det`} className={className}>
      {t("nav.howItWorks", "Så räknas det")}
    </Link>
  );
}

function SignOut({ className = topLink }: { className?: string }) {
  return (
    <form action={signOut}>
      <button type="submit" className={`w-full text-left ${className}`}>
        {t("nav.signOut", "Logga ut")}
      </button>
    </form>
  );
}

/** The top bar holds one gear button that opens Redigera texter (admins), Inställningar, Mitt konto and Logga ut. */
async function TopLinks({ params }: Pick<LayoutProps<"/klubb/[clubId]">, "params">) {
  const { clubId } = await params;
  const context = await loadClubContext(clubId);
  const isAdmin = context?.role === "admin";
  return (
    <>
      <div className="max-sm:hidden">
        <AccountMenu label={t("nav.accountMenu", "Konto och inställningar")}>
          <AccountItems clubId={clubId} isAdmin={isAdmin} hasClub={Boolean(context)} />
        </AccountMenu>
      </div>
      {/* Outside the menu so the Spara / Ångra bar shows while the menu is closed. */}
      {isAdmin && <TextEditBar />}
    </>
  );
}

/** What the gear menu holds; on a phone the same list sits at the bottom of the menu. */
function AccountItems({ clubId, isAdmin, hasClub }: { clubId: string; isAdmin: boolean; hasClub: boolean }) {
  return (
    <>
      {isAdmin && (
        <TextEditToggle
          className="w-full text-left"
          copy={{
            toggle: t("textEdit.toggle", "Redigera texter"),
            label: t("textEdit.label", "Ändrade texter"),
            editHeading: t("textEdit.editHeading", "Redigera rubrik"),
            editBody: t("textEdit.editBody", "Redigera text"),
            done: t("textEdit.done", "Klar"),
            cancel: t("common.cancel", "Avbryt"),
            reset: t("textEdit.reset", "Återställ standardtexten"),
            edited: t("textEdit.edited", "ändrad, inte sparad"),
            pending: t("textEdit.pending", "{count} ändrade texter som inte är sparade"),
            save: t("common.save", "Spara"),
            saving: t("common.saving", "Sparar …"),
            undo: t("textEdit.undo", "Ångra"),
            saved: t("textEdit.saved", "Texterna är sparade och syns för hela klubben."),
            error: t("textEdit.error", "Det gick inte att spara. Försök igen."),
          }}
        />
      )}
      {hasClub && <SettingsLink clubId={clubId} isAdmin={isAdmin} />}
      <ThemeToggle label={t("nav.darkMode", "Mörkt läge")} />
      <Link href="/konto" className={topLink}>
        {t("nav.account", "Mitt konto")}
      </Link>
      <SignOut />
    </>
  );
}

/** On a phone, the bottom of the menu: settings and account, then the service's own pages. */
async function PhoneMenuFooter({ clubId }: { clubId: string }) {
  const context = await loadClubContext(clubId);
  const isAdmin = context?.role === "admin";
  return (
    <div className="flex flex-col gap-0.5">
      <AccountItems clubId={clubId} isAdmin={isAdmin} hasClub={Boolean(context)} />
      <div className="mt-2 flex gap-1 px-1 text-xs text-muted">
        <Link href="/integritet" className="inline-flex min-h-11 items-center px-2 hover:underline">
          {t("footer.privacy", "Integritet")}
        </Link>
        <Link href="/villkor" className="inline-flex min-h-11 items-center px-2 hover:underline">
          {t("footer.terms", "Villkor")}
        </Link>
      </div>
    </div>
  );
}

/** The side menu (or, on small screens, the Meny button): follows the member's staff role. */
async function Menu({ params, mobile = false }: Pick<LayoutProps<"/klubb/[clubId]">, "params"> & { mobile?: boolean }) {
  const { clubId } = await params;
  const nav = await loadClubNav(clubId);
  if (!nav) return null;
  const todo = todoCount(nav.notices);
  const toLink = (item: MenuItem): NavLink => ({
    item,
    path: MENU_PATHS[item],
    also: MENU_ALSO[item],
    label: t(`nav.menu.${item}`, MENU_LABELS[item]),
    badge: item === "notices" && todo ? todo : undefined,
  });
  const groups: NavGroups = {
    main: nav.menu.main.filter((i) => !CLUB_ITEMS.includes(i)).map(toLink),
    club: nav.menu.main.filter((i) => CLUB_ITEMS.includes(i)).map(toLink),
    more: nav.menu.more.map(toLink),
  };
  const copy: NavCopy = {
    label: t("nav.club", "Klubbens sidor"),
    club: t("nav.clubGroup", "Klubben"),
    more: t("nav.more", "Fler sidor"),
    role: nav.roleName,
    person: nav.personName,
    open: t("nav.open", "Meny"),
    close: t("nav.close", "Stäng"),
    badge: t("nav.badge", "att göra"),
  };
  if (!mobile) return <SideMenu groups={groups} copy={copy} />;
  return (
    <MobileMenu
      groups={groups}
      copy={copy}
      header={<ClubBadge params={params} />}
      footer={<PhoneMenuFooter clubId={clubId} />}
    />
  );
}
