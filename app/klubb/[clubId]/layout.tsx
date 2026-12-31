import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { TextEditBar, TextEditProvider, TextEditToggle } from "@/components/text-edit";
import { AmbientBackground } from "@/components/ambient-background";
import { PhoneIntroToggle } from "@/components/phone-intro";
import { MenuPlaceToggle, PhoneMenuToggle, SideRail } from "@/components/side-rail";
import { ThemeToggle } from "@/components/theme-toggle";
import { loadClubContext } from "@/lib/assessment/data";
import { canEditAssessment } from "@/lib/assessment/setup";
import { MetalSymbol } from "@/components/metal-logo";
import { ErrorReport } from "@/components/error-report/error-report";
import { MenuIconPaths } from "@/components/menu-icon";
import { loadAppliedTheme } from "@/lib/identity/data";
import { arrangeMenu, withoutHidden } from "@/lib/navigation/layout";
import { MENU_ALSO, MENU_LABELS, MENU_PATHS, MENU_SUBPAGES, TOP_BAR_ITEMS, type MenuItem } from "@/lib/navigation/menu";
import { loadClubNav } from "@/lib/navigation/data";
import { namePath } from "@/lib/profile";
import { todoCount } from "@/lib/navigation/notices";
import { t } from "@/lib/i18n";
import { signOut } from "../../logga-in/actions";
import { AccountMenu } from "./account-menu";
import { MobileMenu, SideMenu, TopMenu, type NavCopy, type NavGroups, type NavLink } from "./club-nav";
import { SeasonPicker } from "./season-picker";
import { canCreateClub, isPlatformAdmin } from "@/lib/platform";
import { SupportBanner } from "./support-banner";
import { TeamSwitcher } from "./team-switcher";
import { loadBoardAccess } from "@/lib/board/data";
import { MeetingReminder, type ReminderMeeting } from "./meeting-reminder";
import { ScrollMark } from "./scroll-mark";
import { WarmPages } from "./warm-pages";
import { ClubSplash } from "./club-splash";
import { LayerLink, OverlayGate, PendingLayer, RouteMemory } from "./overlay";

