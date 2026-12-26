import Link from "next/link";
import { t } from "@/lib/i18n";
import { ATTRIBUTES, POSITION_GROUP_LABELS, type AttributeKey, type Importance } from "@/lib/playing-idea/attributes";
import type { ScoutedPlayer } from "@/lib/staff-tabs/data";
import { FOOT_LABELS, SCOUT_STATUS_LABELS, type Ratings } from "@/lib/staff-tabs/scouting";
import { buttonPrimary, buttonSecondary, card } from "../../spelide/ui";

const METHOD_LABELS = { live: "på plats", video: "video" } as const;
const fmt = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1).replace(".", ","));
/** Comments shown before "Visa alla", so the page fits one screen. */
const SHOWN_REPORTS = 3;

/**
 * Read-only summary of a scouted player on one screen: who, fit with the
 * playing idea, the ratings (team average and your own) and the comments.
 * "Ändra" opens the same form as when the player was first reported.
 */
export function ScoutedSummary({
  clubId,
  player,
  attrs,
  averages,
  fit,
  userId,
  canSend = false,
}: {
  clubId: string;
  player: ScoutedPlayer;
  attrs: { key: AttributeKey; importance: Importance }[];
  averages: Ratings;
  fit: number | null;
  userId: string;
  /** "Skicka till sportchefen" on the recruitment team's side of Rapporter (lib/staff-tabs/report-view). */
  canSend?: boolean;
}) {
  const own = player.reports.find((r) => r.authorId === userId);
  const scouts = new Set(player.reports.map((r) => r.authorId)).size;
  const age = player.birthYear ? new Date().getFullYear() - player.birthYear : null;
  // With one scout, "Du" would only repeat the rating.
  const showOwn = own && scouts > 1;
  const editHref = own ? `?rapport=${own.id}` : "?rapport=ny";
  const comments = player.reports.filter((r) => r.summary);

  return (
    <div className="flex flex-col gap-3" data-testid="scouted-summary">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <Link href={`/klubb/${clubId}/scouting`} className="inline-flex min-h-9 items-center text-sm font-medium text-primary-ink underline">
            {t("scouting.back", "Alla scoutade spelare")}
          </Link>
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold">
            {player.fullName}
            {age !== null && age < 18 && <span className="rounded bg-scale-mid/30 px-1.5 text-sm font-bold">U18</span>}
          </h1>
          <p className="text-sm text-muted">
            {[
              POSITION_GROUP_LABELS[player.group],
              player.birthYear && `född ${player.birthYear}`,
              player.currentClub,
              player.foot && FOOT_LABELS[player.foot],
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="flex gap-2 max-sm:w-full">
          <Link href={editHref} className={`${buttonPrimary} max-sm:flex-1`}>
            {own ? t("scouting.edit", "Ändra") : t("scouting.writeReport", "Skriv rapport")}
          </Link>
          {own && (
            <Link href="?rapport=ny" className={`${buttonSecondary} max-sm:flex-1`}>
              {t("scouting.newReport", "+ Ny match")}
            </Link>
          )}
          {canSend && (
            <Link
              href={`/klubb/${clubId}/scouting/rapporter?typ=player&spelare=${player.id}${own ? `&rapport=${own.id}` : ""}`}
              className={`${buttonSecondary} max-sm:flex-1`}
            >
              {t("scouting.sendToDirector", "Skicka till sportchefen")}
            </Link>
          )}
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section aria-labelledby="fit" className={`${card} flex flex-col gap-2`}>
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 id="fit" className="text-sm font-semibold text-muted">
                {t("scouting.fitTitle", "Passar identiteten")}
              </h2>
              <p className="text-3xl font-extrabold leading-none text-primary-ink">{fit === null ? "–" : `${fit} %`}</p>
            </div>
            <p className="text-right text-xs text-muted">
              {SCOUT_STATUS_LABELS[player.status]}
              {player.targetYear && ` · ${t("scouting.targetFor", "mål")} ${player.targetYear}`}
              <br />
              {player.reports.length === 1
                ? t("scouting.oneReport", "1 rapport")
                : t("scouting.reports", "{n} rapporter").replace("{n}", String(player.reports.length))}
              {scouts > 1 && ` · ${scouts} scouter`}
            </p>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th scope="col" className="py-1 font-medium">{t("scouting.attribute", "Egenskap")}</th>
                {showOwn && <th scope="col" className="w-12 py-1 text-right font-medium">{t("scouting.you", "Du")}</th>}
                <th scope="col" className="w-28 py-1 text-right font-medium">
                  {scouts > 1 ? t("scouting.allScouts", "Alla scouter") : t("scouting.rating", "Betyg")}
                </th>
              </tr>
            </thead>
            <tbody>
              {attrs.map((a) => {
                const avg = averages[a.key];
                return (
                  <tr key={a.key} className="border-t border-border">
                    <th scope="row" className="py-1 text-left font-normal">
                      {ATTRIBUTES[a.key].name}
                      {a.importance === 3 && (
                        <span className="ml-1 text-xs font-semibold text-primary-ink" title="Viktigt för positionen">
                          ★
                        </span>
                      )}
                    </th>
                    {showOwn && <td className="py-1 text-right tabular-nums">{own.ratings[a.key] ?? "–"}</td>}
                    <td className="py-1">
                      <span className="flex items-center justify-end gap-2">
                        <span className="h-1.5 w-14 overflow-hidden rounded bg-surface-muted" aria-hidden>
                          <span className="block h-full bg-primary" style={{ width: `${((avg ?? 0) / 10) * 100}%` }} />
                        </span>
                        <b className="w-7 text-right tabular-nums">{avg === undefined ? "–" : fmt(avg)}</b>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="text-xs text-muted">★ {t("scouting.importantNote", "viktigt för positionen, räknas dubbelt")}</p>
        </section>

        <section aria-labelledby="comments" className={`${card} flex flex-col gap-2`}>
          <h2 id="comments" className="text-sm font-semibold text-muted">
            {t("scouting.comments", "Omdömen")}
          </h2>
          {comments.length === 0 ? (
            <p className="text-sm text-muted">{t("scouting.noComments", "Inga omdömen än.")}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {comments.slice(0, SHOWN_REPORTS).map((r) => (
                <li key={r.id} className="text-sm">
                  <p className="line-clamp-3">”{r.summary}”</p>
                  <p className="text-xs text-muted">
                    {[r.authorId === userId ? t("scouting.youWrote", "Du") : r.authorName, r.watchedOn, r.matchLabel, r.method && METHOD_LABELS[r.method]]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </li>
              ))}
            </ul>
          )}
          {comments.length > SHOWN_REPORTS && (
            <details className="text-sm">
              <summary className="min-h-9 cursor-pointer font-medium text-primary-ink">
                {t("scouting.showAll", "Visa alla {n}").replace("{n}", String(comments.length))}
              </summary>
              <ul className="mt-1 flex flex-col gap-2">
                {comments.slice(SHOWN_REPORTS).map((r) => (
                  <li key={r.id}>
                    <p>”{r.summary}”</p>
                    <p className="text-xs text-muted">{[r.authorName, r.watchedOn, r.matchLabel].filter(Boolean).join(" · ")}</p>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {player.status === "closed" && player.closedReason && (
            <p className="mt-auto border-t border-border pt-2 text-xs text-muted">
              {t("scouting.closedBecause", "Avslutad")}: {player.closedReason}
            </p>
          )}
          {age !== null && age < 18 && (
            <p className="mt-auto rounded-lg bg-scale-mid/20 p-2 text-xs">
              {t("scouting.minorShort", "Under 18: kontakt via klubben och vårdnadshavare, aldrig direkt med spelaren.")}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
