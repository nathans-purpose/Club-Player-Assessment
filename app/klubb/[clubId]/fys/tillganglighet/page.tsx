import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { InfoTip } from "@/components/info-tip";
import { APP_NAME } from "@/lib/config";
import { t, te } from "@/lib/i18n";
import {
  loadAbsences,
  loadAvailability,
  loadExpectedBack,
  loadHealthRecords,
  loadSquad,
  requireStaffTab,
} from "@/lib/staff-tabs/data";
import { AVAILABILITY_LABELS } from "@/lib/staff-tabs/fitness";
import { AbsencePanel } from "./absence-panel";
import { type AvailabilityRow } from "./availability-list";
import { AvailabilityWorkspace } from "./availability-workspace";
import { todayIso } from "./dates";
import { MedicalDesk } from "./medical-desk";
import { keepPage } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Tillgänglighet – ${APP_NAME}` };

export default function AvailabilityPage({
  params,
}: PageProps<"/klubb/[clubId]/fys/tillganglighet">) {
  return (
    <Suspense
      fallback={
        <p className="loading-note text-muted">
          {t("common.loading", "Laddar …")}
        </p>
      }
    >
      <AvailabilityParams params={params} />
    </Suspense>
  );
}

async function AvailabilityParams({
  params,
}: Pick<PageProps<"/klubb/[clubId]/fys/tillganglighet">, "params">) {
  const { clubId } = await params;
  return <AvailabilityContent clubId={clubId} />;
}

/**
 * Tillgänglighet, the one page for it (TJ, 2026-12-27): opened from Träning
 * (Fys › Tillgänglighet) and from Trupp (Trupp › Tillgänglighet), the same
 * page and the same saved statuses and absences either way.
 */
// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
export async function AvailabilityContent({ clubId }: { clubId: string }) {
  "use cache: private";
  keepPage();
  const context = await requireStaffTab(clubId);
  if (!context) notFound();
  const squad = await loadSquad(context.supabase, context.team.id, null);
  const ids = squad.map((p) => p.id);
  if (context.access.writeAbsence)
    await context.supabase.rpc("purge_old_absences", {
      p_team_id: context.team.id,
    });
  const [availability, expectedBack, absences, health] = await Promise.all([
    loadAvailability(context.supabase, ids),
    loadExpectedBack(context.supabase, ids),
    loadAbsences(context.supabase, ids, todayIso()),
    context.access.health
      ? loadHealthRecords(context.supabase, context.team.id, ids)
      : null,
  ]);
  const rows: AvailabilityRow[] = squad.map((p) => ({
    id: p.id,
    name: p.fullName,
    status: availability.get(p.id) ?? "available",
    expectedBack: expectedBack.get(p.id) ?? null,
  }));
  if (health) {
    return (
      <>
        <div>
          <div className="flex items-center gap-2">
            <EditableText
              as="h1"
              className="text-2xl font-semibold"
              {...te("fitness.availability.title", "Tillgänglighet")}
            />
            <InfoTip label={t("common.aboutPage", "Om sidan")}>
              <EditableText
                as="p"
                {...te(
                  "fitness.availability.medicalIntro",
                  "Välj en spelare för att fylla i skada eller sjukdom. Tränarna ser bara statusen och ungefär när spelaren är tillbaka, aldrig orsaken.",
                )}
              />
            </InfoTip>
          </div>
        </div>
        <MedicalDesk
          clubId={clubId}
          rows={rows}
          absences={absences}
          canEditAbsence={context.access.writeAbsence}
          health={squad.map((p) => ({
            id: p.id,
            name: p.fullName,
            birthYear: p.birthYear,
            injuries: health.injuries.filter((i) => i.playerId === p.id),
          }))}
        />
      </>
    );
  }

  return (
    <>
      <div>
        <div className="flex items-center gap-2">
          <EditableText
            as="h1"
            className="text-2xl font-semibold"
            {...te("fitness.availability.title", "Tillgänglighet")}
          />
          <InfoTip label={t("common.aboutPage", "Om sidan")}>
            <EditableText
              as="p"
              {...te(
                "fitness.availability.intro",
                "Ett tryck per spelare. Statusen och ungefär när spelaren är tillbaka syns för tränarna i Fys och i matchutvärderingen, men utan orsak.",
              )}
            />
          </InfoTip>
        </div>
      </div>
      <AvailabilityWorkspace
        clubId={clubId}
        readOnly={!context.access.writeAvailability}
        canEditAbsence={context.access.writeAbsence}
        rows={rows}
        absences={absences}
        info={
          <>
            <p>
              <b>{AVAILABILITY_LABELS.available}</b>:{" "}
              {t(
                "fitness.availability.available",
                "kan träna och spela fullt.",
              )}{" "}
              <b>{AVAILABILITY_LABELS.limited}</b>:{" "}
              {t(
                "fitness.availability.limited",
                "kan träna eller spela, men inte fullt. Tränaren pratar med medicinskt ansvarig om hur mycket.",
              )}{" "}
              <b>{AVAILABILITY_LABELS.unavailable}</b>:{" "}
              {t("fitness.availability.unavailable", "kan inte spela just nu.")}
            </p>
            <p>
              {t(
                "fitness.availability.reason",
                "Medicinskt ansvarig och admins sätter statusen vid skada eller sjukdom. Orsaken ser bara medicinskt ansvariga, inte tränare eller admins. Hälsouppgifter har ett starkare skydd i dataskyddslagen (GDPR), och många spelare är under 18.",
              )}
            </p>
          </>
        }
      />
    </>
  );
}
