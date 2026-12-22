import Link from "next/link";
import { Suspense } from "react";
import { TextEditProvider, TextEditToggle } from "@/components/text-edit";
import { loadClubContext } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { loadAppliedTheme } from "@/lib/identity/data";
import { CLUB_ITEMS, MENU_ALSO, MENU_LABELS, MENU_PATHS, type MenuItem } from "@/lib/navigation/menu";
import { loadClubNav } from "@/lib/navigation/data";
import { todoCount } from "@/lib/navigation/notices";
import { t } from "@/lib/i18n";
import { signOut } from "../../logga-in/actions";
import { MobileMenu, SideMenu, type NavCopy, type NavGroups, type NavLink } from "./club-nav";

export default function ClubLayout({ children, params }: LayoutProps<"/klubb/[clubId]">) {
  return (
    <TextEditProvider>
      <div className="flex flex-1 flex-col pb-20">
        {/* The club's visual identity, once an admin has applied it. */}
        <Suspense fallback={null}>
          <ClubTheme params={params} />
        </Suspense>
        <header className="border-t-4 border-b border-t-brand-stripe border-b-border bg-surface">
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
          <aside className="hidden w-60 shrink-0 border-r border-border bg-surface px-3 py-5 lg:block">
            <div className="sticky top-4">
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
  "flex min-h-11 items-center rounded-lg px-3 text-sm font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink";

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

/** The top bar holds only the account: Inställningar, Mitt konto and Logga ut (and Redigera texter for admins). */
async function TopLinks({ params }: Pick<LayoutProps<"/klubb/[clubId]">, "params">) {
  const { clubId } = await params;
  const context = await loadClubContext(clubId);
  const isAdmin = context?.role === "admin";
  return (
    <>
      {isAdmin && (
        <TextEditToggle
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
      {context && (
        <span className="hidden sm:contents">
          <SettingsLink clubId={clubId} isAdmin={isAdmin} />
        </span>
      )}
      <Link href="/konto" className={topLink}>
        {t("nav.account", "Mitt konto")}
      </Link>
      <span className="hidden sm:contents">
        <SignOut />
      </span>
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
    role: nav.roleName ? t("nav.role", "Du är {role}").replace("{role}", nav.roleName) : null,
    open: t("nav.open", "Meny"),
    close: t("nav.close", "Stäng"),
    badge: t("nav.badge", "att göra"),
  };
  if (!mobile) return <SideMenu groups={groups} copy={copy} />;
  const item =
    "flex min-h-11 items-center rounded-lg px-3 font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink";
  return (
    <MobileMenu
      groups={groups}
      copy={copy}
      footer={
        <div className="flex flex-col gap-0.5 sm:hidden">
          <SettingsLink clubId={clubId} isAdmin={nav.isAdmin} className={item} />
          <SignOut className={item} />
        </div>
      }
    />
  );
}
