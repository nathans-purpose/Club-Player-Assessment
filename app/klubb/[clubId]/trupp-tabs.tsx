import { Suspense } from "react";
import { t } from "@/lib/i18n";
import { SectionTabs } from "./section-tabs";

/** Trupp's pages as compact icon tabs: the squad list first, assessing players, confirming the squad before the league starts, availability (the same page as under Träning) and ages and contracts. */
export function TruppTabs() {
  return (
    // Reads the URL, so it streams in after the static shell.
    <Suspense fallback={null}>
      <SectionTabs
        section=""
        label={t("nav.menu.squad", "Trupp")}
        tabs={[
          {
            path: "trupp",
            label: t("squad.tab.list", "Truppen"),
            // A list.
            icon: (
              <>
                <path d="M9 6h11M9 12h11M9 18h11" />
                <circle cx="4.5" cy="6" r="1" />
                <circle cx="4.5" cy="12" r="1" />
                <circle cx="4.5" cy="18" r="1" />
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
            path: "trupp/tillganglighet",
            label: t("squad.tab.availability", "Tillgänglighet"),
            // A heart rate line.
            icon: (
              <>
                <path d="M3 12h4l2-5 4 10 2-5h6" />
              </>
            ),
          },
          {
            path: "trupp/franvarohistorik",
            label: t("squad.tab.absenceHistory", "Frånvarohistorik"),
            // A calendar with a cross on one day.
            icon: (
              <>
                <rect x="3.5" y="5" width="17" height="15" rx="2" />
                <path d="M3.5 10h17M8 3v4M16 3v4M13 13.5l4 4M17 13.5l-4 4" />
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
