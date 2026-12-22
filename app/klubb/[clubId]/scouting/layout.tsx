import { Suspense } from "react";
import { t } from "@/lib/i18n";
import { SectionTabs } from "../section-tabs";

export default function ScoutingLayout({ children }: LayoutProps<"/klubb/[clubId]/scouting">) {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6">
      {/* Reads the URL, so it streams in after the static shell. */}
      <Suspense fallback={null}>
        <SectionTabs
          section="scouting"
          label={t("scouting.tabs", "Scouting")}
          tabs={[
            { path: "", label: t("scouting.tab.board", "Spelare") },
            { path: "planering", label: t("scouting.tab.plan", "Kommande säsonger") },
          ]}
        />
      </Suspense>
      {children}
    </main>
  );
}
