import type { Metadata } from "next";
import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { TruppTabs } from "../../trupp-tabs";
import { AbsenceHistoryOverview } from "./content";

export const metadata: Metadata = { title: `Frånvarohistorik – ${APP_NAME}` };

// Trupp › Frånvarohistorik (TJ, 2027-01-01); the pages are in content.tsx.
export default function AbsenceHistoryPage({ params }: PageProps<"/klubb/[clubId]/trupp/franvarohistorik">) {
  return (
    <main className="mx-auto flex w-full flex-col gap-4 px-4 py-6">
      <TruppTabs />
      <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
        <Content params={params} />
      </Suspense>
    </main>
  );
}

async function Content({ params }: Pick<PageProps<"/klubb/[clubId]/trupp/franvarohistorik">, "params">) {
  const { clubId } = await params;
  return <AbsenceHistoryOverview clubId={clubId} base="trupp/franvarohistorik" />;
}
