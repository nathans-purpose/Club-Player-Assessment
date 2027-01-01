import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AmbientBackground } from "@/components/ambient-background";
import { InfoTip } from "@/components/info-tip";
import { MetalSymbol } from "@/components/metal-logo";
import { loadAppliedTheme } from "@/lib/identity/data";
import { t } from "@/lib/i18n";
import { canCreateClub, isPlatformAdmin } from "@/lib/platform";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "./logga-in/actions";

type Membership = {
  role: "admin" | "leader";
  staff_role_id: string | null;
  clubs: { id: string; name: string; crest_url: string | null } | null;
};

/** "Solna FC" → "SF": shown in the tile when the club has no logo yet. */
function initials(name: string) {
  const words = name.split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : name.slice(0, 2)).toUpperCase();
}

export default function HomePage({ searchParams }: PageProps<"/">) {
  return (
    <div className="relative flex flex-1 flex-col">
      {/* The same moving background and glass as inside the club. */}
      <AmbientBackground />
      <header>
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-3">
          <MetalSymbol className="h-8 w-[2.1rem]" scale={1} speed={0.5} intro={false} />
          <span className="sr-only">Regia</span>
          <div className="flex items-center gap-1">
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
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8">
        <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
          <HomeContent searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

// Reads the session, so it streams in behind the Suspense boundary.
async function HomeContent({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) redirect("/logga-in");

  // Invitations are no longer links (TJ, 2026-12-29): any open invitation to
  // this address is taken here, the first time the person opens Regia.
  const [, { data: newClub }] = await Promise.all([
    supabase.rpc("accept_my_invites"),
    supabase.rpc("claim_my_club_invite"),
  ]);

  const [{ data: profile }, { data: memberships }, mayCreateClub, platformAdmin] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle(),
    supabase.from("club_members").select("role, staff_role_id, clubs(id, name, crest_url)").eq("user_id", userId).returns<Membership[]>(),
    canCreateClub(supabase),
    isPlatformAdmin(supabase),
  ]);
  const newRequests = platformAdmin
    ? ((
        await supabase.from("contact_requests").select("id", { count: "exact", head: true }).eq("status", "new")
      ).count ?? 0)
    : 0;

  // Others see the name a person chose, never their address: ask for it first.
  if (!profile?.full_name) redirect("/konto/namn");
  // Invited by Regia to start a club that does not exist yet: straight to it.
  if (newClub && !(memberships ?? []).some((m) => m.role === "admin")) redirect("/kom-igang/klubb");
  const name = profile.full_name;
  const { raderad } = await searchParams;
  const clubs = (memberships ?? [])
    .filter((m) => m.clubs)
    .sort((a, b) => a.clubs!.name.localeCompare(b.clubs!.name, "sv"));
  // Each club's own logo (Visuell identitet) and the person's role there.
  const roleIds = clubs.flatMap((m) => (m.staff_role_id ? [m.staff_role_id] : []));
  const [themes, { data: staffRoles }] = await Promise.all([
    Promise.all(clubs.map((m) => loadAppliedTheme(supabase, m.clubs!.id))),
    roleIds.length > 0
      ? supabase.from("staff_roles").select("id, name").in("id", roleIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
  ]);
  const logos = new Map(clubs.flatMap((m, i) => (themes[i]?.logoUrl ? [[m.clubs!.id, themes[i]!.logoUrl!] as const] : [])));
  const staffRoleNames = new Map((staffRoles ?? []).map((r) => [r.id as string, r.name as string]));

  return (
    <>
      <h1 className="text-2xl font-bold [overflow-wrap:anywhere]">
        {name ? t("home.greeting", "Hej {name}!").replace("{name}", name) : t("home.greetingNoName", "Hej!")}
      </h1>

      {raderad === "1" && clubs.length > 0 && (
        <p role="status" className="card p-4">
          {t("home.clubDeleted", "Klubben och all dess data är raderad.")}
        </p>
      )}

      {platformAdmin && (
        <Link
          href="/admin"
          className="card flex min-h-11 items-center justify-between gap-3 px-4 py-3 font-medium hover:bg-surface-muted"
          data-testid="requests-link"
        >
          {t("home.admin", "Admin")}
          <span className={newRequests > 0 ? "font-semibold text-primary-ink" : "text-muted"}>
            {newRequests > 0
              ? t("home.requests.new", "{n} nya förfrågningar").replace("{n}", String(newRequests))
              : t("home.requests.none", "Inga nya förfrågningar")}{" "}
            ›
          </span>
        </Link>
      )}

      {clubs.length > 0 ? (
        <section aria-labelledby="clubs-heading" className="flex flex-col gap-3">
          <h2 id="clubs-heading" className="text-lg font-semibold">
            {t("home.clubs.title", "Dina föreningar")}
          </h2>
          {/*
            One tile per club: the whole tile opens the club's Hem. Everything
            else (assessing, adding players, a new club) is inside the club and
            its switch button; admins keep Bjud in ledare here (TJ, 2026-12-27).
          */}
          <ul className="grid gap-4 sm:grid-cols-2">
            {clubs.map((m) => {
              const club = m.clubs!;
              const logo = logos.get(club.id) ?? club.crest_url;
              const roleText = [staffRoleNames.get(m.staff_role_id ?? ""), m.role === "admin" ? t("role.admin", "Admin") : null]
                .filter(Boolean)
                .join(" · ") || t("role.leader", "Ledare");
              return (
                <li key={club.id} className="card card-glow relative flex min-h-32 flex-col justify-between gap-4 p-5">
                  <Link
                    href={`/klubb/${club.id}/hem`}
                    className="flex min-h-11 items-center gap-4 rounded-lg after:absolute after:inset-0 after:rounded-[1.25rem] after:content-[''] focus-visible:outline-2 focus-visible:outline-primary-ink"
                    data-testid="club-tile"
                  >
                    {logo ? (
                      // eslint-disable-next-line @next/next/no-img-element -- a club's own file from Storage, any size
                      <img src={logo} alt="" className="h-12 w-12 shrink-0 object-contain" />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-tile text-lg font-bold"
                      >
                        {initials(club.name)}
                      </span>
                    )}
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-lg font-semibold [overflow-wrap:anywhere]">{club.name}</span>
                      <span className="text-sm text-muted">{roleText}</span>
                    </span>
                    <span aria-hidden="true" className="text-2xl text-muted">
                      ›
                    </span>
                  </Link>
                  {m.role === "admin" && (
                    <Link
                      href={`/klubb/${club.id}/installningar/ledare`}
                      className="relative z-10 inline-flex min-h-11 items-center gap-2 self-start rounded-full border border-[var(--glass-edge)] bg-[var(--glass)] px-4 text-sm font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
                    >
                      <span aria-hidden="true">+</span>
                      {t("home.clubs.leaders", "Bjud in ledare")}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ) : (
        <NoClub deleted={raderad === "1"} mayCreateClub={mayCreateClub} />
      )}
    </>
  );
}

/**
 * No club (any more): two equal tiles with what the person can do next (TJ,
 * 2027-01-01). After deleting their club they land here, never in Kom igång.
 */
function NoClub({ deleted, mayCreateClub }: { deleted: boolean; mayCreateClub: boolean }) {
  const tile =
    "card card-glow flex min-h-32 flex-col justify-between gap-4 p-5 focus-visible:outline-2 focus-visible:outline-primary-ink";
  return (
    <section aria-labelledby="no-club-heading" className="flex flex-col gap-3" data-testid="no-club">
      <div className="flex items-center gap-2" role={deleted ? "status" : undefined}>
        <h2 id="no-club-heading" className="text-lg font-semibold">
          {deleted
            ? t("home.clubDeletedTitle", "Klubben är raderad")
            : t("home.noClub.title", "Du är inte med i någon klubb än")}
        </h2>
        <InfoTip label={t("home.noClub.about", "Om klubbar")}>
          {t("home.noClub.body", "När en admin i din klubb bjuder in dig syns klubben här nästa gång du loggar in.")}
        </InfoTip>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2">
        <li className="flex">
          {mayCreateClub ? (
            <Link href="/kom-igang/klubb" className={`${tile} flex-1`} data-testid="no-club-create">
              <TileIcon>+</TileIcon>
              <span className="text-lg font-semibold">{t("home.noClub.createNew", "Skapa en ny klubb")}</span>
            </Link>
          ) : (
            <Link href="/valkommen#kontakt" className={`${tile} flex-1`} data-testid="no-club-contact">
              <TileIcon>✉</TileIcon>
              <span className="text-lg font-semibold">{t("landing.nav.contact", "Kontakta oss")}</span>
            </Link>
          )}
        </li>
        <li className="flex">
          <Link href="/konto#radera" className={`${tile} flex-1`} data-testid="no-club-delete-account">
            <TileIcon>×</TileIcon>
            <span className="text-lg font-semibold">{t("home.noClub.deleteAccount", "Radera mitt konto")}</span>
          </Link>
        </li>
      </ul>
    </section>
  );
}

function TileIcon({ children }: { children: string }) {
  return (
    <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-full bg-tile text-2xl font-semibold">
      {children}
    </span>
  );
}
