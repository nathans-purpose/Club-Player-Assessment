import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireClubMember } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { InfoTip } from "@/components/info-tip";
import { t } from "@/lib/i18n";
import { loadPlayingIdea, loadStaff, myWritableParts } from "@/lib/playing-idea/data";
import { canReadPart, ownParts, PART_OWNERS } from "@/lib/playing-idea/staff";
import { FlowBack, FlowTrail, flowSteps, onboardingNextFrom } from "../flow";
import { FlowFooter } from "../flow-footer";
import { RoleBanner } from "../role-banner";
import { PitchEditor } from "./pitch-editor";

export const metadata: Metadata = { title: `Formation och roller – ${APP_NAME}` };

export default function PitchPage({ params, searchParams }: PageProps<"/klubb/[clubId]/spelide/planen">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <PitchRoles params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function PitchRoles({ params, searchParams }: PageProps<"/klubb/[clubId]/spelide/planen">) {
  const { clubId } = await params;
  const onboardingNext = onboardingNextFrom(clubId, (await searchParams).next);
  const context = await requireClubMember(clubId);
  if (!context.team) notFound();
  const [staff, idea] = await Promise.all([loadStaff(context), loadPlayingIdea(context.supabase, context.team.id)]);
  const writable = myWritableParts(context, staff);
  const canWrite = writable.includes("game");
  if (!canWrite && !canReadPart(staff.mine, "game", staff.rules)) notFound();
  // "Spara och fortsätt" follows only the role's own parts; a part filled in as a stand-in only closes.
  const steps = flowSteps(ownParts(staff.acting), Boolean(onboardingNext));

  return (
    <>
      <div>
        <FlowBack clubId={clubId} onboardingNext={onboardingNext} />
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold">{t("idea.pitch.title", "Formation och roller")}</h1>
          <InfoTip label={t("common.aboutPage", "Om sidan")}>
            {t(
              "idea.pitch.intro",
              "Välj formation med och utan boll, och vilken roll varje position har. Rollen avgör vilka egenskaper som är viktigast när spelarna på positionen bedöms.",
            )}
          </InfoTip>
        </div>
      </div>
      <FlowTrail clubId={clubId} steps={steps} current="planen" onboardingNext={onboardingNext} />
      <RoleBanner staff={staff} clubId={clubId} isAdmin={context.role === "admin"} part="game" canWrite={canWrite} owner={PART_OWNERS.game} />
      <PitchEditor clubId={clubId} answers={idea.answers} canWrite={canWrite} />
      <FlowFooter clubId={clubId} steps={steps} current={canWrite ? "planen" : ""} onboardingNext={onboardingNext} />
    </>
  );
}
