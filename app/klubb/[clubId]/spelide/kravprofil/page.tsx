import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireClubMember } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { InfoTip } from "@/components/info-tip";
import { t } from "@/lib/i18n";
import { canEditAssessment } from "@/lib/assessment/setup";
import { loadPlayingIdea, loadStaff, loadStoredProfile } from "@/lib/playing-idea/data";
import { buildProfile } from "@/lib/playing-idea/profile";
import { ownParts } from "@/lib/playing-idea/staff";
import { FlowBack, FlowTrail, flowSteps, onboardingNextFrom } from "../flow";
import { ProfileEditor } from "./profile-editor";

export const metadata: Metadata = { title: `Kravprofil – ${APP_NAME}` };

export default function ProfilePage({ params, searchParams }: PageProps<"/klubb/[clubId]/spelide/kravprofil">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Profile params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Profile({ params, searchParams }: PageProps<"/klubb/[clubId]/spelide/kravprofil">) {
  const { clubId } = await params;
  const onboardingNext = onboardingNextFrom(clubId, (await searchParams).next);
  const context = await requireClubMember(clubId);
  if (!context.team) notFound();
  const [staff, idea, stored] = await Promise.all([
    loadStaff(context),
    loadPlayingIdea(context.supabase, context.team.id),
    loadStoredProfile(context.supabase, context.team.id),
  ]);
  const suggestion = buildProfile(idea.answers);
  // Head coach and sporting director (TJ 2026-12-27), as in Inställningar › Bedömning.
  const canEdit = await canEditAssessment(context);
  // "Spara och fortsätt" follows only the role's own parts; a part filled in as a stand-in only closes.
  const steps = flowSteps(ownParts(staff.acting), Boolean(onboardingNext));

  return (
    <>
      <div>
        <FlowBack clubId={clubId} onboardingNext={onboardingNext} />
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold">{t("idea.profile.title", "Kravprofil per position")}</h1>
          <InfoTip label={t("common.aboutPage", "Om sidan")}>
            {t(
              "idea.profile.intro",
              "Byggd från identiteten: rollerna på planen och hur ni spelar. Bara egenskaper markerade Viktigt eller Bra bedöms på positionen, så en mittback får inga frågor om dribbling. Ändra fritt.",
            )}
          </InfoTip>
        </div>
      </div>
      <FlowTrail clubId={clubId} steps={steps} current="kravprofil" onboardingNext={onboardingNext} />
      <ProfileEditor
        clubId={clubId}
        stored={stored}
        suggestion={suggestion.profile}
        reasons={suggestion.reasons}
        canEdit={canEdit}
        steps={steps}
        onboardingNext={onboardingNext}
      />
    </>
  );
}
