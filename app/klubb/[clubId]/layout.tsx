import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { TextEditBar, TextEditProvider, TextEditToggle } from "@/components/text-edit";
import { AmbientBackground } from "@/components/ambient-background";
import { PhoneIntroToggle } from "@/components/phone-intro";
import { SideRail } from "@/components/side-rail";
import { ThemeToggle } from "@/components/theme-toggle";
import { loadClubContext } from "@/lib/assessment/data";
import { MetalSymbol } from "@/components/metal-logo";
import { loadAppliedTheme } from "@/lib/identity/data";
import { CLUB_ITEMS, MENU_ALSO, MENU_LABELS, MENU_PATHS, MENU_SUBPAGES, type MenuItem } from "@/lib/navigation/menu";
import { loadClubNav } from "@/lib/navigation/data";
import { namePath } from "@/lib/profile";
import { todoCount } from "@/lib/navigation/notices";
import { t } from "@/lib/i18n";
import { signOut } from "../../logga-in/actions";
import { AccountMenu } from "./account-menu";
import { MobileMenu, SideMenu, type NavCopy, type NavGroups, type NavLink } from "./club-nav";
import { SeasonPicker } from "./season-picker";
import { viewSeason } from "./season-actions";
import { canCreateClub } from "@/lib/platform";
import { TeamSwitcher } from "./team-switcher";
import { loadBoardAccess } from "@/lib/board/data";
import { MeetingReminder, type ReminderMeeting } from "./meeting-reminder";

export default function ClubLayout({ children, params }: LayoutProps<"/klubb/[clubId]">) {
  return (
    <TextEditProvider>
      {/* Room at the bottom only while the Spara / Ångra bar (fixed at the bottom) shows. */}
      <div className="relative flex flex-1 flex-col has-[[data-text-edit-bar]]:pb-20 max-sm:has-[[data-text-edit-bar]]:pb-0">
        {/* A slow, dim movement in the club's colours behind everything. */}
        <AmbientBackground />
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
              <Link href="/" aria-label="Regia" className="hidden min-h-11 items-center sm:inline-flex">
                <MetalSymbol className="h-8 w-[2.1rem]" scale={1} speed={0.5} intro={false} />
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
              <PastSeasonBanner params={params} />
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
      </div>
    </TextEditProvider>
  );
}