export default function ClubLayout({ children, overlay, params }: LayoutProps<"/klubb/[clubId]">) {
  return (
    <TextEditProvider>
      {/* Room at the bottom only while the Spara / Ångra bar (fixed at the bottom) shows. */}
      <div className="relative flex flex-1 flex-col has-[[data-text-edit-bar]]:pb-20 max-sm:has-[[data-text-edit-bar]]:pb-0">
        {/* A slow, dim movement in the club's colours behind everything. */}
        <AmbientBackground />
        <ClubSplash label={t("splash.loading", "Laddar klubben")} />
        {/* The club's visual identity, once an admin has applied it. */}
        <Suspense fallback={null}>
          <ClubTheme params={params} />
        </Suspense>
        {/*
          On a phone there is no bar: only the menu button left of the page's
          heading. Club, season and settings are in the menu there.
        */}
        {/*
          The top bar has no background of its own (TJ, 2026-12-26): it looks
          like the rest of the page, and gets the glass only once the page has
          scrolled under it, and no coloured stripe above it (TJ, 2026-12-26).
          The logo sits right above the folded side menu; the club's name, the
          year and the gear are on the right.
        */}
        <header className="club-topbar sticky top-0 z-40 max-sm:static">
          <div className="club-topbar-row flex items-center justify-between gap-x-3 py-2 pr-4 pl-4 lg:pl-3 max-sm:block max-sm:h-0 max-sm:p-0">
            {/* "Meny överst" (TJ, 2026-12-28): the menu's icons in the middle of the bar, between the logos. */}
            <Suspense fallback={null}>
              <div className="club-topmenu">
                <Menu params={params} top />
              </div>
            </Suspense>
            <div className="flex min-w-0 items-center gap-3 lg:w-[4.25rem] lg:justify-center">
              {/* Reads the URL and the user's role, so it streams in after the static shell. */}
              <Suspense fallback={null}>
                <div className="lg:hidden max-sm:absolute max-sm:top-2.5 max-sm:left-3 max-sm:z-30">
                  <Menu params={params} mobile />
                </div>
              </Suspense>
              <Link href="/" aria-label="Regia" className="hidden min-h-11 items-center sm:inline-flex">
                <MetalSymbol className="h-8 w-[2.1rem]" scale={1} speed={0.5} intro={false} />
              </Link>
            </div>
            {/* On a phone only the Spara / Ångra bar (fixed at the bottom) shows from here. */}
            <div className="flex min-w-0 items-center justify-end gap-1">
              {/* Meddelanden and Notiser (TJ, 2026-12-28): icons left of the club's logo, opening as a layer over the page. */}
              {/* Felanmälan (TJ, 2026-12-29): small and faintly red, just left of Meddelanden. On a phone it sits next to the logo in the menu, which opens this one's form (a corner button covered page buttons there). */}
              <Suspense fallback={null}>
                <ClubErrorReport params={params} className="max-sm:hidden" listen />
              </Suspense>
              <Suspense fallback={null}>
                <TopIcons params={params} />
              </Suspense>
              <Suspense fallback={null}>
                <div className="min-w-0 max-sm:hidden">
                  <ClubBadge params={params} />
                </div>
              </Suspense>
              <Suspense fallback={null}>
                <TopLinks params={params} />
              </Suspense>
            </div>
          </div>
        </header>
        <ScrollMark />
        <div className="flex flex-1">
          <SideRail
            copy={{ pin: t("nav.pin", "Håll menyn öppen"), unpin: t("nav.unpin", "Minimera menyn") }}
          >
            <Suspense fallback={null}>
              <Menu params={params} />
            </Suspense>
          </SideRail>
          <div className="club-page flex min-w-0 flex-1 flex-col">
            <PhoneIntroToggle />
            <Suspense fallback={null}>
              <Support params={params} />
            </Suspense>
            <Suspense fallback={null}>
              <ViewOnlyBanner params={params} />
            </Suspense>
            {children}
          </div>
        </div>
        <Suspense fallback={null}>
          <Reminder params={params} />
        </Suspense>
        <Suspense fallback={null}>
          <RouteMemory />
        </Suspense>
        <Suspense fallback={null}>
          <Warmup params={params} />
        </Suspense>
        <Suspense fallback={null}>
          <PendingLayer />
        </Suspense>
        <Suspense fallback={null}>
          <OverlayGate>{overlay}</OverlayGate>
        </Suspense>
      </div>
    </TextEditProvider>
  );
}

/**
 * The person's menu pages, loaded in the background so every click is at once
 * (TJ, 2026-12-29): first each item's own page in the menu's order, then the
 * pages under them. Only what the menu shows, so only what the person may open.
 */
async function Warmup({ params }: Pick<LayoutProps<"/klubb/[clubId]">, "params">) {
  const { clubId } = await params;
  const nav = await loadClubNav(clubId);
  if (!nav) return null;
  const inMenu = (items: MenuItem[]) => items.filter((i) => !TOP_BAR_ITEMS.includes(i));
  const main = withoutHidden(arrangeMenu(inMenu(nav.menu.main), nav.menuLayout, ""), nav.menuHidden).flatMap((s) => s.items);
  // Fler sidor (admins) after the daily pages.
  const paths = (items: MenuItem[]) => [...items.map((i) => MENU_PATHS[i]), ...items.flatMap((i) => (MENU_SUBPAGES[i] ?? []).map((s) => s.path))];
  const hrefs = [...new Set([...paths(main), ...paths(inMenu(nav.menu.more))])].map((p) => `/klubb/${clubId}/${p}`);
  return <WarmPages hrefs={hrefs} />;
}

