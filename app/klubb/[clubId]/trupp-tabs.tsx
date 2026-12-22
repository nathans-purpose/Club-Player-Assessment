import { Suspense } from "react";
import { t } from "@/lib/i18n";
import { SectionTabs } from "./section-tabs";

/** Trupp's pages: Lagbild first (the pitch, the team and the data), assessing players, and ages and contracts. */
export function TruppTabs() {
  return (
    // Reads the URL, so it streams in after the static shell.
    <Suspense fallback={null}>
      <SectionTabs
        section=""
        label={t("nav.menu.squad", "Trupp")}
        tabs={[
          { path: "oversikt", label: t("squad.tab.picture", "Lagbild") },
          { path: "spelare", label: t("squad.tab.assess", "Bedöm spelare") },
          { path: "alder", label: t("squad.tab.details", "Ålder och kontrakt") },
        ]}
      />
    </Suspense>
  );
}
