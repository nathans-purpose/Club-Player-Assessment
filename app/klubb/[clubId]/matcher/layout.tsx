import { Suspense } from "react";
import { t } from "@/lib/i18n";
import { FeatureGate } from "../feature-gate";
import { SectionTabs } from "../section-tabs";

export default function MatchesLayout({ children, params }: LayoutProps<"/klubb/[clubId]/matcher">) {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6">
      <Suspense fallback={null}>
        <FeatureGate params={params} feature="match">
          {/* Reads the URL, so it streams in after the static shell. */}
          <Suspense fallback={null}>
            <SectionTabs
              section="matcher"
              label={t("matches.tabs", "Matcher")}
              tabs={[
                { path: "", label: t("matches.tab.list", "Matcher") },
                { path: "monster", label: t("matches.tab.patterns", "Mönster över säsongen") },
                { path: "motstandare", label: t("matches.tab.opponents", "Motståndare") },
              ]}
            />
          </Suspense>
          {children}
        </FeatureGate>
      </Suspense>
    </main>
  );
}