/** The board's coming meetings with a reminder, for the pop-up before they start. */
async function Reminder({ params }: Pick<LayoutProps<"/klubb/[clubId]">, "params">) {
  const { clubId } = await params;
  const context = await loadClubContext(clubId);
  if (!context) return null;
  const access = await loadBoardAccess(clubId);
  if (!access.read) return null;
  const today = new Date();
  const iso = (days: number) => new Date(today.getTime() + days * 86_400_000).toISOString().slice(0, 10);
  const { data } = await context.supabase
    .from("board_meetings")
    .select("id, title, held_on, starts_at, place, remind_minutes")
    .eq("club_id", clubId)
    .eq("minutes_done", false)
    .not("starts_at", "is", null)
    .not("remind_minutes", "is", null)
    .gte("held_on", iso(-1))
    .lte("held_on", iso(2));
  const meetings: ReminderMeeting[] = (data ?? []).map((m) => ({
    id: m.id as string,
    title: m.title as string,
    heldOn: m.held_on as string,
    startsAt: (m.starts_at as string).slice(0, 5),
    place: (m.place as string | null) ?? null,
    remindMinutes: m.remind_minutes as number,
  }));
  if (!meetings.length) return null;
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
 * Which club, team and season the person is in, centred in the top bar: the
 * club's main logo (or its crest from Kom igång), the club's name, the team
 * (its level, e.g. Herr A) and the season.
 */
async function ClubBadge({ params }: Pick<LayoutProps<"/klubb/[clubId]">, "params">) {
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
  return (
    <div className="flex min-w-0 items-center justify-center gap-1" data-testid="club-badge">
      {/* Switch team (Herr A, U19 …) or club: left of the name, away from the year. */}
      <TeamSwitcher
        clubId={clubId}
        teamId={context.team?.id ?? null}
        teams={context.teams.map((team) => ({ id: team.id, name: team.name, viewOnly: team.access === "viewer" }))}
        clubs={clubs}
        isAdmin={context.role === "admin"}
        canCreateClub={mayCreateClub}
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
      <Link
        href={`/klubb/${clubId}/hem`}
        className="flex min-h-11 min-w-0 items-center gap-2.5 rounded-xl px-2 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
      >
        {src && (
          // eslint-disable-next-line @next/next/no-img-element -- a club's own file from Storage, any size
          <img src={src} alt="" className="h-8 w-auto max-w-24 shrink-0 object-contain" />
        )}
        {/* On a phone the team is what changes, so it takes the club name's place. */}
        <span className={`min-w-0 truncate text-[15px] font-semibold ${context.team?.name ? "hidden md:inline" : ""}`}>
          {context.club.name}
        </span>
        {context.team?.name && (
          <span className="min-w-0 truncate text-[15px] font-semibold md:shrink-0 md:text-sm md:font-normal md:text-muted">
            {context.team.name}
          </span>
        )}
      </Link>
      {/* The year, with a calendar, is the season picker: says which season is on screen and opens earlier ones. */}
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
            onlyOne: t("chapter.onlyOne", "Här kan ni gå tillbaka till tidigare säsonger, när ni har startat nästa."),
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
  const back = context.activeSeason?.label ?? "";
  // One slim line: the season on screen and the way back, nothing more.
  return (
    <div
      role="status"
      data-testid="past-season-banner"
      className="flex items-center justify-center gap-x-3 border-b border-amber-300 bg-amber-100 px-4 text-xs leading-none text-amber-950 max-sm:pl-28 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-100"
    >
      <span className="truncate py-1">
        {t("chapter.viewing", "Säsong {label}").replace("{label}", context.season.label)}
        <span className="max-sm:hidden"> · {t("chapter.closed", "avslutad")}</span> · {t("chapter.readOnly", "bara läsning")}
      </span>
      <form action={viewSeason.bind(null, clubId, null, `/klubb/${clubId}/hem`)} className="shrink-0">
        {/* The 44 px touch area overlaps the line without making it taller. */}
        <button
          type="submit"
          className="relative py-1 font-semibold underline-offset-2 hover:underline before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2"
        >
          <span className="max-sm:hidden">{t("chapter.back", "Tillbaka till {label}").replace("{label}", back)}</span>
          <span className="sm:hidden">{t("chapter.backShort", "Till {label}").replace("{label}", back)}</span> ›
        </button>
      </form>
    </div>
  );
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
    // Two to a row, so settings and account take a few short rows; Mörkt läge gets a whole row for its switch.
    <div className="grid grid-cols-2 gap-0.5 [&>*]:min-w-0 [&>[role=switch]]:order-last [&>[role=switch]]:col-span-2">
      <AccountItems clubId={clubId} isAdmin={isAdmin} hasClub={Boolean(context)} />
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

/** The side menu (or, on small screens, the Meny button): follows the member's staff role. */
async function Menu({ params, mobile = false }: Pick<LayoutProps<"/klubb/[clubId]">, "params"> & { mobile?: boolean }) {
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
    badge: item === "notices" && todo ? todo : undefined,
    subs: MENU_SUBPAGES[item]?.map((sub) => ({ path: sub.path, label: t(sub.key, sub.label) })),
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
    showSubs: t("nav.showSubs", "Visa sidorna under {name}"),
    hideSubs: t("nav.hideSubs", "Dölj sidorna under {name}"),
    quick: t("nav.quick", "Snabbmeny"),
    fullMenu: t("nav.fullMenu", "Visa hela menyn"),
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
