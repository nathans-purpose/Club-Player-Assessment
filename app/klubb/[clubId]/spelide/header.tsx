import { InfoTip } from "@/components/info-tip";
import { t } from "@/lib/i18n";
import { SectionTabs } from "../section-tabs";

/**
 * Identitet's heading with its two tabs: Översikt, what has been chosen in
 * every part the member may see, and Din del, only the parts their role fills
 * in. A member who fills in nothing gets the overview alone.
 */
export function IdentityHeader({ kicker, showMine }: { kicker: string; showMine: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      <div className="flex items-center gap-1.5">
        <h1 className="text-xl font-semibold">{t("idea.title", "Identitet")}</h1>
        <InfoTip label={t("idea.about", "Om identiteten")}>
          {t(
            "idea.intro",
            "Vilket lag klubben vill ha. Styrelsen, sportchefen och tränarna fyller i var sin del, och appen visar vad som är viktigt på varje position när spelarna bedöms.",
          )}
        </InfoTip>
      </div>
      {showMine && (
        <SectionTabs
          section="spelide"
          label={t("idea.tabs", "Identitetens vyer")}
          tabs={[
            { path: "", label: t("idea.tab.overview", "Översikt") },
            { path: "din-del", label: t("idea.tab.mine", "Din del") },
          ]}
        />
      )}
      <p className="text-sm text-muted sm:ml-auto">{kicker}</p>
    </div>
  );
}
