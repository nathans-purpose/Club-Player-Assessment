import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { APP_NAME } from "@/lib/config";
import { t, te } from "@/lib/i18n";
import { loadSquad, requireStaffTab } from "@/lib/staff-tabs/data";
import { DetailsEditor } from "./details-editor";

export const metadata: Metadata = { title: `Ålder och kontrakt – ${APP_NAME}` };

export default function DetailsPage({ params }: PageProps<"/klubb/[clubId]/fys/alder">) {
  return (
    <Suspense fallback={<p className="text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Details params={params} />
    </Suspense>
  );
}

async function Details({ params }: Pick<PageProps<"/klubb/[clubId]/fys/alder">, "params">) {
  const { clubId } = await params;
  const context = await requireStaffTab(clubId);
  if (!context) notFound();
  const squad = await loadSquad(context.supabase, context.team.id, null);

  return (
    <>
      <div>
        <EditableText as="h1" className="text-2xl font-semibold" {...te("fitness.details.title", "Ålder och kontrakt")} />
        <EditableText
          as="p"
          className="mt-1 max-w-prose text-muted"
          {...te(
            "fitness.details.intro",
            "Bara födelseåret sparas, inte hela datumet. Det räcker för åldern i Fys och för planeringen av kommande säsonger. Kontrakt används bara om klubben slår på det.",
          )}
        />
      </div>
      <DetailsEditor
        clubId={clubId}
        isAdmin={context.role === "admin"}
        readOnly={!context.access.writeDetails}
        trackContracts={context.trackContracts}
        players={squad.map((p) => ({ id: p.id, name: p.fullName, birthYear: p.birthYear, contractUntil: p.contractUntil }))}
      />
    </>
  );
}
