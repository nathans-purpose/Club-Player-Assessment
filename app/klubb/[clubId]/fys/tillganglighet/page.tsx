import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { InfoTip } from "@/components/info-tip";
import { APP_NAME } from "@/lib/config";
import { t, te } from "@/lib/i18n";
import { loadAbsences, loadAvailability, loadExpectedBack, loadHealthRecords, loadSquad, requireStaffTab } from "@/lib/staff-tabs/data";
import { AVAILABILITY_LABELS } from "@/lib/staff-tabs/fitness";
import { card } from "../../spelide/ui";
import { AbsencePanel } from "./absence-panel";
import { AvailabilityList, type AvailabilityRow } from "./availability-list";
import { todayIso } from "./dates";
import { MedicalDesk } from "./medical-desk";

export const metadata: Metadata = { title: `Tillgänglighet – ${APP_NAME}` };

export default function AvailabilityPage({ params }: PageProps<"/klubb/[clubId]/fys/tillganglighet">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Availability params={params} />
    </Suspense>
  );
}

async function Availability({ params }: Pick<PageProps<"/klubb/[clubId]/fys/tillganglighet">, "params">) {
  const { clubId } = await params;
  const context = await requireStaffTab(clubId);
  if (!context) notFound();
  const squad = await loadSquad(context.supabase, context.team.id, null);
  const ids = squad.map((p) => p.id);
  if (context.access.writeAbsence) await context.supabase.rpc("purge_old_absences", { p_team_id: context.team.id });
  const [availability, expectedBack, absences, health] = await Promise.all([
    loadAvailability(context.supabase, ids),
    loadExpectedBack(context.supabase, ids),
    loadAbsences(context.supabase, ids, todayIso()),
    context.access.health ? loadHealthRecords(context.supabase, context.team.id, ids) : null,
  ]);
  const rows: AvailabilityRow[] = squad.map((p) => ({
    id: p.id,
    name: p.fullName,
    status: availability.get(p.id) ?? "available",
    expectedBack: expectedBack.get(p.id) ?? null,
  }));
  const absencePanel = (
    <AbsencePanel
      clubId={clubId}
      canEdit={context.access.writeAbsence}
      players={squad.map((p) => ({ id: p.id, name: p.fullName }))}
      absences={absences}
    />
  );

  if (health) {
    return (
      <>
        <div>
          <div className="flex items-center gap-2">
            <EditableText as="h1" className="text-2xl font-semibold" {...te("fitness.availability.title", "Tillgänglighet")} />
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
          health={squad.map((p) => ({
            id: p.id,
            name: p.fullName,
            birthYear: p.birthYear,
            injuries: health.injuries.filter((i) => i.playerId === p.id),
          }))}
        />
        {absencePanel}
      </>
    );
  }

  return (
    <>
      <div>
        <div className="flex items-center gap-2">
          <EditableText as="h1" className="text-2xl font-semibold" {...te("fitness.availability.title", "Tillgänglighet")} />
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
      <div className="grid gap-6 lg:grid-cols-[minmax(0,28rem)_1fr]">
        <AvailabilityList
          clubId={clubId}
          readOnly={!context.access.writeAvailability}
          players={rows}
        />
        <div className="flex flex-col gap-4">
          {absencePanel}
          <section aria-labelledby="meaning" className={card}>
            <h2 id="meaning" className="text-lg font-semibold">
              {t("fitness.availability.meaning", "Vad betyder statusen?")}
            </h2>
            <ul className="mt-2 flex flex-col gap-2 text-sm">
              <li>
                <b>{AVAILABILITY_LABELS.available}</b>: {t("fitness.availability.available", "kan träna och spela fullt.")}
              </li>
              <li>
                <b>{AVAILABILITY_LABELS.limited}</b>:{" "}
                {t("fitness.availability.limited", "kan träna eller spela, men inte fullt. Tränaren pratar med medicinskt ansvarig om hur mycket.")}
              </li>
              <li>
                <b>{AVAILABILITY_LABELS.unavailable}</b>: {t("fitness.availability.unavailable", "kan inte spela just nu.")}
              </li>
            </ul>
          </section>
          <section aria-labelledby="not-stored" className={card}>
            <h2 id="not-stored" className="text-lg font-semibold">
              {t("fitness.availability.reasonTitle", "Varför en spelare är borta")}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {t(
                "fitness.availability.reason",
                "Medicinskt ansvarig kan fylla i skada eller sjukdom. Bara medicinskt ansvariga ser det, inte tränare eller admins. Hälsouppgifter har ett starkare skydd i dataskyddslagen (GDPR), och många spelare är under 18.",
              )}
            </p>
          </section>
        </div>
      </div>
    </>
  );
}
