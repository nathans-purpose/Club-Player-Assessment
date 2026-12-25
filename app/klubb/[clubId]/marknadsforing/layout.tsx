import type { Metadata } from "next";
import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { loadAccount, publishDue, requireMarketing } from "@/lib/marketing/data";
import { FeatureGate } from "../feature-gate";
import { SectionTabs } from "../section-tabs";
import { AccountBar } from "./account-bar";

export const metadata: Metadata = { title: `Marknadsföring – ${APP_NAME}` };

// Marknadsföring (TJ, 2026-12-25): the club's Instagram from the computer.
// Nytt inlägg, Kommentarer and Planerat, with the club's account and, until
// the real link to Instagram is built, a clear note that it is a test.
export default function MarketingLayout({ children, params }: LayoutProps<"/klubb/[clubId]/marknadsforing">) {
  return (
    <main className="@container mx-auto flex w-full flex-1 flex-col gap-3 px-4 py-4">
      <h1 className="text-xl font-semibold">{t("nav.menu.marketing", "Marknadsföring")}</h1>
      <Suspense fallback={null}>
        <FeatureGate params={params} feature="marketing">
          <div className="flex flex-wrap items-center gap-2">
            <Suspense fallback={null}>
              <SectionTabs
                section="marknadsforing"
                label={t("marketing.tabs", "Marknadsföring")}
                tabs={[
                  { path: "", label: t("marketing.tab.new", "Nytt inlägg") },
                  { path: "kommentarer", label: t("marketing.tab.comments", "Kommentarer") },
                  { path: "planerat", label: t("marketing.tab.planned", "Planerat") },
                ]}
              />
            </Suspense>
            <ul aria-label={t("marketing.platforms", "Tjänster")} className="glass glass-tabs inline-flex gap-1 rounded-full p-1">
              <li className="inline-flex min-h-11 items-center rounded-full px-3 font-medium text-primary-ink">Instagram</li>
              {["TikTok", "X"].map((name) => (
                <li
                  key={name}
                  title={t("marketing.later", "Kommer senare")}
                  className="inline-flex min-h-11 items-center rounded-full px-3 font-medium text-muted opacity-50"
                >
                  {name}
                  <span className="sr-only"> ({t("marketing.later", "Kommer senare")})</span>
                </li>
              ))}
            </ul>
            <Suspense fallback={null}>
              <Account params={params} />
            </Suspense>
          </div>
          {children}
        </FeatureGate>
      </Suspense>
    </main>
  );
}

async function Account({ params }: { params: Promise<{ clubId: string }> }) {
  const { clubId } = await params;
  const { supabase } = await requireMarketing(clubId);
  // Planned posts whose time has come go out when someone opens Marknadsföring.
  await publishDue(supabase, clubId);
  const account = await loadAccount(supabase, clubId);
  return <AccountBar clubId={clubId} handle={account?.handle ?? null} test={account?.mode !== "live"} />;
}
