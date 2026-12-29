import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { loadPlayingIdea } from "@/lib/playing-idea/data";
import {
  loadPlayerAvailability,
  loadSquad,
  requireStaffTab,
} from "@/lib/staff-tabs/data";
import { loadPlans } from "@/lib/training-plan/data";
import { todayIso } from "@/lib/training-plan/model";
import { lineOfGroup, shortName } from "@/lib/training-plan/teams";
import { PlanEditor, type EditorPlayer } from "./plan-editor";
import { PlanOverview } from "./plan-overview";
import { keepPage, type SearchQuery } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Träningsplan – ${APP_NAME}` };

// Träningsplan (TJ, 2026-12-26): the coach plans a session on the pitch:
// parts in order with their minutes, an area per exercise, suggestions from
// what is trained and the club's identity, the players who came placed on
// the dots, then shown on the phone at the pitch or printed as a PDF.
export default function TrainingPlanPage({
  params,
  searchParams,
}: PageProps<"/klubb/[clubId]/fys/plan">) {
  return (
    <Suspense
      fallback={
        <p className="loading-note text-muted">
          {t("common.loading", "Laddar …")}
        </p>
      }
    >
      <TrainingPlan params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function TrainingPlan({ params, searchParams }: Pick<PageProps<"/klubb/[clubId]/fys/plan">, "params" | "searchParams">) {
  const { clubId } = await params;
  return <TrainingPlanKept clubId={clubId} query={{ ...(await searchParams) }} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function TrainingPlanKept({ clubId, query }: { clubId: string; query: SearchQuery }) {
  "use cache: private";
  keepPage();
  const { pass } = query;
  const context = await requireStaffTab(clubId);
  if (!context) notFound();
  const today = todayIso();
  const [plans, squad, idea] = await Promise.all([
    loadPlans(context.supabase, context.team.id),
    loadSquad(context.supabase, context.team.id, context.season?.id ?? null),
    loadPlayingIdea(context.supabase, context.team.id),
  ]);
  const plan =
    typeof pass === "string" ? plans.find((p) => p.id === pass) : undefined;
  // The tab opens on the plans made; a plan opens from there (TJ, 2026-12-26).
  if (!plan)
    return (
      <>
        <h1 className="sr-only">Träningsplan</h1>
        <PlanOverview
          clubId={clubId}
          plans={plans}
          today={today}
          canWrite={context.access.writeFitness}
        />
      </>
    );
  // Availability on the session's day: injuries plus holiday, studies etc.
  const availability = new Map(
    (
      await loadPlayerAvailability(
        context.supabase,
        squad.map((p) => ({ id: p.id, name: p.fullName })),
        plan.heldOn,
      )
    ).map((a) => [a.id, a.status]),
  );
  const players: EditorPlayer[] = squad.map((p) => ({
    id: p.id,
    name: p.fullName,
    short: shortName(p.fullName),
    shirtNumber: p.shirtNumber,
    line: lineOfGroup(p.group),
    // Not Spelbar: Begränsad or Ej spelbar (TJ, 2026-12-28).
    unavailable: (availability.get(p.id) ?? "available") !== "available",
  }));

  return (
    <>
      <h1 className="sr-only">Träningsplan</h1>
      <PlanEditor
        key={plan.id}
        clubId={clubId}
        plans={plans.map((p) => ({
          id: p.id,
          heldOn: p.heldOn,
          startsAt: p.startsAt,
          title: p.title,
        }))}
        initial={plan}
        players={players}
        answers={idea.answers}
        canWrite={context.access.writeFitness}
        today={today}
      />
    </>
  );
}
