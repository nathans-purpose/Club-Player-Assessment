import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { APP_NAME } from "@/lib/config";
import { t, te } from "@/lib/i18n";
import { loadMatchesWithReports, loadSquad, requireStaffTab } from "@/lib/staff-tabs/data";
import { MIN_MATCHES, OPPONENT_TYPE_LABELS, OPPONENT_TYPES, seasonPatterns, type Avg, type Finding } from "@/lib/staff-tabs/matches";
import { card } from "../../spelide/ui";

export const metadata: Metadata = { title: `Mönster över säsongen – ${APP_NAME}` };

export default function PatternsPage({ params }: PageProps<"/klubb/[clubId]/matcher/monster">) {
  return (
    <Suspense fallback={<p className="text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Patterns params={params} />
    </Suspense>
  );
}

const fmt = (x: number) => x.toFixed(1).replace(".", ",");

/** Darker green for higher averages, warm for low; mixes from the theme's scale colours. */
function cellStyle(a: Avg | undefined) {
  if (!a || a.n < MIN_MATCHES) return undefined;
  const v = a.avg;
  const [color, pct] = v >= 7.5 ? ["--scale-high", 85] : v >= 7 ? ["--scale-high", 55] : v >= 6.5 ? ["--scale-high", 25] : v >= 5.5 ? ["--scale-mid", 40] : ["--scale-low", 45];
  return { background: `color-mix(in srgb, var(${color}) ${pct}%, transparent)` };
}

async function Patterns({ params }: Pick<PageProps<"/klubb/[clubId]/matcher/monster">, "params">) {
  const { clubId } = await params;
  const context = await requireStaffTab(clubId);
  if (!context) notFound();
  const rows = context.season ? await loadMatchesWithReports(context.supabase, context.season.id) : [];
  const reported = rows.filter((r) => r.report);
  const squad = await loadSquad(context.supabase, context.team.id, context.season?.id ?? null);
  const names = new Map(squad.map((p) => [p.id, p.fullName]));
  const patterns = seasonPatterns(
    reported.map(({ match, report }) => ({
      goalsFor: match.goalsFor,
      goalsAgainst: match.goalsAgainst,
      opponent: report!.opponent,
      players: report!.players,
    })),
  );
  const players = patterns.players
    .filter((p) => names.has(p.playerId) && p.overall)
    .sort((a, b) => (names.get(a.playerId) ?? "").localeCompare(names.get(b.playerId) ?? "", "sv"));
  const name = (id: string) => names.get(id) ?? t("matches.patterns.formerPlayer", "Tidigare spelare");

  const describe = (f: Finding) => {
    if (f.kind === "steady") {
      return (
        <>
          <b>{name(f.playerId)}</b> {t("matches.patterns.steady", "är jämn mot alla typer")} ({fmt(f.min)}–{fmt(f.max)}).
        </>
      );
    }
    const label = OPPONENT_TYPE_LABELS[f.type].toLowerCase();
    return (
      <>
        <b>
          {t("matches.patterns.against", "Mot")} {label} {t("matches.patterns.take", "tar laget")} {fmt(f.ppm)}{" "}
          {t("matches.patterns.ppm", "poäng per match")}
        </b>{" "}
        ({t("matches.patterns.average", "snitt")} {fmt(f.overall)}).{" "}
        {f.players.length > 0 &&
          f.players
            .slice(0, 3)
            .map((p) => `${name(p.playerId)} ${fmt(p.overall)} → ${fmt(p.avg)}`)
            .join(", ") + "."}
      </>
    );
  };

  return (
    <>
      <div>
        <EditableText as="h1" className="text-2xl font-semibold" {...te("matches.patterns.title", "Mönster över säsongen")} />
        <EditableText
          as="p"
          className="mt-1 max-w-prose text-muted"
          {...te(
            "matches.patterns.intro",
            "Snittbetyg per spelare mot olika sorters motstånd, från alla matchutvärderingar. Motståndstypen kommer från hur motståndaren spelade i varje match. Med färre än två matcher visas inget snitt.",
          )}
        />
      </div>

      {reported.length < 2 ? (
        <div className={card}>
          <p>
            {t("matches.patterns.tooFew", "Mönstren syns när minst två matcher är utvärderade. Nu: {n}.").replace("{n}", String(reported.length))}
          </p>
        </div>
      ) : (
        <>
          <section aria-labelledby="heat" className={`${card} overflow-x-auto`}>
            <h2 id="heat" className="sr-only">
              {t("matches.patterns.table", "Snittbetyg mot olika motstånd")}
            </h2>
            <table className="w-full min-w-[44rem] border-collapse text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-muted">
                  <th scope="col" className="p-2">
                    {t("matches.patterns.player", "Spelare")}
                  </th>
                  <th scope="col" className="p-2 text-center">
                    {t("matches.patterns.all", "Alla matcher")}
                  </th>
                  {OPPONENT_TYPES.map((ty) => (
                    <th key={ty} scope="col" className="p-2 text-center">
                      {OPPONENT_TYPE_LABELS[ty]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {players.map((p) => (
                  <tr key={p.playerId} className="border-t border-border">
                    <th scope="row" className="p-2 text-left font-semibold">
                      {name(p.playerId)}
                    </th>
                    <td className="p-2 text-center font-semibold tabular-nums">
                      {fmt(p.overall!.avg)}
                      <span className="block text-[10px] font-normal text-muted">{p.overall!.n} m</span>
                    </td>
                    {OPPONENT_TYPES.map((ty) => {
                      const a = p.byType[ty];
                      const shown = a && a.n >= MIN_MATCHES;
                      return (
                        <td key={ty} className="p-2 text-center tabular-nums" style={cellStyle(a)}>
                          <span className={shown ? "font-semibold" : "text-muted"}>{shown ? fmt(a.avg) : "–"}</span>
                          <span className="block text-[10px] text-muted">{a?.n ?? 0} m</span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
                <tr className="border-t-2 border-border bg-surface-muted">
                  <th scope="row" className="p-2 text-left">
                    {t("matches.patterns.teamPpm", "Laget, poäng per match")}
                  </th>
                  <td className="p-2 text-center font-semibold tabular-nums">{patterns.overallPpm === null ? "–" : fmt(patterns.overallPpm)}</td>
                  {patterns.team.map((tt) => (
                    <td key={tt.type} className="p-2 text-center font-semibold tabular-nums">
                      {tt.ppm === null || tt.matches < MIN_MATCHES ? "–" : fmt(tt.ppm)}
                      <span className="block text-[10px] font-normal text-muted">{tt.matches} m</span>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
            <p className="mt-2 text-xs text-muted">{t("matches.patterns.legend", "m = antal matcher.")}</p>
          </section>

          <div className="grid gap-4 md:grid-cols-2">
            <section aria-labelledby="needs" className={card}>
              <h2 id="needs" className="text-lg font-semibold">
                {t("matches.patterns.needs", "Vad vi behöver")}
              </h2>
              {patterns.needs.length === 0 ? (
                <p className="text-sm text-muted">{t("matches.patterns.noNeeds", "Ingen typ av motstånd sticker ut negativt än.")}</p>
              ) : (
                <ul className="divide-y divide-border">
                  {patterns.needs.map((f, i) => (
                    <li key={i} className="py-2 text-sm">
                      {describe(f)}
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section aria-labelledby="haves" className={card}>
              <h2 id="haves" className="text-lg font-semibold">
                {t("matches.patterns.haves", "Vad vi har")}
              </h2>
              {patterns.haves.length === 0 ? (
                <p className="text-sm text-muted">{t("matches.patterns.noHaves", "Inga tydliga styrkor än. Fler utvärderade matcher ger en säkrare bild.")}</p>
              ) : (
                <ul className="divide-y divide-border">
                  {patterns.haves.map((f, i) => (
                    <li key={i} className="py-2 text-sm">
                      {describe(f)}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </>
  );
}
