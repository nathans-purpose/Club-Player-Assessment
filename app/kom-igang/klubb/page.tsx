import type { Metadata } from "next";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { canCreateClub } from "@/lib/platform";
import { createClient } from "@/lib/supabase/server";
import { Stepper } from "../stepper";
import { ClubForm } from "./club-form";

export const metadata: Metadata = { title: `Skapa klubben – ${APP_NAME}` };

// Kom igång 2: club and first team. The proxy guarantees a signed-in user.
// While clubs come in by invitation, only platform admins get the form.
export default function ClubStepPage() {
  return (
    <Suspense fallback={<div className="min-h-64" />}>
      <ClubStep />
    </Suspense>
  );
}

async function ClubStep() {
  const supabase = await createClient();
  if (!(await canCreateClub(supabase))) {
    // Someone who already has a club (for example the one their invitation
    // just created) goes into it, never to the "by invitation" dead end.
    const home = await existingClubHome(supabase);
    if (home) redirect(home);
    return <SignupClosed />;
  }
  return (
    <>
      <Stepper current={2} />
      <div>
        <h1 className="text-2xl font-bold">{t("onboarding.club.title", "Skapa klubben")}</h1>
        <p className="mt-2 text-muted">
          {t(
            "onboarding.club.intro",
            "Börja med ett lag. Du blir klubbens admin och kan bjuda in fler ledare i sista steget.",
          )}
        </p>
      </div>
      <ClubForm
        copy={{
          clubName: t("onboarding.club.clubName", "Klubbens namn"),
          clubNamePlaceholder: t("onboarding.club.clubNamePlaceholder", "Till exempel Exempelklubben IF"),
          teamName: t("onboarding.club.teamName", "Lagets namn"),
          teamNameHint: t("onboarding.club.teamNameHint", "Till exempel Herr A, Dam U19 eller P15."),
          gameFormat: t("onboarding.club.gameFormat", "Spelform"),
          gameFormatHint: t(
            "onboarding.club.gameFormatHint",
            "Styr vilka positioner som visas på planen. Du kan ändra dem senare.",
          ),
          gameFormatOption: t("onboarding.club.gameFormatOption", "{n} mot {n}"),
          hasMinors: t("onboarding.club.hasMinors", "Är några spelare under 18 år?"),
          hasMinorsHint: t(
            "onboarding.club.hasMinorsHint",
            "Då får du en informationstext till vårdnadshavare innan ni börjar bedöma.",
          ),
          seasonFormat: t("onboarding.club.seasonFormat", "Hur går er säsong?"),
          seasonFormatHint: t(
            "onboarding.club.seasonFormatHint",
            "Varje säsong blir ett eget kapitel i appen. Det går att ändra senare under Inställningar.",
          ),
          seasonCalendar: t("onboarding.club.seasonCalendar", "Vår till höst"),
          seasonCalendarHint: t("onboarding.club.seasonCalendarHint", "Följer kalenderåret, som i Sverige och Norge."),
          seasonSplit: t("onboarding.club.seasonSplit", "Höst till vår"),
          seasonSplitHint: t(
            "onboarding.club.seasonSplitHint",
            "Går över två år, som i Danmark och större delen av Europa.",
          ),
          seasonStartMonth: t("onboarding.club.seasonStartMonth", "Ny säsong börjar i"),
          yes: t("common.yes", "Ja"),
          no: t("common.no", "Nej"),
          crest: t("onboarding.club.crest", "Klubbmärke (valfritt)"),
          crestHint: t("onboarding.club.crestHint", "PNG, JPG eller WebP, högst 2 MB."),
          crestRemove: t("onboarding.club.crestRemove", "Ta bort klubbmärket"),
          preview: t("onboarding.club.preview", "Förhandsvisning"),
          previewClubName: t("onboarding.club.previewClubName", "Klubbens namn"),
          previewTeamName: t("onboarding.club.previewTeamName", "Lagets namn"),
          previewMinors: t("onboarding.club.previewMinors", "Spelare under 18"),
          submit: t("onboarding.club.submit", "Skapa klubben"),
          submitting: t("onboarding.club.submitting", "Skapar …"),
        }}
      />
    </>
  );
}

/** Hem of the club the person most recently joined, or null with no club. */
async function existingClubHome(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;
  const { data } = await supabase
    .from("club_members")
    .select("club_id")
    .eq("user_id", userId)
    .order("joined_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.club_id ? `/klubb/${data.club_id}/hem` : null;
}

function SignupClosed() {
  return (
    <section className="card mx-auto flex w-full max-w-md flex-col gap-3 p-6" data-testid="signup-closed">
      <h1 className="text-2xl font-bold">{t("onboarding.closed.title", "Nya föreningar via inbjudan")}</h1>
      <p className="text-muted">
        {t(
          "onboarding.closed.body",
          "Just nu tar vi in ett fåtal föreningar i taget. Har du fått en inbjudan, öppna länken i den. Annars kan du skriva till oss.",
        )}
      </p>
      <div className="flex flex-wrap gap-x-4 gap-y-2 pt-2">
        <Link
          href="/valkommen#kontakt"
          className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 font-semibold text-on-primary hover:opacity-90"
        >
          {t("landing.nav.contact", "Kontakta oss")}
        </Link>
        <Link href="/" className="inline-flex min-h-11 items-center font-semibold text-primary-ink hover:underline">
          {t("account.back", "Till startsidan")}
        </Link>
      </div>
    </section>
  );
}
