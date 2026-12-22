import Link from "next/link";
import { Suspense } from "react";
import { TextEditBar, TextEditProvider, TextEditToggle } from "@/components/text-edit";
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

export default function ClubLayout({ children, params }: LayoutProps<"/klubb/[clubId]">) {
  return (
    <TextEditProvider>
      <div className="flex flex-1 flex-col pb-20">
        {/* The club's visual identity, once an admin has applied it. */}
        <Suspense fallback={null}>
          <ClubTheme params={params} />
        </Suspense>
        <header className="sticky top-0 z-40 border-t-4 border-b border-t-brand-stripe border-b-[var(--glass-edge)] bg-[var(--glass)] backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-x-3 px-4 py-2">
            <div className="flex min-w-0 items-center gap-3">
              {/* Reads the URL and the user's role, so it streams in after the static shell. */}
              <Suspense fallback={null}>
                <div className="lg:hidden">
                  <Menu params={params} mobile />
                </div>
              </Suspense>
              <Suspense fallback={null}>
                <ClubLogo params={params} />
              </Suspense>
              <Link href="/" className="hidden min-h-11 items-center font-semibold sm:inline-flex">
                {APP_NAME}
              </Link>
            </div>
            <div className="flex items-center gap-1">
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
          <div className="flex min-w-0 flex-1 flex-col">{children}</div>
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

/** The club's main logo, or its crest from Kom igång when no identity is applied. */
async function ClubLogo({ params }: Pick<LayoutProps<"/klubb/[clubId]">, "params">) {
  const { clubId } = await params;
  const context = await loadClubContext(clubId);
  if (!context) return null;
  const theme = await loadAppliedTheme(context.supabase, clubId);
  const src = theme?.logoUrl ?? context.club.crestUrl;
  if (!src) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a club's own file from Storage, any size
    <img src={src} alt={context.club.name} className="h-9 w-auto max-w-32 object-contain" />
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
      <AccountMenu label={t("nav.accountMenu", "Konto och inställningar")}>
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
      {context && <SettingsLink clubId={clubId} isAdmin={isAdmin} />}
      <ThemeToggle label={t("nav.darkMode", "Mörkt läge")} />
      <Link href="/konto" className={topLink}>
        {t("nav.account", "Mitt konto")}
      </Link>
      <SignOut />
      </AccountMenu>
      {/* Outside the menu so the Spara / Ångra bar shows while the menu is closed. */}
      {isAdmin && <TextEditBar />}
    </>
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
  return <MobileMenu groups={groups} copy={copy} />;
}
