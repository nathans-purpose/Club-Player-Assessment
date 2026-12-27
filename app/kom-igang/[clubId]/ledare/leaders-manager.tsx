import Link from "next/link";
import { CopyButton } from "@/components/copy-button";
import { InfoTip } from "@/components/info-tip";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { personName } from "@/lib/profile";
import { formatInviteExpiry, inviteMailto, invitePath } from "@/lib/invites";
import { requireAdminClub } from "@/lib/onboarding/club";
import { siteOrigin } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";
import { createLinkInvite } from "./actions";
import { LeadersForm } from "./leaders-form";

const roleLabel = (role: string) => (role === "admin" ? t("role.admin", "Admin") : t("role.leader", "Ledare"));

/**
 * Inviting leaders: by email, with a shared link, and who is in the club.
 * Kom igång step 7 shows it with the next steps beside it; Inställningar ›
 * Bjud in ledare shows the same lists on their own.
 */
export async function LeadersManager({ clubId, inSettings = false }: { clubId: string; inSettings?: boolean }) {
  const { club, userId } = await requireAdminClub(clubId);

  const supabase = await createClient();
  const now = new Date().toISOString();
  const [{ data: members }, { data: invites }, origin, { data: staffRoles }, { data: teamRows }] = await Promise.all([
    supabase.from("club_members").select("user_id, role, staff_role_id").eq("club_id", clubId).order("joined_at"),
    supabase
      .from("invites")
      .select("id, email, role, staff_role_id, token, expires_at")
      .eq("club_id", clubId)
      .is("accepted_at", null)
      .gt("expires_at", now)
      .order("created_at", { ascending: false }),
    siteOrigin(),
    supabase.from("staff_roles").select("id, key, name").eq("club_id", clubId).order("sort_order").order("name"),
    supabase.from("teams").select("id, name").eq("club_id", clubId).order("sort_order").order("created_at"),
  ]);
  const roleOptions = (staffRoles ?? []).map((r) => ({ id: r.id as string, name: r.name as string }));
  const staffRoleName = (id: string | null) => roleOptions.find((r) => r.id === id)?.name;
  const defaultStaffRoleId =
    ((staffRoles ?? []).find((r) => r.key === "assistant_coach")?.id as string | undefined) ?? roleOptions[0]?.id ?? "";
  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, full_name")
    .in(
      "id",
      (members ?? []).map((m) => m.user_id),
    );
  const profileById = new Map((profiles ?? []).map((p) => [p.id, p]));

  const emailInvites = (invites ?? []).filter((i) => i.email);
  const linkInvite = (invites ?? []).find((i) => !i.email && i.role === "leader");
  const linkUrl = linkInvite ? origin + invitePath(linkInvite.token) : null;

  const copyLabels = {
    label: t("onboarding.leaders.copyLink", "Kopiera länk"),
    copiedLabel: t("onboarding.leaders.copied", "Kopierad!"),
  };

  return (
    <div className={inSettings ? "flex flex-col gap-8" : "grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_18rem]"}>
      <div className="flex flex-col gap-8">
        {inSettings ? (
          // Inside the app the explanation waits behind the "i" (TJ, 2026-12-26).
          <div>
            <p className="text-sm text-muted">{club.name}</p>
            <div className="mt-1 flex items-center gap-2">
              <h1 className="text-2xl font-bold">{t("settings.leaders", "Bjud in ledare")}</h1>
              <InfoTip label={t("common.aboutPage", "Om sidan")}>
                <p>{t(
              "onboarding.leaders.intro",
              "Välj vilken roll var och en har i klubben, till exempel assisterande tränare, sportchef eller styrelse. Rollen bestämmer vad man fyller i och ser i identiteten. Admins kan dessutom ändra inställningar och bjuda in fler.",
            )}</p>
              </InfoTip>
            </div>
          </div>
        ) : (
          <div>
            <h1 className="text-2xl font-bold">{t("onboarding.leaders.title", "Bjud in ledarna")}</h1>
            <p className="mt-2 text-muted">
              {t(
              "onboarding.leaders.intro",
              "Välj vilken roll var och en har i klubben, till exempel assisterande tränare, sportchef eller styrelse. Rollen bestämmer vad man fyller i och ser i identiteten. Admins kan dessutom ändra inställningar och bjuda in fler.",
            )}
            </p>
          </div>
        )}

        <section aria-labelledby="email-invites" className="flex flex-col gap-3">
          <h2 id="email-invites" className="text-lg font-semibold">
            {t("onboarding.leaders.byEmail", "Bjud in med e-post")}
          </h2>
          <LeadersForm
            clubId={clubId}
            staffRoles={roleOptions}
            defaultStaffRoleId={defaultStaffRoleId}
            teams={(teamRows ?? []).map((team) => ({ id: team.id as string, name: team.name as string }))}
            copy={{
              email: t("onboarding.leaders.email", "E-postadress"),
              emailPlaceholder: t("onboarding.leaders.emailPlaceholder", "namn@exempel.se"),
              role: t("onboarding.leaders.role", "Roll"),
              leader: t("role.leader", "Ledare"),
              admin: t("role.admin", "Admin"),
              rowLabel: t("onboarding.leaders.rowLabel", "Ledare {n}"),
              removeLabel: t("onboarding.leaders.removeLabel", "Ta bort rad {n}"),
              addRow: t("onboarding.leaders.addRow", "+ Lägg till ledare"),
              submit: t("onboarding.leaders.submit", "Skapa inbjudningar"),
              submitting: t("onboarding.leaders.submitting", "Skapar …"),
              invalidEmail: t("onboarding.leaders.invalidEmail", "Skriv en giltig e-postadress."),
              created: t("onboarding.leaders.created", "{count} inbjudningar är skapade. Skicka länkarna nedan."),
              createdOne: t("onboarding.leaders.createdOne", "Inbjudan är skapad. Skicka länken nedan."),
              skipped: t("onboarding.leaders.skipped", "Redan inbjudna eller med i klubben: {emails}."),
              staffRole: t("onboarding.leaders.staffRole", "Roll i klubben"),
            }}
          />
        </section>

        {emailInvites.length > 0 && (
          <section aria-labelledby="pending-invites" className="flex flex-col gap-3">
            <h2 id="pending-invites" className="text-lg font-semibold">
              {t("onboarding.leaders.pending", "Väntar på svar")}
            </h2>
            <p className="text-sm text-muted">
              {t(
                "onboarding.leaders.pendingHint",
                "Skicka länken till var och en, till exempel med knappen Skicka e-post som öppnar ditt e-postprogram. Länken fungerar bara för den adressen.",
              )}
            </p>
            <ul className="flex flex-col gap-2">
              {emailInvites.map((invite) => {
                const link = origin + invitePath(invite.token);
                const expires = formatInviteExpiry(invite.expires_at);
                return (
                  <li
                    key={invite.id}
                    className="flex flex-col gap-3 card p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{invite.email}</p>
                      <p className="text-sm text-muted">
                        {[staffRoleName(invite.staff_role_id), roleLabel(invite.role)].filter(Boolean).join(", ")} ·{" "}
                        {t("onboarding.leaders.expires", "gäller till {date}").replace("{date}", expires)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <CopyButton value={link} {...copyLabels} />
                      <a
                        href={inviteMailto({
                          email: invite.email!,
                          clubName: club.name,
                          appName: APP_NAME,
                          link,
                          expires,
                          role: invite.role as "admin" | "leader",
                        })}
                        className="flex min-h-11 items-center rounded-lg bg-primary px-4 font-semibold text-on-primary hover:opacity-90"
                      >
                        {t("onboarding.leaders.sendEmail", "Skicka e-post")}
                      </a>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <section
          aria-labelledby="link-invite"
          className="flex flex-col gap-3 card p-4"
        >
          <h2 id="link-invite" className="text-lg font-semibold">
            {t("onboarding.leaders.link.title", "Inbjudningslänk")}
          </h2>
          <p className="text-sm text-muted">
            {t(
              "onboarding.leaders.link.body",
              "Dela länken i till exempel ledargruppens chatt. Alla som öppnar den blir ledare i klubben. Den gäller i 7 dagar.",
            )}
          </p>
          {linkUrl && linkInvite ? (
            <>
              <label htmlFor="invite-link" className="sr-only">
                {t("onboarding.leaders.link.title", "Inbjudningslänk")}
              </label>
              <input
                id="invite-link"
                readOnly
                value={linkUrl}
                className="min-h-11 w-full rounded-lg border border-border bg-surface-muted px-3 font-mono text-sm"
              />
              <div className="flex flex-wrap items-center gap-3">
                <CopyButton value={linkUrl} {...copyLabels} />
                <span className="text-sm text-muted">
                  {t("onboarding.leaders.expires", "gäller till {date}").replace(
                    "{date}",
                    formatInviteExpiry(linkInvite.expires_at),
                  )}
                </span>
              </div>
            </>
          ) : (
            <form action={createLinkInvite.bind(null, clubId)}>
              <button
                type="submit"
                className="min-h-11 rounded-lg border border-border bg-surface px-4 font-medium hover:bg-surface-muted"
              >
                {t("onboarding.leaders.link.create", "Skapa inbjudningslänk")}
              </button>
            </form>
          )}
        </section>

        <section aria-labelledby="members" className="flex flex-col gap-3">
          <h2 id="members" className="text-lg font-semibold">
            {t("onboarding.leaders.members", "Med i klubben")}
          </h2>
          <ul className="flex flex-col gap-2">
            {(members ?? []).map((m) => {
              const p = profileById.get(m.user_id);
              return (
                <li
                  key={m.user_id}
                  className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-2"
                >
                  <span className="min-w-0 truncate">
                    {personName(p?.full_name, staffRoleName(m.staff_role_id) ?? roleLabel(m.role))}
                    {m.user_id === userId && <span className="text-muted"> ({t("common.you", "du")})</span>}
                  </span>
                  <span className="text-sm text-muted">
                    {[staffRoleName(m.staff_role_id), m.role === "admin" ? roleLabel(m.role) : null].filter(Boolean).join(", ")}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        {!inSettings && (
        <div className="border-t border-border pt-4">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 font-semibold text-on-primary hover:opacity-90"
          >
            {t("onboarding.leaders.done", "Klart, gå till startsidan")}
          </Link>
        </div>
        )}
      </div>

      {!inSettings && (
      <aside aria-labelledby="next-steps" className="lg:sticky lg:top-6 lg:self-start">
        <div className="card-muted p-4">
          <h2 id="next-steps" className="font-semibold">
            {t("onboarding.next.title", "Nästa steg (valfritt)")}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {t(
              "onboarding.next.body",
              "Klubben fungerar redan med standardinställningarna. Du kan anpassa dem när du vill under Inställningar.",
            )}
          </p>
          <ul className="mt-3 flex flex-col gap-3 text-sm">
            <li>
              <Link
                href={`/klubb/${clubId}/installningar/visuell-identitet`}
                className="inline-flex min-h-11 items-center font-medium underline"
              >
                {t("onboarding.next.identity", "Visuell identitet")}
              </Link>
              <p className="text-muted">{t("onboarding.next.identityBody", "Klubbens färger, typsnitt och logga.")}</p>
            </li>
            <li>
              <Link
                href={`/klubb/${clubId}/installningar/kategorier`}
                className="inline-flex min-h-11 items-center font-medium underline"
              >
                {t("onboarding.next.categories", "Bedömningskategorier")}
              </Link>
              <p className="text-muted">
                {t("onboarding.next.categoriesBody", "Vad ledarna betygsätter. Sex kategorier finns förifyllda.")}
              </p>
            </li>
            <li>
              <Link
                href={`/klubb/${clubId}/installningar/positioner`}
                className="inline-flex min-h-11 items-center font-medium underline"
              >
                {t("onboarding.next.positions", "Positioner på planen")}
              </Link>
              <p className="text-muted">
                {t("onboarding.next.positionsBody", "Vilka positioner som visas och hur många ni behöver på varje.")}
              </p>
            </li>
          </ul>
        </div>
      </aside>
      )}
    </div>
  );
}
