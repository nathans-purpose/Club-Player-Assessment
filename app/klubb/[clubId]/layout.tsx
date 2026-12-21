import Link from "next/link";
import { Suspense } from "react";
import { TextEditProvider, TextEditToggle } from "@/components/text-edit";
import { loadClubContext } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { loadAppliedTheme } from "@/lib/identity/data";
import { staffAccess } from "@/lib/staff-tabs/access";
import { loadMyStaffRole } from "@/lib/staff-tabs/data";
import { t } from "@/lib/i18n";
import { signOut } from "../../logga-in/actions";
import { ClubNav } from "./club-nav";

export default function ClubLayout({ children, params }: LayoutProps<"/klubb/[clubId]">) {
  return (
    <TextEditProvider>
      <div className="flex flex-1 flex-col pb-20">
        {/* The club's visual identity, once an admin has applied it. */}
        <Suspense fallback={null}>
          <ClubTheme params={params} />
        </Suspense>
        <header className="border-t-4 border-b border-t-brand-stripe border-b-border bg-surface">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 px-4 py-2">
            <div className="flex items-center gap-3">
              <Suspense fallback={null}>
                <ClubLogo params={params} />
              </Suspense>
              <Link href="/" className="inline-flex min-h-11 items-center font-semibold">
                {APP_NAME}
              </Link>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {/* Reads the URL and the user's role, so it streams in after the static shell. */}
              <Suspense fallback={null}>
                <Nav params={params} />
              </Suspense>
            </div>
          </div>
        </header>
        {children}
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

/**
 * Admins get Inställningar; leaders only see Så räknas det, the one settings
 * page that is open to them.
 */
async function Nav({ params }: Pick<LayoutProps<"/klubb/[clubId]">, "params">) {
  const { clubId } = await params;
  const context = await loadClubContext(clubId);
  const staffRole = context ? await loadMyStaffRole(context) : null;
  const access = context ? staffAccess(staffRole?.area ?? null, context.role === "admin") : null;
  return (
    <>
      <ClubNav
        links={[
          ...(context ? [{ path: "spelide", label: t("nav.playingIdea", "Spelidé") }] : []),
          { path: "spelare", label: t("nav.assess", "Bedöm spelare") },
          { path: "oversikt", label: t("nav.overview", "Översikt") },
          ...(context?.team
            ? [
                { path: "matcher", label: t("nav.matches", "Matcher") },
                { path: "fys", label: t("nav.fitness", "Fys") },
                ...(access?.scouting ? [{ path: "scouting", label: t("nav.scouting", "Scouting") }] : []),
              ]
            : []),
          ...(context ? [{ path: "sasong", label: t("nav.season", "Säsong") }] : []),
          ...(context?.role === "admin"
            ? [{ path: "installningar", label: t("nav.settings", "Inställningar") }]
            : context
              ? [{ path: "installningar/sa-raknas-det", label: t("nav.howItWorks", "Så räknas det") }]
              : []),
        ]}
        label={t("nav.club", "Klubbens sidor")}
      />
      {context?.role === "admin" && (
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
      <Link
        href="/konto"
        className="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
      >
        {t("nav.account", "Mitt konto")}
      </Link>
      <form action={signOut}>
        <button
          type="submit"
          className="min-h-11 rounded-lg px-3 text-sm font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
        >
          {t("nav.signOut", "Logga ut")}
        </button>
      </form>
    </>
  );
}
