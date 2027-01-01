import type { Metadata } from "next";
import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { AbsenceHistoryOverview } from "../../trupp/franvarohistorik/content";

export const metadata: Metadata = { title: `Frånvarohistorik – ${APP_NAME}` };

// Träning › Frånvarohistorik: the same page as under Trupp, for the medical
// staff and the fitness coach, who have no Trupp menu.
export default function FitnessAbsenceHistoryPage({ params }: PageProps<"/klubb/[clubId]/fys/franvarohistorik">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: Pick<PageProps<"/klubb/[clubId]/fys/franvarohistorik">, "params">) {
  const { clubId } = await params;
  return <AbsenceHistoryOverview clubId={clubId} base="fys/franvarohistorik" />;
}
