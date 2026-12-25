import Link from "next/link";
import { t } from "@/lib/i18n";
import { eventText, minuteLabel, sortEvents, type ReportHead, type ScoutEvent } from "@/lib/opponent-scouting/model";
import { PERIODS, summarize } from "@/lib/opponent-scouting/summary";
import { buttonPrimary, buttonSecondary, card } from "../../../spelide/ui";
import { PhaseBars } from "../phase-bars";
import { ReportSummaryForm } from "./summary-form";

/** The report as the coaches read it: patterns, numbers to watch, goals and changes. */
export function ReportView({
  clubId,
  head,
  events,
  linked,
  sendHref = null,
}: {
  clubId: string;
  head: ReportHead;
  events: ScoutEvent[];
  /** Our own coming match against them, when the report is linked to one. */
  linked: { id: string; round: number | null } | null;
  /** "Skicka till sportchefen" for the recruitment team. */
  sendHref?: string | null;
}) {
  const s = summarize(events, head.halfMinutes);
  const base = `/klubb/${clubId}/matcher/motstandare`;
  const max = Math.max(1, ...s.team.map((p) => p.count));

  return (
    <>
      <div>
        <Link href={base} className="inline-flex min-h-11 items-center text-sm font-medium text-primary-ink underline">
          {t("opponents.back", "Alla motståndarrapporter")}
        </Link>
        <h1 className="text-2xl font-semibold">
          {head.opponent}
          {head.against && <span className="font-normal text-muted"> mot {head.against}</span>}
          {(s.score.for > 0 || s.score.against > 0 || head.status === "done") && (
            <span className="ml-2 tabular-nums">
              {s.score.for}–{s.score.against}
            </span>
          )}
        </h1>
        <p className="mt-1 text-muted">
          {head.playedOn} · {s.taps} {s.taps === 1 ? "notering" : "noteringar"}
          {head.formation && ` · ${head.formation}`}
          {linked && (
            <>
              {" · "}
              <Link href={`/klubb/${clubId}/matcher/${linked.id}`} className="text-primary-ink underline">
                {t("opponents.linkedMatch", "Er match mot dem")}
                {linked.round !== null && ` (omg. ${linked.round})`}
              </Link>
            </>
          )}
        </p>
        {head.status === "live" && (
          <Link href={`${base}/${head.id}/live`} className={`${buttonPrimary} mt-3`}>
            {t("opponents.continue", "Fortsätt live")}
          </Link>
        )}
        {head.status === "done" && sendHref && (
          <Link href={sendHref} className={`${buttonSecondary} mt-3`}>
            {t("opponents.sendToDirector", "Skicka till sportchefen")}
          </Link>
        )}
      </div>

      {head.summary && (
        <section aria-labelledby="opp-summary" className={card}>
          <h2 id="opp-summary" className="text-lg font-semibold">
            {t("opponents.summary", "Scoutens sammanfattning")}
          </h2>
          <p className="mt-1 whitespace-pre-line">{head.summary}</p>
        </section>
      )}

      {s.phases.length > 0 && (
        <section aria-labelledby="opp-phases" className={card}>
          <h2 id="opp-phases" className="mb-3 text-lg font-semibold">
            {t("opponents.phases", "Matchens skeden")}
          </h2>
          <PhaseBars phases={s.phases} length={s.length} halfMinutes={head.halfMinutes} />
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-labelledby="opp-team" className={card}>
          <h2 id="opp-team" className="text-lg font-semibold">
            {t("opponents.team", "Så spelar de")}
          </h2>
          {s.team.length === 0 ? (
            <p className="mt-1 text-muted">{t("opponents.team.empty", "Inget noterat om laget.")}</p>
          ) : (
            <>
              <ul className="mt-2 flex flex-col gap-2.5">
                {s.team.map((p) => (
                  <li key={p.tag}>
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="font-semibold">{p.label}</span>
                      <span className="tabular-nums text-muted">×{p.count}</span>
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <div className="h-2.5 flex-1 rounded-full bg-surface-muted">
                        <div className="h-2.5 rounded-full bg-primary" style={{ width: `${(p.count / max) * 100}%` }} />
                      </div>
                      {/* When in the match: one cell per 15 minutes. */}
                      <div className="flex gap-0.5" aria-label={`När: ${PERIODS.map((label, i) => `${label} ${p.byPeriod[i]}`).join(", ")}`}>
                        {p.byPeriod.map((n, i) => (
                          <span
                            key={i}
                            title={`${PERIODS[i]}: ${n}`}
                            className={`h-3 w-3 rounded-sm ${i === 3 ? "ml-1" : ""} ${n === 0 ? "bg-surface-muted" : "bg-primary"}`}
                            style={n > 0 ? { opacity: 0.35 + 0.65 * (n / Math.max(...p.byPeriod)) } : undefined}
                          />
                        ))}
                      </div>
                    </div>
                    {p.notes.length > 0 && <p className="mt-0.5 text-xs text-muted">{p.notes.join(" · ")}</p>}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted">{t("opponents.team.periods", "Rutorna visar när i matchen, en per kvart: tre före och tre efter paus.")}</p>
            </>
          )}
        </section>

        <section aria-labelledby="opp-players" className={card}>
          <h2 id="opp-players" className="text-lg font-semibold">
            {t("opponents.players", "Spelare att hålla koll på")}
          </h2>
          {s.players.length === 0 ? (
            <p className="mt-1 text-muted">{t("opponents.players.empty", "Inga nummer noterade.")}</p>
          ) : (
            <ul className="mt-2 flex flex-col divide-y divide-border">
              {s.players.map((p) => (
                <li key={p.shirt} className="flex gap-3 py-2">
                  <span
                    className={`flex h-10 min-w-10 items-center justify-center rounded-full px-1.5 text-lg font-bold tabular-nums ${p.isKey ? "bg-primary text-on-primary" : "bg-surface-muted"}`}
                  >
                    {p.shirt}
                  </span>
                  <div className="min-w-0 flex-1 text-sm">
                    {p.isKey && <p className="font-semibold text-primary-ink">★ {t("opponents.keyPlayer", "Nyckelspelare")}</p>}
                    <p>{p.tags.map((tag) => (tag.count > 1 ? `${tag.label} ×${tag.count}` : tag.label)).join(" · ")}</p>
                    {(p.changes.length > 0 || p.notes.length > 0) && (
                      <p className="text-muted">{[...p.changes, ...p.notes].join(" · ")}</p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {(s.subs.length > 0 || s.goals.length > 0 || s.notes.length > 0) && (
          <section aria-labelledby="opp-moments" className={card}>
            <h2 id="opp-moments" className="text-lg font-semibold">
              {t("opponents.moments", "Mål, byten och noteringar")}
            </h2>
            <ul className="mt-2 flex flex-col gap-1 text-sm">
              {sortEvents(events)
                .filter((e) => e.kind === "sub" || e.kind === "goal_for" || e.kind === "goal_against" || (e.kind === "note" && e.shirt === null))
                .map((e) => (
                  <li key={e.id} className="flex gap-3">
                    <span className="w-12 shrink-0 font-semibold tabular-nums">{minuteLabel(e.half, e.second, head.halfMinutes)}</span>
                    <span>{eventText(e, head)}</span>
                  </li>
                ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="opp-write" className={card}>
          <h2 id="opp-write" className="text-lg font-semibold">
            {t("opponents.write", "Efter matchen")}
          </h2>
          <ReportSummaryForm clubId={clubId} head={head} />
        </section>
      </div>

      {events.length > 0 && (
        <details className={card}>
          <summary className="min-h-11 cursor-pointer font-semibold">
            {t("opponents.timeline", "Hela tidslinjen")} ({events.length})
          </summary>
          <ol className="mt-2 flex flex-col gap-1 text-sm">
            {sortEvents(events).map((e) => (
              <li key={e.id} className="flex gap-3">
                <span className="w-12 shrink-0 font-semibold tabular-nums">{minuteLabel(e.half, e.second, head.halfMinutes)}</span>
                <span>{eventText(e, head)}</span>
              </li>
            ))}
          </ol>
        </details>
      )}
    </>
  );
}
