import { Suspense } from "react";
import { t } from "@/lib/i18n";
import { SectionTabs } from "../section-tabs";

export default function FitnessLayout({ children }: LayoutProps<"/klubb/[clubId]/fys">) {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6">
      {/* Reads the URL, so it streams in after the static shell. */}
      <Suspense fallback={null}>
        <SectionTabs
          section="fys"
          label={t("fitness.tabs", "Fys")}
          tabs={[
            { path: "", label: t("fitness.tab.overview", "Översikt") },
            { path: "narvaro", label: t("fitness.tab.attendance", "Närvaro") },
            { path: "fystest", label: t("fitness.tab.tests", "Fystest") },
            { path: "tillganglighet", label: t("fitness.tab.availability", "Tillgänglighet") },
            { path: "alder", label: t("fitness.tab.details", "Ålder och kontrakt") },
          ]}
        />
      </Suspense>
      {children}
    </main>
  );
}
