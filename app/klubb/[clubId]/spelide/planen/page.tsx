import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireClubMember } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { loadPlayingIdea, loadStaff } from "@/lib/playing-idea/data";
import { canReadPart } from "@/lib/playing-idea/staff";
import { FlowBack, FlowTrail, onboardingNextFrom } from "../flow";
import { FlowFooter } from "../flow-footer";
import { RoleBanner } from "../role-banner";
import { PitchEditor } from "./pitch-editor";

export const metadata: Metadata = { title: `Formation och roller – ${APP_NAME}` };

export default function PitchPage({ params, searchParams }: PageProps<"/klubb/[clubId]/spelide/planen">) {
  return (
    <Suspense fallback={<p className="text-muted">{t("common.loading", "Laddar …")}</p>}>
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
  if (!canReadPart(staff.me, "game", staff.rules)) notFound();

  return (
    <>
      <div>
        <FlowBack clubId={clubId} onboardingNext={onboardingNext} />
        <h1 className="text-2xl font-bold">{t("idea.pitch.title", "Formation och roller")}</h1>
        <p className="mt-2 max-w-prose text-muted">
          {t(
            "idea.pitch.intro",
            "Välj formation med och utan boll, och vilken roll varje position har. Rollen avgör vilka egenskaper som är viktigast när spelarna på positionen bedöms.",
          )}
        </p>
      </div>
      <FlowTrail clubId={clubId} current="planen" onboardingNext={onboardingNext} />
      <RoleBanner staff={staff} clubId={clubId} isAdmin={context.role === "admin"} />
      <PitchEditor clubId={clubId} answers={idea.answers} area={staff.me?.area ?? null} />
      <FlowFooter clubId={clubId} current="planen" onboardingNext={onboardingNext} />
    </>
  );
}
