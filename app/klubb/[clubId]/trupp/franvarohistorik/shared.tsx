import { InfoTip } from "@/components/info-tip";
import { EditableText } from "@/components/text-edit";
import { t, te } from "@/lib/i18n";
import { formatShare, type HistoryViewer } from "@/lib/staff-tabs/absence-history";

/** What injuries and the medical staff's Ej spelbar are called for this viewer. */
export function healthLabel(viewer: HistoryViewer): string {
  return viewer === "member" ? "Ej spelbar" : "Skada eller sjukdom";
}

/** The page's explanation, behind the i icon (TJ's rule: no text under headings). */
export function HistoryIntro({ scheduled, viewer }: { scheduled: boolean; viewer: HistoryViewer }) {
  return (
    <InfoTip label={t("common.aboutPage", "Om sidan")}>
      <EditableText
        as="p"
        {...te(
          "absenceHistory.intro",
          "Tillgänglig betyder att spelaren inte var borta den dagen. Osäker räknas som tillgänglig men syns för sig. Matcherna kommer från säsongens matcher och träningarna från Träning › Närvaro. Borta och Osäker som sattes före januari 2027 sparades inte och finns inte med; semester, plugg och skador som sjukvården fyllt i finns med bakåt.",
        )}
      />
      {scheduled && <p className="mt-2">Inga träningar är registrerade ännu, så träningsdagarna räknas från klubbens schema.</p>}
      {viewer !== "medical" && <p className="mt-2">Orsaken till en skada eller sjukdom syns bara för sjukvården.</p>}
    </InfoTip>
  );
}

/** A labelled share as a thin bar, green to red. */
export function ShareBar({ label, value }: { label: string; value: number | null }) {
  const tone = value === null ? "bg-surface-muted" : value >= 0.9 ? "bg-scale-high" : value >= 0.75 ? "bg-scale-mid" : "bg-scale-low";
  return (
    <div className="flex flex-col gap-1 text-sm">
      <span className="flex justify-between gap-2">
        <span>{label}</span>
        <span className="tabular-nums text-muted">{formatShare(value)}</span>
      </span>
      <span className="flex h-1.5 overflow-hidden rounded-full bg-surface-muted" aria-hidden="true">
        <span className={tone} style={{ width: `${(value ?? 0) * 100}%` }} />
      </span>
    </div>
  );
}
