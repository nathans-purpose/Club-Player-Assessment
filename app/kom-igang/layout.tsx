import Link from "next/link";
import { Suspense } from "react";
import { ErrorReport } from "@/components/error-report/error-report";
import { AmbientBackground } from "@/components/ambient-background";
import { MetalSymbol } from "@/components/metal-logo";
import { APP_NAME } from "@/lib/config";

// Kom igång has the same top as the rest of Regia: the logo (not the name in
// text) on the page's own background, which moves behind the glass cards.
export default function OnboardingLayout({ children }: LayoutProps<"/kom-igang">) {
  return (
    <div className="relative flex flex-1 flex-col">
      <AmbientBackground />
      <header>
        <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-3">
          <Link href="/" aria-label={APP_NAME} className="inline-flex min-h-11 items-center">
            <MetalSymbol className="h-8 w-[2.1rem]" scale={1} speed={0.5} intro={false} />
          </Link>
          <Suspense fallback={null}>
            <ErrorReport />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8">{children}</main>
    </div>
  );
}
