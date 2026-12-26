import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { APP_NAME } from "@/lib/config";
import { t, te } from "@/lib/i18n";
import { loadAbsences, loadSquad, requireStaffTab } from "@/lib/staff-tabs/data";
import { AbsencePanel } from "../../fys/tillganglighet/absence-panel";
import { todayIso } from "../../fys/tillganglighet/dates";
import { TruppTabs } from "../../trupp-tabs";

export const metadata: Metadata = { title: `Frånvaro – ${APP_NAME}` };

// Trupp › Frånvaro (TJ, 2026-12-26): coaches, the sporting director and
// admins add a player's holiday, studies, work or other absence here. Every
// leader sees it on Hem's Tillgänglighet. The same card sits under
// Fys › Tillgänglighet for those who work there.
export default function AbsencePage({ params }: PageProps<"/klubb/[clubId]/trupp/franvaro">) {
  return (
    <main className="mx-auto flex w-full flex-col gap-3 px-4 py-3">
      <TruppTabs />
      <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
        <Absence params={params} />
      </Suspense>
    </main>
  );
}

async function Absence({ params }: Pick<PageProps<"/klubb/[clubId]/trupp/franvaro">, "params">) {
  const { clubId } = await params;
  const context = await requireStaffTab(clubId);
  if (!context) notFound();
  if (context.access.writeAbsence) await context.supabase.rpc("purge_old_absences", { p_team_id: context.team.id });
  const squad = await loadSquad(context.supabase, context.team.id, null);
  const absences = await loadAbsences(
    context.supabase,
    squad.map((p) => p.id),
    todayIso(),
  );
  return (
    <div className="flex w-full max-w-3xl flex-col gap-4">
      <EditableText as="h1" className="text-xl font-bold" {...te("squad.absence.title", "Frånvaro")} />
      <AbsencePanel
        clubId={clubId}
        canEdit={context.access.writeAbsence}
        players={squad.map((p) => ({ id: p.id, name: p.fullName }))}
        absences={absences}
      />
    </div>
  );
}
