import { Suspense } from "react";
import { t } from "@/lib/i18n";
import { FeatureGate } from "../feature-gate";
import { SectionTabs } from "../section-tabs";

export default function ScoutingLayout({ children, params }: LayoutProps<"/klubb/[clubId]/scouting">) {
  return (
    <main className="mx-auto flex w-full flex-col gap-6 px-4 py-6">
      <Suspense fallback={null}>
        <FeatureGate params={params} feature="scouting">
          {/* Reads the URL, so it streams in after the static shell. */}
          <Suspense fallback={null}>
            <SectionTabs
              section="scouting"
              label={t("scouting.tabs", "Scouting")}
              tabs={[
                { path: "", label: t("scouting.tab.board", "Spelare") },
                { path: "uppdrag", label: t("scouting.tab.assignments", "Uppdrag") },
                { path: "rapporter", label: t("scouting.tab.reports", "Rapporter") },
                { path: "onskelista", label: t("scouting.tab.wishlist", "Önskelista") },
                { path: "planering", label: t("scouting.tab.plan", "Kommande säsonger") },
              ]}
            />
          </Suspense>
          {children}
        </FeatureGate>
      </Suspense>
    </main>
  );
}
