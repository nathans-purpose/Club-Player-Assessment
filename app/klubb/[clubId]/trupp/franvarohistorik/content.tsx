import Link from "next/link";
import { notFound } from "next/navigation";
import { AbsenceTimeline, GROUP_STYLE, shortDate, TimelineLegend } from "@/components/absence-timeline";
import { EditableText } from "@/components/text-edit";
import { te } from "@/lib/i18n";
import { keepPage } from "@/lib/navigation/keep-page";
import { eventsIn, formatShare, playerHistory, squadByWeek, teamHistory } from "@/lib/staff-tabs/absence-history";
import { loadAbsenceHistory } from "@/lib/staff-tabs/absence-history-data";
import { requireStaffTab } from "@/lib/staff-tabs/data";
import { todayIso } from "../../fys/tillganglighet/dates";
import { HistoryIntro, healthLabel, ShareBar } from "./shared";

// Frånvarohistorik (TJ, 2027-01-01), the same pages under Trupp and under
// Träning (the medical staff have no Trupp menu). `base` is the path the
// links stay under: "trupp/franvarohistorik" or "fys/franvarohistorik".
//
// The overview first shows the whole squad: how much of the season's
// matches and trainings the players were available for, when during the
// season they were away and the most common reasons; then a list with the
// most absent first. Pressing a player opens their own history: the share
// of matches and trainings, the season's timeline with the days away, the
// reasons and each stretch in words.

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
export async function AbsenceHistoryOverview({ clubId, base }: { clubId: string; base: string }) {
  "use cache: private";
  keepPage();
  const context = await requireStaffTab(clubId);
  if (!context) notFound();
  const data = await loadAbsenceHistory(context, todayIso());
  const team = teamHistory(
    data.squad.map((p) => ({ id: p.id, name: p.fullName })),
    data.stretches,
    data.events,
    data.range,
    data.today,
    data.viewer,
  );
  const weeks = squadByWeek(team.players, data.range);
  const matchShare = share(team.players.reduce((n, p) => n + p.matches.away, 0), team.matches * team.players.length);
  const trainingShare = share(team.players.reduce((n, p) => n + p.trainings.away, 0), team.trainings * team.players.length);
  const availableToday = team.players.length - team.awayToday - team.limitedToday;
  const topCauses = team.causes.slice(0, 5);
  const causeMax = Math.max(1, ...topCauses.map((c) => c.matches + c.trainings));
  const number = new Map(data.squad.map((p) => [p.id, p.shirtNumber]));

  return (
    <>
      <div className="flex items-center gap-2">
        <EditableText as="h1" className="text-2xl font-semibold" {...te("absenceHistory.title", "Frånvarohistorik")} />
        <HistoryIntro scheduled={data.scheduled} viewer={data.viewer} />
      </div>

      <div className="grid gap-4 md:grid-cols-3 md:auto-rows-fr">
        <section aria-label="Tillgängliga" className="card flex flex-col gap-3 p-4">
          <h2 className="text-sm font-medium text-muted">Tillgängliga</h2>
          <p className="text-4xl font-semibold tabular-nums" data-testid="squad-available">
            {formatShare(team.available)}
          </p>
          <p className="text-sm text-muted">
            {team.matches} {team.matches === 1 ? "match" : "matcher"} och {team.trainings} {team.trainings === 1 ? "träning" : "träningar"}
          </p>
          <div className="mt-auto flex flex-col gap-2">
            <ShareBar label="Matcher" value={matchShare} />
            <ShareBar label="Träningar" value={trainingShare} />
          </div>
        </section>

        <section aria-label="I dag" className="card flex flex-col gap-3 p-4">
          <h2 className="text-sm font-medium text-muted">I dag</h2>
          <dl className="grid flex-1 grid-cols-3 items-center gap-2 text-center">
            {[
              ["Spelbara", availableToday, "text-scale-high"],
              ["Osäkra", team.limitedToday, "text-scale-mid"],
              ["Borta", team.awayToday, "text-scale-low"],
            ].map(([labelText, count, tone]) => (
              <div key={labelText as string} className="flex flex-col gap-1">
                <dd className={`text-3xl font-semibold tabular-nums ${tone}`}>{count}</dd>
                <dt className="text-xs text-muted">{labelText}</dt>
              </div>
            ))}
          </dl>
          <div className="flex h-2.5 overflow-hidden rounded-full bg-surface-muted" aria-hidden="true">
            <span className="bg-scale-high" style={{ flexGrow: availableToday }} />
            <span className="bg-scale-mid" style={{ flexGrow: team.limitedToday }} />
            <span className="bg-scale-low" style={{ flexGrow: team.awayToday }} />
          </div>
        </section>

        <section aria-label="Vanligaste orsaker" className="card flex flex-col gap-3 p-4">
          <h2 className="text-sm font-medium text-muted">Vanligaste orsaker</h2>
          {topCauses.length ? (
            <ul className="flex flex-col gap-2">
              {topCauses.map((c) => (
                <li key={c.key} className="flex flex-col gap-1 text-sm">
                  <span className="flex justify-between gap-2">
                    <span className="truncate">{c.label}</span>
                    <span className="shrink-0 tabular-nums text-muted">{missedText(c.matches, c.trainings, c.days)}</span>
                  </span>
                  <span className="flex h-1.5 overflow-hidden rounded-full bg-surface-muted" aria-hidden="true">
                    <span className={GROUP_STYLE[c.group]} style={{ width: `${(Math.max(c.matches + c.trainings, 0.15) / causeMax) * 100}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex flex-1 items-center justify-center text-sm text-muted">Ingen frånvaro hittills</p>
          )}
        </section>
      </div>

      <section aria-label="Säsongen" className="card flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-medium text-muted">Säsongen{context.season ? ` ${context.season.label}` : ""}</h2>
          <TimelineLegend healthLabel={healthLabel(data.viewer)} />
        </div>
        <AbsenceTimeline
          label="Spelare borta per vecka under säsongen"
          from={data.range.from}
          end={data.seasonEnd}
          today={data.today}
          dates={data.calendar?.dates ?? []}
          weeks={weeks}
        />
      </section>

      <section aria-label="Mest borta" className="card flex flex-col gap-2 p-4">
        <h2 className="text-sm font-medium text-muted">Mest borta</h2>
        {team.players.length === 0 ? (
          <p className="text-sm text-muted">Inga spelare i truppen.</p>
        ) : (
          <ol className="flex flex-col">
            <li aria-hidden="true" className="hidden grid-cols-[minmax(8rem,14rem)_1fr_4rem_7rem_7rem_minmax(6rem,10rem)] gap-3 px-2 pb-1 text-xs text-muted md:grid">
              <span>Spelare</span>
              <span>Säsongen</span>
              <span className="text-right">Tillg.</span>
              <span className="text-right">Matcher borta</span>
              <span className="text-right">Träningar borta</span>
              <span>Mest</span>
            </li>
            {team.players.map((p) => {
              const main = p.causes.find((c) => c.state === "away") ?? p.causes[0];
              return (
                <li key={p.id}>
                  <Link
                    href={`/klubb/${clubId}/${base}/${p.id}`}
                    className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 rounded-lg px-2 py-1.5 hover:bg-surface-muted md:grid-cols-[minmax(8rem,14rem)_1fr_4rem_7rem_7rem_minmax(6rem,10rem)]"
                  >
                    <span className="truncate font-medium">
                      {number.get(p.id) ? <span className="mr-1.5 text-muted tabular-nums">{number.get(p.id)}</span> : null}
                      {p.name}
                    </span>
                    <span className="order-3 col-span-2 md:order-none md:col-span-1">
                      <AbsenceTimeline
                        mini
                        label={`${p.name}: frånvaro under säsongen`}
                        from={data.range.from}
                        end={data.seasonEnd}
                        today={data.today}
                        spans={p.spans.map((s) => ({ fromOn: s.fromOn, untilOn: s.untilOn, group: s.cause.group, label: s.cause.label }))}
                      />
                    </span>
                    <span className={`text-right font-semibold tabular-nums ${tone(p.available)}`}>{formatShare(p.available)}</span>
                    <span className="hidden text-right tabular-nums text-muted md:block">
                      {p.matches.away} av {p.matches.total}
                    </span>
                    <span className="hidden text-right tabular-nums text-muted md:block">
                      {p.trainings.away} av {p.trainings.total}
                    </span>
                    <span className="hidden truncate text-sm text-muted md:block">{main ? main.label : "–"}</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </>
  );
}

function share(away: number, places: number): number | null {
  return places ? (places - away) / places : null;
}

function tone(value: number | null): string {
  if (value === null) return "text-muted";
  if (value >= 0.9) return "text-scale-high";
  return value >= 0.75 ? "text-scale-mid" : "text-scale-low";
}

function missedText(matches: number, trainings: number, days: number): string {
  const parts = [
    matches ? `${matches} ${matches === 1 ? "match" : "matcher"}` : null,
    trainings ? `${trainings} ${trainings === 1 ? "träning" : "träningar"}` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : `${days} ${days === 1 ? "dag" : "dagar"}`;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
export async function PlayerAbsenceHistory({ clubId, playerId, base }: { clubId: string; playerId: string; base: string }) {
  "use cache: private";
  keepPage();
  const context = await requireStaffTab(clubId);
  if (!context) notFound();
  const data = await loadAbsenceHistory(context, todayIso());
  const player = data.squad.find((p) => p.id === playerId);
  if (!player) notFound();
  const h = playerHistory({ id: player.id, name: player.fullName }, data.stretches, data.events, data.range, data.today, data.viewer);
  const share = (c: { total: number; away: number }) => (c.total ? (c.total - c.away) / c.total : null);
  const causeMax = Math.max(1, ...h.causes.map((c) => c.days));
  const spans = [...h.spans].reverse();

  return (
    <>
      <div className="flex items-center gap-3">
        <Link
          href={`/klubb/${clubId}/${base}`}
          aria-label="Tillbaka till frånvarohistoriken"
          className="grid size-9 shrink-0 place-items-center rounded-full border border-border hover:bg-surface-muted"
        >
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </Link>
        <h1 className="text-2xl font-semibold">
          {player.shirtNumber ? <span className="mr-2 text-muted tabular-nums">{player.shirtNumber}</span> : null}
          {player.fullName}
        </h1>
        <HistoryIntro scheduled={data.scheduled} viewer={data.viewer} />
      </div>

      <div className="grid grid-cols-2 gap-4 md:auto-rows-fr lg:grid-cols-4">
        <section aria-label="Tillgänglig" className="card flex flex-col gap-2 p-4">
          <h2 className="text-sm font-medium text-muted">Tillgänglig</h2>
          <p className="text-4xl font-semibold tabular-nums" data-testid="player-available">
            {formatShare(h.available)}
          </p>
          <p className="mt-auto text-sm text-muted">
            {h.today ? `I dag: ${h.today.label}` : "Spelbar i dag"}
          </p>
        </section>
        <section aria-label="Matcher" className="card flex flex-col gap-2 p-4">
          <h2 className="text-sm font-medium text-muted">Matcher</h2>
          <p className="text-3xl font-semibold tabular-nums">
            {h.matches.total - h.matches.away}
            <span className="text-base font-normal text-muted"> av {h.matches.total}</span>
          </p>
          <div className="mt-auto">
            <ShareBar label={`Borta ${h.matches.away}${h.matches.limited ? `, osäker ${h.matches.limited}` : ""}`} value={share(h.matches)} />
          </div>
        </section>
        <section aria-label="Träningar" className="card flex flex-col gap-2 p-4">
          <h2 className="text-sm font-medium text-muted">Träningar</h2>
          <p className="text-3xl font-semibold tabular-nums">
            {h.trainings.total - h.trainings.away}
            <span className="text-base font-normal text-muted"> av {h.trainings.total}</span>
          </p>
          <div className="mt-auto">
            <ShareBar label={`Borta ${h.trainings.away}${h.trainings.limited ? `, osäker ${h.trainings.limited}` : ""}`} value={share(h.trainings)} />
          </div>
        </section>
        <section aria-label="Dagar borta" className="card flex flex-col gap-2 p-4">
          <h2 className="text-sm font-medium text-muted">Dagar borta</h2>
          <p className="text-3xl font-semibold tabular-nums">{h.daysAway}</p>
          <p className="mt-auto text-sm text-muted">
            {h.daysLimited ? `och ${h.daysLimited} ${h.daysLimited === 1 ? "dag" : "dagar"} osäker` : `av säsongens ${dayCount(data.range.from, data.range.to)} dagar`}
          </p>
        </section>
      </div>

      <section aria-label="Säsongen" className="card flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-medium text-muted">Säsongen{context.season ? ` ${context.season.label}` : ""}</h2>
          <TimelineLegend healthLabel={healthLabel(data.viewer)} />
        </div>
        <AbsenceTimeline
          label={`${player.fullName}: frånvaro under säsongen`}
          from={data.range.from}
          end={data.seasonEnd}
          today={data.today}
          dates={data.calendar?.dates ?? []}
          spans={h.spans.map((s) => ({ fromOn: s.fromOn, untilOn: s.untilOn, group: s.cause.group, label: s.cause.label }))}
        />
      </section>

      <div className="grid gap-4 md:grid-cols-2 md:auto-rows-fr">
        <section aria-label="Orsaker" className="card flex flex-col gap-3 p-4">
          <h2 className="text-sm font-medium text-muted">Orsaker</h2>
          {h.causes.length ? (
            <ul className="flex flex-col gap-2">
              {h.causes.map((c) => (
                <li key={c.key} className="flex flex-col gap-1 text-sm">
                  <span className="flex justify-between gap-2">
                    <span className="truncate">{c.label}</span>
                    <span className="shrink-0 tabular-nums text-muted">
                      {c.days} {c.days === 1 ? "dag" : "dagar"}
                      {c.matches + c.trainings ? ` · ${missed(c.matches, c.trainings)}` : ""}
                    </span>
                  </span>
                  <span className="flex h-1.5 overflow-hidden rounded-full bg-surface-muted" aria-hidden="true">
                    <span className={GROUP_STYLE[c.group]} style={{ width: `${(c.days / causeMax) * 100}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex flex-1 items-center justify-center text-sm text-muted">Ingen frånvaro hittills</p>
          )}
        </section>
        <section aria-label="Perioder" className="card flex flex-col gap-3 p-4">
          <h2 className="text-sm font-medium text-muted">Perioder</h2>
          {spans.length ? (
            <ul className="flex flex-col divide-y divide-border text-sm">
              {spans.map((s) => {
                const e = eventsIn(data.events, s);
                const length = dayCount(s.fromOn, s.untilOn);
                return (
                  <li key={`${s.fromOn}-${s.cause.key}`} className="flex items-center gap-3 py-1.5">
                    <span className={`size-2.5 shrink-0 rounded-sm ${GROUP_STYLE[s.cause.group]}`} aria-hidden="true" />
                    <span className="w-28 shrink-0 tabular-nums text-muted">
                      {s.fromOn === s.untilOn ? shortDate(s.fromOn) : `${shortDate(s.fromOn)}–${shortDate(s.untilOn)}`}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{s.cause.label}</span>
                    <span className="shrink-0 tabular-nums text-muted">
                      {length} {length === 1 ? "dag" : "dagar"}
                      {e.matches + e.trainings ? ` · ${missed(e.matches, e.trainings)}` : ""}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="flex flex-1 items-center justify-center text-sm text-muted">Ingen frånvaro hittills</p>
          )}
        </section>
      </div>
    </>
  );
}

function dayCount(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
}

function missed(matches: number, trainings: number): string {
  return [
    matches ? `${matches} ${matches === 1 ? "match" : "matcher"}` : null,
    trainings ? `${trainings} ${trainings === 1 ? "träning" : "träningar"}` : null,
  ]
    .filter(Boolean)
    .join(", ");
}