async function ClubErrorReport({ params, className, listen }: Pick<LayoutProps<"/klubb/[clubId]">, "params"> & { className?: string; listen?: boolean }) {
  const { clubId } = await params;
  return <ErrorReport clubId={clubId} className={className} listen={listen} />;
}

/** Meetings whose reminder goes to the member's role, for the pop-up before they start. */
async function Reminder({ params }: Pick<LayoutProps<"/klubb/[clubId]">, "params">) {
  const { clubId } = await params;
  const context = await loadClubContext(clubId);
  if (!context) return null;
  const { data } = await context.supabase.rpc("my_meeting_reminders", { p_club_id: clubId });
  const rows = (data ?? []) as { id: string; title: string; held_on: string; starts_at: string; place: string | null; remind_minutes: number; can_open: boolean }[];
  if (!rows.length) return null;
  const access = await loadBoardAccess(clubId);
  const meetings: ReminderMeeting[] = rows.map((m) => ({
    id: m.id,
    title: m.title,
    heldOn: m.held_on,
    startsAt: m.starts_at.slice(0, 5),
    place: m.place,
    remindMinutes: m.remind_minutes,
    canOpen: m.can_open,
  }));
  return <MeetingReminder clubId={clubId} meetings={meetings} canWrite={access.board} />;
}

async function ClubTheme({ params }: Pick<LayoutProps<"/klubb/[clubId]">, "params">) {
  const { clubId } = await params;
  const context = await loadClubContext(clubId);
  const theme = context && (await loadAppliedTheme(context.supabase, clubId));
  // The CSS is built from checked values only (lib/identity/theme.ts).
  return theme?.css ? <style>{theme.css}</style> : null;
}

/**
 * Which club and season the person is in: the club's name, or its logo once
 * it has one, opens the switch panel (Lag, Förening); the year beside it is
 * the season picker. The team (Herr A, U19 …) is not shown (TJ, 2026-12-26).
 */
async function ClubBadge({ params, align = "right" }: Pick<LayoutProps<"/klubb/[clubId]">, "params"> & { align?: "left" | "right" }) {
  const { clubId } = await params;
  const context = await loadClubContext(clubId);
  if (!context) return null;
  const [theme, { data: memberships }, mayCreateClub] = await Promise.all([
    loadAppliedTheme(context.supabase, clubId),
    context.supabase
      .from("club_members")
      .select("clubs(id, name)")
      .eq("user_id", context.userId)
      .returns<{ clubs: { id: string; name: string } | null }[]>(),
    canCreateClub(context.supabase),
  ]);
  const src = theme?.logoUrl ?? context.club.crestUrl;
  const clubs = (memberships ?? [])
    .flatMap((m) => (m.clubs ? [m.clubs] : []))
    .sort((a, b) => a.name.localeCompare(b.name, "sv"));
  const label = src ? (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- a club's own file from Storage, any size */}
      <img src={src} alt="" className="h-8 w-auto max-w-28 shrink-0 object-contain" />
      <span className="sr-only">{context.club.name}</span>
    </>
  ) : (
    <span className="min-w-0 truncate">{context.club.name}</span>
  );
  return (
    <div className="flex min-w-0 items-center gap-1" data-testid="club-badge">
      <TeamSwitcher
        clubId={clubId}
        teamId={context.team?.id ?? null}
        teams={context.teams.map((team) => ({ id: team.id, name: team.name, viewOnly: team.access === "viewer" }))}
        clubs={clubs}
        isAdmin={context.role === "admin"}
        canCreateClub={mayCreateClub}
        label={label}
        homeHref={`/klubb/${clubId}/hem`}
        align={align}
        copy={{
          button: t("switcher.button", "Byt lag eller förening"),
          teams: t("switcher.teams", "Lag"),
          clubs: t("switcher.clubs", "Förening"),
          viewOnly: t("switcher.viewOnly", "Bara titta"),
          current: t("switcher.current", "(visas nu)"),
          manageTeams: t("switcher.manage", "Lägg till och ordna lag"),
          newClub: t("switcher.newClub", "Skapa en ny förening"),
          noOtherTeams: t("switcher.noOtherTeams", "Föreningen har bara ett lag än."),
        }}
      />
      {/* The year, with a calendar, is the season picker: says which season is on screen and opens earlier ones. */}
      {context.season && (
        <SeasonPicker
          clubId={clubId}
          seasons={context.seasons.map((s) => ({ id: s.id, label: s.label, isActive: s.isActive }))}
          viewedId={context.season.id}
          copy={seasonPickerCopy()}
        />
      )}
    </div>
  );
}

