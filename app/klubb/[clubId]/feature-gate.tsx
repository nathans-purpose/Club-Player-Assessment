import Link from "next/link";
import type { ReactNode } from "react";
import { loadClubContext } from "@/lib/assessment/data";
import { keepPage } from "@/lib/navigation/keep-page";
import { t } from "@/lib/i18n";
import { FEATURE_COPY, type ClubFeature } from "@/lib/settings/features";

/**
 * Shows a part of the app only when the club uses it. A part that is off is
 * hidden from the menu and Hem; someone who follows an old link lands here
 * instead. The data is kept, so turning the part on again brings it all back.
 */
export async function FeatureGate({
  params,
  feature,
  children,
}: {
  params: Promise<{ clubId: string }>;
  feature: ClubFeature;
  children: ReactNode;
}) {
  const { clubId } = await params;
  return (
    <FeatureGateKept clubId={clubId} feature={feature}>
      {children}
    </FeatureGateKept>
  );
}

// Kept in the browser like the pages inside it, so they can be loaded ahead of the click (lib/navigation/keep-page.ts).
async function FeatureGateKept({ clubId, feature, children }: { clubId: string; feature: ClubFeature; children: ReactNode }) {
  "use cache: private";
  keepPage();
  const context = await loadClubContext(clubId);
  // Not a member: the page itself sends the visitor away (login or 404).
  if (!context || context.club.features.includes(feature)) return children;
  const name = t(`features.${feature}.title`, FEATURE_COPY[feature].title);
  return (
    <section className="flex max-w-prose flex-col gap-3 card p-5">
      <h1 className="text-xl font-bold">{t("features.off.title", "{name} är avstängt").replace("{name}", name)}</h1>
      <p className="text-muted">
        {t(
          "features.off.body",
          "Klubben använder inte den här delen just nu. Det som redan är sparat finns kvar och kommer tillbaka om delen slås på igen.",
        )}
      </p>
      {context.role === "admin" ? (
        <Link
          href={`/klubb/${clubId}/installningar/funktioner`}
          className="inline-flex min-h-11 items-center self-start rounded-lg bg-primary px-4 font-semibold text-on-primary hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
        >
          {t("features.off.turnOn", "Välj funktioner")}
        </Link>
      ) : (
        <p className="text-sm text-muted">{t("features.off.askAdmin", "Klubbens admin kan slå på den under Inställningar.")}</p>
      )}
    </section>
  );
}
