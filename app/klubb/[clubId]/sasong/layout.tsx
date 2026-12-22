import { Suspense } from "react";
import { FeatureGate } from "../feature-gate";

export default function SeasonLayout({ children, params }: LayoutProps<"/klubb/[clubId]/sasong">) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6">
      <Suspense fallback={null}>
        <FeatureGate params={params} feature="season">
          {children}
        </FeatureGate>
      </Suspense>
    </main>
  );
}
