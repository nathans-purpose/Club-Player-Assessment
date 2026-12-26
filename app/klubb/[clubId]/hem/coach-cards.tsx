import Link from "next/link";
import { shortDate } from "@/lib/board/model";
import type { CoachHome } from "@/lib/home/coach-data";
import { InfoLine } from "@/components/info-tip";
import { t } from "@/lib/i18n";
import { dayLabel } from "@/lib/marketing/model";
import { Card, Empty, TileEmpty } from "./cards";
import { TileValue } from "./tile";

// The head coach's own cards on Hem (TJ, 2026-12-25): what the medical staff
// and the scouts have reported, gathered for the next match. Borta says who
// is away and roughly when they are back, never why.

const badge = "shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold";
const quiet = `${badge} bg-surface-muted text-muted`;
const heading = "text-xs font-semibold uppercase tracking-wide text-muted";

export function AwayCard({ base, data, today }: { base: string; data: CoachHome; today: string }) {
  const { away, doubtful } = data;
  const ready = data.total - away.length - doubtful.length;
  return (
    <Card
      title={t("home.away.title", "Borta")}
      href={`${base}/fys/tillganglighet`}
      linkLabel={t("home.away.link", "Tillgänglighet")}
      icon="training"
      compact={
        away.length || doubtful.length ? (
          <TileValue value={away.length} label={t("home.away.tile", "borta")}>
            {doubtful.length > 0 && (
              <span className="text-[11px] text-muted">{t("home.away.tileDoubtful", "{n} osäkra").replace("{n}", String(doubtful.length))}</span>
            )}
          </TileValue>
        ) : (
          <TileEmpty>{t("home.away.tileNone", "Alla spelbara")}</TileEmpty>
        )
      }
    >
      <p className="text-[13px] text-muted">
        {t("home.away.ready", "{n} av {total} spelbara").replace("{n}", String(Math.max(0, ready))).replace("{total}", String(data.total))}
      </p>
      {away.length === 0 && doubtful.length === 0 ? (
        <Empty>{t("home.away.none", "Alla spelare är spelbara.")}</Empty>
      ) : (
        <div
          className="-mx-1 flex min-h-0 flex-1 flex-col gap-2 overflow-x-hidden overflow-y-auto overscroll-contain px-1 [scrollbar-width:thin] focus-visible:outline-2 focus-visible:outline-primary-ink"
          tabIndex={0}
          aria-label={t("home.away.title", "Borta")}
        >
          {away.length > 0 && (
            <ul aria-label={t("home.away.title", "Borta")}>
              {away.map((p) => (
                <li key={p.id} className="flex min-h-8 items-center gap-2 border-b border-border py-1 text-sm last:border-b-0">
                  <span className="size-2 shrink-0 rounded-full bg-scale-low" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{p.name}</span>
                  <span className={p.expectedBack ? `${badge} bg-surface-muted` : quiet}>
                    {p.expectedBack
                      ? t("home.away.back", "tillbaka ca {date}").replace("{date}", shortDate(p.expectedBack, today))
                      : t("home.away.unknown", "okänt datum")}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {doubtful.length > 0 && (
            <section aria-labelledby="home-away-doubtful">
              <h3 id="home-away-doubtful" className={heading}>
                {t("home.away.doubtful", "Osäkra")}
              </h3>
              <ul>
                {doubtful.map((p) => (
                  <li key={p.id} className="flex min-h-8 items-center gap-2 border-b border-border py-1 text-sm last:border-b-0">
                    <span className="size-2 shrink-0 rounded-full bg-scale-mid" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{p.name}</span>
                    {p.expectedBack && (
                      <span className={quiet}>{t("home.away.back", "tillbaka ca {date}").replace("{date}", shortDate(p.expectedBack, today))}</span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </Card>
  );
}

export function NextOpponentCard({ base, data, today }: { base: string; data: CoachHome; today: string }) {
  const next = data.next;
  const report = data.report;
  const href = `${base}/matcher/motstandare`;
  const venue = next?.venue === "home" ? t("home.opponent.home", "hemma") : next?.venue === "away" ? t("home.opponent.away", "borta") : null;
  return (
    <Card
      title={t("home.nextOpponent.title", "Nästa motståndare")}
      shortTitle={t("home.opponent.short", "Motståndare")}
      href={href}
      linkLabel={t("home.opponent.link", "Motståndare")}
      icon="match"
      compact={
        next ? (
          <TileValue value={next.playedOn ? shortDate(next.playedOn) : "–"} label="">
            <span className="truncate text-[11px] text-muted">{next.opponentName}</span>
          </TileValue>
        ) : (
          <TileEmpty>{t("home.opponent.tileNone", "Ingen match inlagd")}</TileEmpty>
        )
      }
    >
      {!next ? (
        <Empty info={t("home.opponent.none.info", "Matcherna läggs in under Säsong.")}>{t("home.opponent.none.short", "Ingen kommande match inlagd.")}</Empty>
      ) : (
        <>
          <div className="min-w-0">
            <div className="truncate text-lg font-semibold leading-tight">{next.opponentName}</div>
            <div className="text-[13px] text-muted">
              {[next.playedOn ? `${dayLabel(next.playedOn)}, ${shortDate(next.playedOn, today)}` : t("home.matchday.noDate", "datum ej satt"), venue]
                .filter(Boolean)
                .join(" · ")}
            </div>
          </div>
          {!report ? (
            <div className="flex flex-1 flex-col justify-center gap-2 rounded-xl border border-dashed border-border p-3 text-sm" data-testid="opponent-empty">
              <InfoLine
                className="font-medium"
                text={t("home.nextOpponent.noReport", "Ingen rapport om {team} än.").replace("{team}", next.opponentName)}
                info={t("home.nextOpponent.noReportHint", "När en scout eller analytiker har sett dem syns nyckelorden och bedömningen här.")}
              />
            </div>
          ) : (
            <div
              className="-mx-1 flex min-h-0 flex-1 flex-col gap-3 overflow-x-hidden overflow-y-auto overscroll-contain px-1 [scrollbar-width:thin] focus-visible:outline-2 focus-visible:outline-primary-ink"
              tabIndex={0}
              aria-label={t("home.nextOpponent.report", "Rapporten om {team}").replace("{team}", next.opponentName)}
            >
              <p className="text-xs text-muted">
                {[
                  `${t("home.nextOpponent.seen", "Sedd")} ${shortDate(report.playedOn, today)}`,
                  report.against ? `${t("home.nextOpponent.against", "mot")} ${report.against}` : null,
                  report.brief.formation,
                  report.live ? t("home.opponent.live", "Pågår") : null,
                  report.count > 1 ? t("home.nextOpponent.more", "{n} rapporter").replace("{n}", String(report.count)) : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <section aria-labelledby="home-opp-words">
                <h3 id="home-opp-words" className={heading}>
                  {t("home.nextOpponent.keyWords", "Nyckelord")}
                </h3>
                {report.brief.keyWords.length ? (
                  <ul className="mt-1 flex flex-wrap gap-1.5">
                    {report.brief.keyWords.map((w) => (
                      <li key={w} className="rounded-full bg-surface-muted px-2.5 py-1 text-sm font-medium">
                        {w}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-sm text-muted">{t("home.nextOpponent.noWords", "Inget markerat om laget.")}</p>
                )}
              </section>
              {report.brief.watch.length > 0 && (
                <section aria-labelledby="home-opp-watch">
                  <h3 id="home-opp-watch" className={heading}>
                    {t("home.nextOpponent.watch", "Se upp för")}
                  </h3>
                  <ul className="mt-1 flex flex-col gap-1">
                    {report.brief.watch.map((p) => (
                      <li key={p.shirt} className="flex items-center gap-2 text-sm">
                        <span className="num flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-muted text-xs font-bold">{p.shirt}</span>
                        <span className="min-w-0 flex-1 truncate">
                          {[p.isKey ? t("home.nextOpponent.key", "Nyckelspelare") : null, ...p.tags].filter(Boolean).join(", ")}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {(report.brief.assessment || report.brief.notes.length > 0) && (
                <section aria-labelledby="home-opp-assessment">
                  <h3 id="home-opp-assessment" className={heading}>
                    {t("home.nextOpponent.assessment", "Scoutens bedömning")}
                  </h3>
                  {report.brief.assessment ? (
                    <p className="mt-1 line-clamp-5 text-sm whitespace-pre-line">{report.brief.assessment}</p>
                  ) : (
                    <ul className="mt-1 flex flex-col gap-0.5 text-sm">
                      {report.brief.notes.map((n, i) => (
                        <li key={i} className="line-clamp-2">
                          {n}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}
            </div>
          )}
          <div className="mt-auto flex">
            <Link
              href={report ? `${href}/${report.id}` : `${href}/ny`}
              className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-xl bg-surface-muted px-3 text-sm font-semibold hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
            >
              {report ? t("home.nextOpponent.open", "Öppna rapporten") : t("home.opponent.start", "Starta liverapport")}
              <span aria-hidden="true">›</span>
            </Link>
          </div>
        </>
      )}
    </Card>
  );
}
