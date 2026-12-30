import type { Metadata } from "next";
import { Peek } from "@/components/peek";
import { attributeT, scaleColor } from "@/lib/calc";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { InfoLine, InfoTip } from "@/components/info-tip";
import { APP_NAME } from "@/lib/config";
import { t, te } from "@/lib/i18n";
import { loadMatchesWithReports, loadSquad, requireStaffTab } from "@/lib/staff-tabs/data";
import {
  MIN_MATCHES,
  OPPONENT_TYPE_LABELS,
  OPPONENT_TYPES,
  opponentTypes,
  seasonPatterns,
  type Avg,
  type Finding,
  type OpponentType,
} from "@/lib/staff-tabs/matches";
import { card } from "../../spelide/ui";
import { keepPage } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Mönster över säsongen – ${APP_NAME}` };

export default function PatternsPage({ params }: PageProps<"/klubb/[clubId]/matcher/monster">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Patterns params={params} />
    </Suspense>
  );
}

const fmt = (x: number) => x.toFixed(1).replace(".", ",");

/** The level colours (red, yellow, grey, dark green, lime), softened so the number stays readable. */
function cellStyle(a: Avg | undefined) {
  if (!a || a.n < MIN_MATCHES) return undefined;
  const v = a.avg;
  return { background: `color-mix(in srgb, ${scaleColor(attributeT(v))} 60%, transparent)` };
}

async function Patterns({ params }: Pick<PageProps<"/klubb/[clubId]/matcher/monster">, "params">) {
  const { clubId } = await params;
  return <PatternsKept clubId={clubId} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function PatternsKept({ clubId }: { clubId: string }) {
  "use cache: private";
  keepPage();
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
  // The matches behind a cell: those against the type (or all) where the player was rated.
  const typed = reported.map(({ match, report }) => ({ match, report: report!, types: opponentTypes(report!.opponent) }));
  const behind = (playerId: string, type: OpponentType | null) =>
    typed.flatMap(({ match, report, types }) => {
      if (type && !types.includes(type)) return [];
      const me = report.players.find((x) => x.playerId === playerId && x.rating !== null && x.minutes > 0);
      return me ? [{ match, rating: me.rating!, minutes: me.minutes }] : [];
    });
  const cellDetail = (playerId: string, type: OpponentType | null) => {
    const list = behind(playerId, type);
    return (
      <>
        <ul className="flex flex-col">
          {list.map(({ match, rating, minutes }) => (
            <li key={match.id}>
              <Link
                href={`/klubb/${clubId}/matcher/${match.id}`}
                className="-mx-2 flex min-h-11 items-center justify-between gap-2 rounded-lg px-2 text-sm hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
              >
                <span className="min-w-0 truncate">
                  {match.opponentName}
                  {match.goalsFor !== null && match.goalsAgainst !== null && (
                    <span className="text-muted"> {match.goalsFor}–{match.goalsAgainst}</span>
                  )}
                  <span className="block text-xs text-muted">
                    {[match.playedOn, `${minutes} min`].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span
                  className="shrink-0 rounded-md px-1.5 text-xs font-semibold tabular-nums text-on-scale"
                  style={{ background: scaleColor(attributeT(rating)) }}
                >
                  {fmt(rating)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted">{t("matches.patterns.openMatch", "Tryck på en match för att se utvärderingen.")}</p>
      </>
    );
  };
  const cellTitle = (playerId: string, type: OpponentType | null) => (
    <span>
      {name(playerId)}
      <span className="block text-xs font-normal text-muted">
        {type ? `${t("matches.patterns.against", "Mot")} ${OPPONENT_TYPE_LABELS[type].toLowerCase()}` : t("matches.patterns.all", "Alla matcher")}
      </span>
    </span>
  );
  const closeLabel = t("home.tile.close", "Stäng");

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
        <div className="flex items-center gap-2">
          <EditableText as="h1" className="text-2xl font-semibold" {...te("matches.patterns.title", "Mönster över säsongen")} />
          <InfoTip label={t("common.aboutPage", "Om sidan")}>
            <EditableText
              as="p"
              {...te(
                "matches.patterns.intro",
                "Snittbetyg per spelare mot olika sorters motstånd, från alla matchutvärderingar. Motståndstypen kommer från hur motståndaren spelade i varje match. Med färre än två matcher visas inget snitt.",
              )}
            />
          </InfoTip>
        </div>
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
                <tr className="text-left text-xs text-muted">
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
                    <td className="p-1 text-center font-semibold tabular-nums">
                      <Peek
                        label={`${name(p.playerId)}, ${t("matches.patterns.all", "Alla matcher")}: ${fmt(p.overall!.avg)}`}
                        title={cellTitle(p.playerId, null)}
                        detail={cellDetail(p.playerId, null)}
                        closeLabel={closeLabel}
                        className="p-1 text-center"
                      >
                        {fmt(p.overall!.avg)}
                        <span className="block text-[10px] font-normal text-muted">{p.overall!.n} m</span>
                      </Peek>
                    </td>
                    {OPPONENT_TYPES.map((ty) => {
                      const a = p.byType[ty];
                      const shown = a && a.n >= MIN_MATCHES;
                      return (
                        <td key={ty} className="p-1 text-center tabular-nums">
                          {a ? (
                            // Each cell opens the matches behind it, so the number can be checked.
                            <Peek
                              label={`${name(p.playerId)}, ${OPPONENT_TYPE_LABELS[ty]}: ${shown ? fmt(a.avg) : "–"}, ${a.n} m`}
                              title={cellTitle(p.playerId, ty)}
                              detail={cellDetail(p.playerId, ty)}
                              closeLabel={closeLabel}
                              className="p-1 text-center"
                              style={cellStyle(a)}
                            >
                              <span className={shown ? "font-semibold" : "text-muted"}>{shown ? fmt(a.avg) : "–"}</span>
                              <span className="block text-[10px] text-muted">{a.n} m</span>
                            </Peek>
                          ) : (
                            <span className="block p-1">
                              <span className="text-muted">–</span>
                              <span className="block text-[10px] text-muted">0 m</span>
                            </span>
                          )}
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
                <InfoLine
                  className="text-sm text-muted"
                  text={t("matches.patterns.noHaves.short", "Inga tydliga styrkor än.")}
                  info={t("matches.patterns.noHaves.info", "Fler utvärderade matcher ger en säkrare bild.")}
                />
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
