import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { loadSquad, requireStaffTab } from "@/lib/staff-tabs/data";
import { loadPlan } from "@/lib/training-plan/data";
import { shortName } from "@/lib/training-plan/teams";
import { Presenter } from "./presenter";

export const metadata: Metadata = { title: `Passet på planen – ${APP_NAME}` };

export default function PresentPage({
  params,
  searchParams,
}: PageProps<"/klubb/[clubId]/fys/plan/[planId]/visa">) {
  return (
    <Suspense
      fallback={
        <p className="loading-note text-muted">
          {t("common.loading", "Laddar …")}
        </p>
      }
    >
      <Present params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Present({
  params,
  searchParams,
}: Pick<
  PageProps<"/klubb/[clubId]/fys/plan/[planId]/visa">,
  "params" | "searchParams"
>) {
  const { clubId, planId } = await params;
  const { del } = await searchParams;
  const context = await requireStaffTab(clubId);
  if (!context) notFound();
  const plan = await loadPlan(context.supabase, context.team.id, planId);
  if (!plan) notFound();
  const squad = await loadSquad(context.supabase, context.team.id, null);
  const names = Object.fromEntries(
    squad.map((p) => [p.id, shortName(p.fullName)]),
  );
  const start = typeof del === "string" ? Number(del) - 1 || 0 : 0;
  return (
    <Presenter
      plan={plan}
      start={start}
      names={names}
      backHref={`/klubb/${clubId}/fys/plan?pass=${plan.id}`}
    />
  );
}
