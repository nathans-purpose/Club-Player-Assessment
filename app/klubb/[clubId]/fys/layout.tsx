import { Suspense } from "react";
import { t } from "@/lib/i18n";
import { FeatureGate } from "../feature-gate";
import { SectionTabs } from "../section-tabs";

export default function FitnessLayout({
  children,
  params,
}: LayoutProps<"/klubb/[clubId]/fys">) {
  return (
    <main className="mx-auto flex w-full flex-col gap-6 px-4 py-6">
      <Suspense fallback={null}>
        <FeatureGate params={params} feature="training">
          {/* Reads the URL, so it streams in after the static shell. */}
          <Suspense fallback={null}>
            <SectionTabs
              section="fys"
              label={t("fitness.tabs", "Fys")}
              tabs={[
                { path: "", label: t("fitness.tab.overview", "Översikt") },
                { path: "plan", label: t("fitness.tab.plan", "Träningsplan") },
                {
                  path: "narvaro",
                  label: t("fitness.tab.attendance", "Närvaro"),
                },
                { path: "fystest", label: t("fitness.tab.tests", "Fystest") },
                {
                  path: "tillganglighet",
                  label: t("fitness.tab.availability", "Tillgänglighet"),
                },
                {
                  path: "franvarohistorik",
                  label: t("fitness.tab.absenceHistory", "Frånvarohistorik"),
                },
              ]}
            />
          </Suspense>
          {children}
        </FeatureGate>
      </Suspense>
    </main>
  );
}
