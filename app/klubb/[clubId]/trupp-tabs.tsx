import { Suspense } from "react";
import { t } from "@/lib/i18n";
import { SectionTabs } from "./section-tabs";

/** Trupp's pages as compact icon tabs: Lagbild first, assessing players, confirming the squad before the league starts, and ages and contracts. */
export function TruppTabs() {
  return (
    // Reads the URL, so it streams in after the static shell.
    <Suspense fallback={null}>
      <SectionTabs
        section=""
        label={t("nav.menu.squad", "Trupp")}
        tabs={[
          {
            path: "oversikt",
            label: t("squad.tab.picture", "Lagbild"),
            // A pitch seen from above.
            icon: (
              <>
                <rect x="3" y="5" width="18" height="14" rx="1.5" />
                <path d="M12 5v14M3 9.5h2.5v5H3M21 9.5h-2.5v5H21" />
                <circle cx="12" cy="12" r="2" />
              </>
            ),
          },
          {
            path: "spelare",
            label: t("squad.tab.assess", "Bedöm spelare"),
            // A clipboard with a tick.
            icon: (
              <>
                <rect x="5" y="4" width="14" height="17" rx="2" />
                <path d="M9 4h6v3H9zM9 13l2 2 4-4" />
              </>
            ),
          },
          {
            path: "faststall",
            label: t("squad.tab.confirm", "Fastställ truppen"),
            // A list with ticks and a cross.
            icon: (
              <>
                <path d="M4 6.5l1.5 1.5L8 5.5M4 12.5l1.5 1.5L8 11.5M4.5 17.5l3 3M7.5 17.5l-3 3M11 7h9M11 13h9M11 19h9" />
              </>
            ),
          },
          {
            path: "alder",
            label: t("squad.tab.details", "Ålder och kontrakt"),
            // An ID card.
            icon: (
              <>
                <rect x="3" y="5" width="18" height="14" rx="2" />
                <circle cx="8.5" cy="11" r="2" />
                <path d="M5.5 16c.5-1.5 1.7-2.3 3-2.3s2.5.8 3 2.3M14 10h4M14 13.5h4" />
              </>
            ),
          },
        ]}
      />
    </Suspense>
  );
}
