import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { APP_NAME } from "@/lib/config";
import { t, te } from "@/lib/i18n";
import { loadAvailability, loadSquad, requireStaffTab } from "@/lib/staff-tabs/data";
import { AVAILABILITY_LABELS } from "@/lib/staff-tabs/fitness";
import { card } from "../../spelide/ui";
import { AvailabilityList } from "./availability-list";

export const metadata: Metadata = { title: `Tillgänglighet – ${APP_NAME}` };

export default function AvailabilityPage({ params }: PageProps<"/klubb/[clubId]/fys/tillganglighet">) {
  return (
    <Suspense fallback={<p className="text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Availability params={params} />
    </Suspense>
  );
}

async function Availability({ params }: Pick<PageProps<"/klubb/[clubId]/fys/tillganglighet">, "params">) {
  const { clubId } = await params;
  const context = await requireStaffTab(clubId);
  if (!context) notFound();
  const squad = await loadSquad(context.supabase, context.team.id, null);
  const availability = await loadAvailability(context.supabase, squad.map((p) => p.id));

  return (
    <>
      <div>
        <EditableText as="h1" className="text-2xl font-semibold" {...te("fitness.availability.title", "Tillgänglighet")} />
        <EditableText
          as="p"
          className="mt-1 max-w-prose text-muted"
          {...te(
            "fitness.availability.intro",
            "Ett tryck per spelare. Statusen syns för tränarna i Fys och i matchutvärderingen, men utan orsak.",
          )}
        />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,28rem)_1fr]">
        <AvailabilityList
          clubId={clubId}
          readOnly={!context.access.writeAvailability}
          players={squad.map((p) => ({ id: p.id, name: p.fullName, status: availability.get(p.id) ?? "available" }))}
        />
        <div className="flex flex-col gap-4">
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
              {t("fitness.availability.notStoredTitle", "Det här sparas inte")}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {t(
                "fitness.availability.notStored",
                "Skada, diagnos, behandling och återkomstdatum. Hälsouppgifter har ett starkare skydd i dataskyddslagen (GDPR), och många spelare är under 18. Tre lägen räcker för att planera laget. Det medicinska hör hemma i er egen journal.",
              )}
            </p>
          </section>
        </div>
      </div>
    </>
  );
}