function seasonPickerCopy() {
  return {
    season: t("chapter.season", "Säsong"),
    label: t("chapter.pick", "Välj säsong"),
    current: t("chapter.current", "pågår"),
    closed: t("chapter.closed", "avslutad"),
    hint: t("chapter.hint", "Avslutade säsonger går att läsa men inte ändra."),
    onlyOne: t("chapter.onlyOne", "Här kan ni gå tillbaka till tidigare säsonger, när ni har startat nästa."),
  };
}

/** While someone from Regia is inside the club to help. */
async function Support({ params }: Pick<LayoutProps<"/klubb/[clubId]">, "params">) {
  const { clubId } = await params;
  const context = await loadClubContext(clubId);
  if (!context?.supportUntil) return null;
  return <SupportBanner clubId={clubId} clubName={context.club.name} until={context.supportUntil} />;
}

/** Shown on every page while the member may only look at the team on screen. */
async function ViewOnlyBanner({ params }: Pick<LayoutProps<"/klubb/[clubId]">, "params">) {
  const { clubId } = await params;
  const context = await loadClubContext(clubId);
  if (!context?.team || context.canEditTeam) return null;
  return (
    <div
      role="status"
      data-testid="view-only-banner"
      className="mx-4 mt-3 rounded-2xl border border-sky-300 bg-sky-50 px-4 py-2 text-sm text-sky-950 lg:mx-6 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-100"
    >
      {t("switcher.viewOnlyBanner", "Du tittar på {team}. Här kan du läsa men inte ändra något.").replace("{team}", context.team.name)}
    </div>
  );
}

const topLink =
  "flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink";

/**
 * Admins get Inställningar; leaders the settings pages open to them: Anpassa
 * Hem, Anpassa menyn (TJ, 2026-12-26), Bedömning for the head coach and the
 * sporting director (TJ, 2026-12-27) and Så räknas det.
 */
