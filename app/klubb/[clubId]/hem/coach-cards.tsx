import Link from "next/link";
import { shortDate } from "@/lib/board/model";
import type { CoachHome } from "@/lib/home/coach-data";
import { InfoLine } from "@/components/info-tip";
import { t } from "@/lib/i18n";
import { ABSENCE_LABELS } from "@/lib/staff-tabs/absences";
import { dayLabel } from "@/lib/marketing/model";
import { AvailabilityChips } from "./availability-chips";
import { Card, Empty, TileEmpty } from "./cards";

// The head coach's own cards on Hem (TJ, 2026-12-25): what the medical staff
// and the scouts have reported, gathered for the next match. Tillgänglighet
// (TJ, 2026-12-26) names every player in green, yellow or red; a red name
// says why only for a holiday, studies, work or the like, never an injury.

const heading = "text-xs font-semibold uppercase tracking-wide text-muted";

export function AwayCard({
  base,
  clubId,
  data,
  today,
  canMedical = false,
  canAbsence = false,
}: {
  base: string;
  clubId: string;
  data: CoachHome;
  today: string;
  /** May set Osäker/Borta as the medical status (admins, the medical role). */
  canMedical?: boolean;
  /** May record a holiday, studies … (admins, coaches, the sporting director). */
  canAbsence?: boolean;
}) {
  const players = data.players;
  const away = players.filter((p) => p.status === "unavailable");
  const doubtful = players.filter((p) => p.status === "limited");
  const ready = players.filter((p) => p.status === "available");
  const date = (d: string) => shortDate(d, today);
  // What a red or yellow name says: why (only for a holiday, studies and the
  // like; an injury's cause stays with the medical staff) and until when.
  const detail = (p: CoachHome["players"][number]) => {
    if (p.reason) {
      const label = ABSENCE_LABELS[p.reason];
      return p.until ? t("home.availability.reasonUntil", "{reason} till {date}").replace("{reason}", label).replace("{date}", date(p.until)) : label;
    }
    if (p.until) return t("home.away.back", "tillbaka ca {date}").replace("{date}", date(p.until));
    return p.status === "unavailable" ? t("home.away.unknown", "okänt datum") : null;
  };
  return (
    <Card
      title={t("home.away.title", "Tillgänglighet")}
      href={`${base}/fys/tillganglighet`}
      linkLabel={t("home.away.link", "Tillgänglighet")}
      // TJ, 2026-12-27: Tillgänglighet keeps its corner link; the rest of Hem opens on a press anywhere.
      whole={false}
      icon="training"
      compactFill
      compact={
        players.length ? (
          // The phone (TJ, 2026-12-30): every name, first name and an initial, red first; scrolls inside the tile.
          <div className="flex min-h-0 flex-1 flex-col gap-1">
            <p className="flex gap-2 text-[11px] text-muted tabular-nums">
              <span><span className="mr-0.5 inline-block size-1.5 rounded-full bg-scale-high align-middle" aria-hidden="true" />{ready.length}</span>
              <span><span className="mr-0.5 inline-block size-1.5 rounded-full bg-scale-mid align-middle" aria-hidden="true" />{doubtful.length}</span>
              <span><span className="mr-0.5 inline-block size-1.5 rounded-full bg-scale-low align-middle" aria-hidden="true" />{away.length}</span>
            </p>
            <ul className="relative z-[2] -mx-0.5 flex min-h-0 flex-1 flex-wrap content-start gap-1 overflow-y-auto overscroll-contain px-0.5 [scrollbar-width:none]">
              {[...away, ...doubtful, ...ready].map((p) => (
                <li
                  key={p.id}
                  className={`flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] leading-tight ${
                    p.status === "unavailable" ? "bg-scale-low/20" : p.status === "limited" ? "bg-scale-mid/25" : "bg-scale-high/15"
                  }`}
                >
                  <span
                    className={`size-1.5 shrink-0 rounded-full ${p.status === "unavailable" ? "bg-scale-low" : p.status === "limited" ? "bg-scale-mid" : "bg-scale-high"}`}
                    aria-hidden="true"
                  />
                  {initialName(p.name)}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <TileEmpty>{t("home.away.tileEmpty", "Inga spelare")}</TileEmpty>
        )
      }
    >
      <p className="flex flex-wrap gap-x-3 text-[13px] text-muted" aria-label={t("home.away.summary", "Sammanfattning")}>
        <span>
          <span className="mr-1 inline-block size-2 rounded-full bg-scale-high" aria-hidden="true" />
          {t("home.away.ready", "{n} spelbara").replace("{n}", String(ready.length))}
        </span>
        <span>
          <span className="mr-1 inline-block size-2 rounded-full bg-scale-mid" aria-hidden="true" />
          {t("home.away.doubtfulCount", "{n} osäkra").replace("{n}", String(doubtful.length))}
        </span>
        <span>
          <span className="mr-1 inline-block size-2 rounded-full bg-scale-low" aria-hidden="true" />
          {t("home.away.awayCount", "{n} borta").replace("{n}", String(away.length))}
        </span>
      </p>
      {players.length === 0 ? (
        <Empty>{t("home.away.empty", "Inga spelare i truppen än.")}</Empty>
      ) : (
        <div
          className="-mx-1 min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-1 [scrollbar-width:thin] focus-visible:outline-2 focus-visible:outline-primary-ink"
          tabIndex={0}
          aria-label={t("home.away.title", "Tillgänglighet")}
        >
          <AvailabilityChips
            clubId={clubId}
            base={base}
            players={players}
            notes={data.notes}
            canMedical={canMedical}
            canAbsence={canAbsence}
            detail={Object.fromEntries(players.map((p) => [p.id, detail(p)]))}
            coming={Object.fromEntries(
              players.map((p) => [
                p.id,
                p.coming
                  ? t("home.availability.coming", "{reason} från {date}")
                      .replace("{reason}", ABSENCE_LABELS[p.coming.reason].toLowerCase())
                      .replace("{date}", date(p.coming.fromOn))
                  : null,
              ]),
            )}
          />
        </div>
      )}
    </Card>
  );
}


export function NextOpponentCard({ base, data, today }: { base: string; data: CoachHome; today: string }) {
  const next = data.next;
  const then = data.then;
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
      compactFill
      compact={
        next ? (
          // The phone (TJ, 2026-12-30): who, when, the key words and the numbers to watch.
          <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-hidden">
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold leading-tight">{next.opponentName}</div>
              <div className="truncate text-[11px] text-muted">
                {[next.playedOn ? dayLabel(next.playedOn) : null, venue].filter(Boolean).join(" · ")}
              </div>
            </div>
            {report ? (
              <>
                {report.brief.keyWords.length > 0 && (
                  <ul className="flex flex-wrap gap-1">
                    {report.brief.keyWords.slice(0, 3).map((w) => (
                      <li key={w} className="max-w-full truncate rounded-full bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium leading-tight">
                        {w}
                      </li>
                    ))}
                  </ul>
                )}
                {report.brief.watch.length > 0 && (
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] text-muted">{t("home.opponent.watchShort", "Se upp")}</span>
                    {report.brief.watch.slice(0, 4).map((p) => (
                      <span
                        key={p.shirt}
                        className={`num flex size-5 items-center justify-center rounded-full text-[10px] font-bold ${p.isKey ? "bg-danger text-white" : "bg-surface-muted"}`}
                      >
                        {p.shirt}
                      </span>
                    ))}
                  </div>
                )}
                {report.brief.assessment && <p className="line-clamp-3 text-[11px] leading-snug text-muted">{report.brief.assessment}</p>}
              </>
            ) : (
              <p className="text-[11px] text-muted">{t("home.opponent.tileNoReport", "Ingen rapport än")}</p>
            )}
            {then && (
              <p className="mt-auto truncate text-[11px] text-muted" data-testid="opponent-then">
                {t("home.nextOpponent.then", "Sedan")}: <span className="font-medium text-foreground">{then.opponentName}</span>
                {then.playedOn ? ` · ${dayLabel(then.playedOn)}` : ""}
              </p>
            )}
          </div>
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
          <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-2">
            {then && (
              // Two matches close together: the one after is named too, so both can be prepared.
              <p className="order-2 min-w-0 flex-1 truncate text-right text-[13px] text-muted" data-testid="opponent-then">
                {t("home.nextOpponent.then", "Sedan")}: <span className="font-semibold text-foreground">{then.opponentName}</span>
                {then.playedOn
                  ? ` · ${dayLabel(then.playedOn)}${then.venue === "home" ? ` · ${t("home.opponent.home", "hemma")}` : then.venue === "away" ? ` · ${t("home.opponent.away", "borta")}` : ""}`
                  : ""}
              </p>
            )}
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

/** "Isak Lund" → "Isak L.": short enough for the phone's tile (TJ, 2026-12-30). */
function initialName(full: string): string {
  const parts = full.trim().split(/\s+/);
  if (parts.length < 2) return full.trim();
  return `${parts[0]} ${parts[parts.length - 1]![0]}.`;
}
