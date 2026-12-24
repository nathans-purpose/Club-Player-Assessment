import { Suspense } from "react";
import { FeatureGate } from "../feature-gate";

export default function TableLayout({ children, params }: LayoutProps<"/klubb/[clubId]/tabell">) {
  return (
    <main className="table-page mx-auto flex w-full flex-col gap-3 px-4 py-4">
      <Suspense fallback={null}>
        <FeatureGate params={params} feature="table">
          {children}
        </FeatureGate>
      </Suspense>
    </main>
  );
}
