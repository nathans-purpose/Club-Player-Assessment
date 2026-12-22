import { Suspense } from "react";
import { t } from "@/lib/i18n";
import { SectionTabs } from "./section-tabs";

/** Trupp's pages: assessing players, and Lagbild (the pitch, the team and the data). */
export function TruppTabs() {
  return (
    // Reads the URL, so it streams in after the static shell.
    <Suspense fallback={null}>
      <SectionTabs
        section=""
        label={t("nav.menu.squad", "Trupp")}
        tabs={[
          { path: "spelare", label: t("squad.tab.assess", "Bedöm spelare") },
          { path: "oversikt", label: t("squad.tab.picture", "Lagbild") },
        ]}
      />
    </Suspense>
  );
}