function SettingsLink({
  clubId,
  isAdmin,
  setsAssessment,
  className = topLink,
}: {
  clubId: string;
  isAdmin: boolean;
  setsAssessment: boolean;
  className?: string;
}) {
  return isAdmin ? (
    <Link href={`/klubb/${clubId}/installningar`} className={className}>
      {t("nav.settings", "Inställningar")}
    </Link>
  ) : (
    <>
      <Link href={`/klubb/${clubId}/installningar/hem`} className={className}>
        {t("nav.customizeHome", "Anpassa Hem")}
      </Link>
      <Link href={`/klubb/${clubId}/installningar/meny`} className={className}>
        {t("nav.customizeMenu", "Anpassa menyn")}
      </Link>
      {setsAssessment && (
        <Link href={`/klubb/${clubId}/installningar/bedomning`} className={className}>
          {t("nav.assessment", "Bedömning")}
        </Link>
      )}
      <Link href={`/klubb/${clubId}/installningar/sa-raknas-det`} className={className}>
        {t("nav.howItWorks", "Så räknas det")}
      </Link>
    </>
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
/**
 * Notiser and Meddelanden as icons in the top bar, each with its count. A
 * press opens a layer over the page (the page's address is intercepted by
 * @overlay); closing it goes back to where one was. On a phone they sit in
 * the top right corner.
 */
async function TopIcons({ params }: Pick<LayoutProps<"/klubb/[clubId]">, "params">) {
  const { clubId } = await params;
  const nav = await loadClubNav(clubId);
  if (!nav) return null;
  const todo = todoCount(nav.notices);
  const items = [
    {
      key: "messages",
      href: `/klubb/${clubId}/meddelanden`,
      label: t("nav.menu.messages", "Meddelanden"),
      count: nav.unreadMessages,
      countLabel: t("nav.unread", "olästa"),
    },
    { key: "notices", href: `/klubb/${clubId}/notiser`, label: t("nav.menu.notices", "Notiser"), count: todo, countLabel: t("nav.badge", "att göra") },
  ] as const;
  return (
    <div className="flex items-center gap-1 max-sm:absolute max-sm:top-2.5 max-sm:right-3 max-sm:z-30" data-testid="top-icons">
      {items.map((i) => (
        <LayerLink
          key={i.key}
          href={i.href}
          size={i.key === "notices" ? "small" : "large"}
          label={i.label}
          scroll={false}
          aria-label={i.count ? `${i.label}, ${i.count} ${i.countLabel}` : i.label}
          title={i.label}
          data-testid={`top-${i.key}`}
          className="relative grid size-11 place-items-center rounded-full text-foreground/80 hover:bg-surface-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary-ink max-sm:bg-surface/80 max-sm:shadow-sm max-sm:backdrop-blur"
        >
          <svg viewBox="0 0 24 24" className="size-[1.35rem]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <MenuIconPaths item={i.key} />
          </svg>
          {i.count > 0 && (
            <span aria-hidden className="absolute top-1 right-0.5 grid min-w-[1.1rem] place-items-center rounded-full bg-danger px-1 text-[0.625rem] leading-[1.1rem] font-bold text-white ring-2 ring-background">
              {i.count > 9 ? "9+" : i.count}
            </span>
          )}
        </LayerLink>
      ))}
    </div>
  );
}

async function TopLinks({ params }: Pick<LayoutProps<"/klubb/[clubId]">, "params">) {
  const { clubId } = await params;
  const context = await loadClubContext(clubId);
  const isAdmin = context?.role === "admin";
  const [setsAssessment, platformAdmin] = await Promise.all([
    context && !isAdmin ? canEditAssessment(context) : false,
    context ? isPlatformAdmin(context.supabase) : false,
  ]);
  return (
    <>
      <div className="max-sm:hidden">
        <AccountMenu label={t("nav.accountMenu", "Konto och inställningar")}>
          {platformAdmin && (
            <Link href="/admin" className={topLink} data-testid="admin-link">
              {t("nav.admin", "Admin")}
            </Link>
          )}
          <AccountItems clubId={clubId} isAdmin={isAdmin} setsAssessment={Boolean(setsAssessment)} hasClub={Boolean(context)} />
          <div className="mt-1 border-t border-border">
            <ServiceLinks />
          </div>
        </AccountMenu>
      </div>
      {/* Outside the menu so the Spara / Ångra bar shows while the menu is closed. */}
      {isAdmin && <TextEditBar />}
    </>
  );
}

/** What the gear menu holds; on a phone the same list sits at the bottom of the menu. */
function AccountItems({
  clubId,
  isAdmin,
  setsAssessment,
  hasClub,
}: {
  clubId: string;
  isAdmin: boolean;
  setsAssessment: boolean;
  hasClub: boolean;
}) {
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
      {hasClub && <SettingsLink clubId={clubId} isAdmin={isAdmin} setsAssessment={setsAssessment} />}
      <ThemeToggle label={t("nav.darkMode", "Mörkt läge")} />
      <MenuPlaceToggle label={t("nav.menuOnTop", "Meny överst")} className="menu-place-toggle" />
      <PhoneMenuToggle label={t("nav.quickFirst", "Smal meny först")} className="phone-menu-toggle" />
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
  const setsAssessment = Boolean(context && !isAdmin && (await canEditAssessment(context)));
  return (
    // Two to a row, so settings and account take a few short rows; Mörkt läge gets a whole row for its switch.
    <div className="grid grid-cols-2 gap-0.5 [&>*]:min-w-0 [&>[role=switch]]:order-last [&>[role=switch]]:col-span-2">
      <AccountItems clubId={clubId} isAdmin={isAdmin} setsAssessment={setsAssessment} hasClub={Boolean(context)} />
      <div className="order-last col-span-2">
        <ServiceLinks />
      </div>
    </div>
  );
}

/** Integritet and Villkor: at the bottom of the menu on a phone and of the gear menu on a computer (club pages have no page footer). */
function ServiceLinks() {
  return (
    <div className="mt-2 flex gap-1 px-1 text-xs text-muted">
      <Link href="/integritet" className="inline-flex min-h-11 items-center px-2 hover:underline">
        {t("footer.privacy", "Integritet")}
      </Link>
      <Link href="/villkor" className="inline-flex min-h-11 items-center px-2 hover:underline">
        {t("footer.terms", "Villkor")}
      </Link>
    </div>
  );
}

/** The side menu (or the row of icons in the top bar, or on small screens the Meny button): follows the member's staff role. */
async function Menu({
  params,
  mobile = false,
  top = false,
}: Pick<LayoutProps<"/klubb/[clubId]">, "params"> & { mobile?: boolean; top?: boolean }) {
  const { clubId } = await params;
  const nav = await loadClubNav(clubId);
  if (!nav) return null;
  // Others see the name a person chose, never their address: ask for it first.
  if (!nav.personName) redirect(namePath(`/klubb/${clubId}/hem`));
  const todo = todoCount(nav.notices);
  const toLink = (item: MenuItem): NavLink => ({
    item,
    path: MENU_PATHS[item],
    also: MENU_ALSO[item],
    label: t(`nav.menu.${item}`, MENU_LABELS[item]),
    badge: item === "notices" && todo ? todo : item === "messages" && nav.unreadMessages ? nav.unreadMessages : undefined,
    subs: MENU_SUBPAGES[item]?.map((sub) => ({ path: sub.path, label: t(sub.key, sub.label) })),
  });
  // The member's own order, headings and hidden pages (Anpassa menyn), else the daily pages and then Klubben.
  // Notiser and Meddelanden are icons in the top bar (TJ, 2026-12-28), not pages in the menu.
  const inMenu = (items: MenuItem[]) => items.filter((i) => !TOP_BAR_ITEMS.includes(i));
  const groups: NavGroups = {
    sections: withoutHidden(arrangeMenu(inMenu(nav.menu.main), nav.menuLayout, t("nav.clubGroup", "Klubben")), nav.menuHidden).map((s) => ({
      name: s.name,
      links: s.items.map(toLink),
    })),
    more: inMenu(nav.menu.more).map(toLink),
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
    showSubs: t("nav.showSubs", "Visa sidorna under {name}"),
    hideSubs: t("nav.hideSubs", "Dölj sidorna under {name}"),
    quick: t("nav.quick", "Snabbmeny"),
    fullMenu: t("nav.fullMenu", "Visa hela menyn"),
    report: t("report.button", "Felanmälan"),
  };
  if (top) return <TopMenu groups={groups} copy={copy} />;
  if (!mobile) return <SideMenu groups={groups} copy={copy} />;
  // On a phone the year sits inside the menu, so while a closed season is open
  // the Meny button carries it (amber, like the year chip): no line across the
  // page about it (TJ, 2026-12-26).
  const context = await loadClubContext(clubId);
  const past = context?.viewingPast && context.season ? context.season.label : null;
  return (
    <MobileMenu
      groups={groups}
      copy={copy}
      pastSeason={
        past
          ? { label: past, spoken: t("chapter.pastOnMenu", "Säsong {label} visas, bara läsning").replace("{label}", past) }
          : undefined
      }
      header={<ClubBadge params={params} align="left" />}
      footer={<PhoneMenuFooter clubId={clubId} />}
    />
  );
}
