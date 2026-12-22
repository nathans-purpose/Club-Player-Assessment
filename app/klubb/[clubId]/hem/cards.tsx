import Link from "next/link";
import type { ReactNode } from "react";
import { ArcMeter } from "@/components/arc-meter";
import { MenuIcon } from "@/components/menu-icon";
import { Pitch, pitchPoint } from "@/components/pitch";
import { attributeT, scaleColor } from "@/lib/calc";
import { formatPercent, formatScore } from "@/lib/format";
import type { MatchSummary, Outcome, ScoutingSummary, TrainingSummary } from "@/lib/home/summary";
import { t } from "@/lib/i18n";
import type { MenuItem } from "@/lib/navigation/menu";
import type { Overview } from "@/lib/overview";
import { POSITION_LABELS } from "@/lib/positions";
import type { BlendedSpot } from "@/lib/tactics/phases";
import { HomeTile, TileValue } from "./tile";

// The cards on Hem. Each one is a few numbers and at most one small chart,
// with a link to the page that has the rest.

/** Which menu icon a card shows, from the page it links to. */
function iconFor(href: string): MenuItem {
  if (href.endsWith("/matcher")) return "match";
  if (href.endsWith("/fys")) return "training";
  if (href.endsWith("/scouting")) return "scouting";
  if (href.endsWith("/spelide") || href.endsWith("/sasong")) return "playingIdea";
  if (href.endsWith("/datahub")) return "datahub";
  return "squad";
}

function Card({
  title,
  href,
  shortTitle,
  linkLabel,
  icon,
  compact,
  children,
}: {
  title: string;
  shortTitle?: string;
  href: string;
  linkLabel: string;
  icon?: MenuItem;
  /** The key number a closed tile shows on a phone. */
  compact: ReactNode;
  children: ReactNode;
}) {
  return (
    <HomeTile
      title={title}
      shortTitle={shortTitle}
      href={href}
      linkLabel={linkLabel}
      icon={<MenuIcon item={icon ?? iconFor(href)} />}
      compact={compact}
      labels={{
        more: t("home.tile.more", "visa mer"),
        close: t("home.tile.close", "Stäng"),
      }}
    >
      {children}
    </HomeTile>
  );
}

/** What a closed tile says when there is nothing to show yet. */
function TileEmpty({ children }: { children: ReactNode }) {
  return <p className="text-xs leading-snug text-muted">{children}</p>;
}

function Big({ value, label, hint }: { value: ReactNode; label: string; hint?: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="num text-2xl leading-none">{value}</div>
      {/* No line break inside a range such as (1–10). */}
      <div className="mt-1 text-[13px] text-muted">{label.replaceAll("–", "–\u2060")}</div>
      {hint && <div className="text-[13px] text-muted">{hint}</div>}
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="flex flex-1 items-center rounded-xl bg-surface-muted p-3 text-sm text-muted">{children}</p>;
}

/** A thin horizontal bar, 0–1. */
function Bar({ share, color, label, thin }: { share: number; color: string; label?: string; thin?: boolean }) {
  return (
    <div className={`${thin ? "h-1.5" : "h-2.5"} w-full overflow-hidden rounded-full bg-surface-muted`} aria-hidden={label ? undefined : true}>
      <div className="h-full rounded-full" style={{ width: `${Math.round(Math.max(0, Math.min(1, share)) * 100)}%`, background: color }} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Trupp
// ---------------------------------------------------------------------------

export function SquadCard({ base, overview, hasSeason }: { base: string; overview: Overview | null; hasSeason: boolean }) {
  const title = t("home.squad.title", "Truppen");
  const link = t("home.squad.link", "Datahub");
  if (!overview) {
    return (
      <Card
        title={title}
        href={`${base}/spelare`}
        linkLabel={t("nav.menu.squad", "Trupp")}
        compact={<TileEmpty>{t("home.squad.tileEmpty", "Inga spelare än")}</TileEmpty>}
      >
        <Empty>
          {hasSeason
            ? t("home.squad.empty", "Inga spelare i truppen än.")
            : t("players.noSeason", "Laget har ingen aktiv säsong ännu.")}
        </Empty>
      </Card>
    );
  }
  const { kpis } = overview;
  const share = kpis.expected ? kpis.submitted / kpis.expected : 0;
  const rows = overview.categories
    .map((c) => ({ name: c.name, value: overview.radar.team[c.id] ?? null }))
    .filter((r): r is { name: string; value: number } => r.value !== null);
  return (
    <Card
      title={title}
      href={`${base}/datahub`}
      linkLabel={link}
      compact={
        <TileValue value={formatScore(kpis.teamAverage)} label={t("home.squad.tileAverage", "snitt")}>
          <div className="flex items-center gap-1.5">
            <Bar share={share} color="var(--primary)" thin />
            <span className="shrink-0 text-[11px] tabular-nums text-muted">
              {kpis.submitted}/{kpis.expected}
            </span>
          </div>
        </TileValue>
      }
    >
      <div className="grid grid-cols-[1fr_auto] items-center gap-3">
        <div className="grid grid-cols-2 gap-3">
          <Big value={formatScore(kpis.teamAverage)} label={t("home.squad.average", "Lagets snitt (1–10)")} />
          <Big
            value={kpis.players}
            label={t("home.squad.players", "spelare")}
            hint={
              kpis.disagreements > 0
                ? t("home.squad.disagree", "{n} att diskutera").replace("{n}", String(kpis.disagreements))
                : undefined
            }
          />
        </div>
        <ArcMeter
          share={share}
          value={`${kpis.submitted}/${kpis.expected}`}
          label={t("home.squad.submitted", "Inskickade bedömningar")}
          caption={formatPercent(share * 100)}
          size={124}
        />
      </div>
      {overview.waiting || rows.length === 0 ? (
        <Empty>{t("home.squad.waiting", "Bilden av laget visas när fler bedömningar är inskickade.")}</Empty>
      ) : (
        <ul className="flex flex-col gap-1.5" aria-label={t("home.squad.categories", "Lagets snitt per egenskap")}>
          {rows.map((r) => (
            <li key={r.name} className="grid grid-cols-[7.5rem_1fr_2.25rem] items-center gap-2 text-sm">
              <span className="truncate">{r.name}</span>
              <Bar share={r.value / 10} color={scaleColor(attributeT(r.value))} />
              <span className="text-right font-semibold tabular-nums">{formatScore(r.value)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Planen
// ---------------------------------------------------------------------------

export function PitchCard({ base, overview, shape }: { base: string; overview: Overview | null; shape?: BlendedSpot[] | null }) {
  const title = t("home.pitch.title", "Planen");
  const link = t("home.pitch.link", "Se planen");
  if (!overview || overview.waiting) {
    return (
      <Card
        title={title}
        href={`${base}/datahub`}
        linkLabel={link}
        compact={<TileEmpty>{t("home.pitch.tileWaiting", "Visas när fler är bedömda")}</TileEmpty>}
      >
        <Empty>{t("home.pitch.waiting", "Planen visas när fler bedömningar är inskickade.")}</Empty>
      </Card>
    );
  }
  // Like Datahub's default: everyone who can play a position counts.
  const thin = overview.facts.thinPositions;
  // With a formation (Taktik or Spelidé) the dots stand where the players do,
  // halfway between their place with and without the ball (Sammanlagt).
  // Without one, every marked position at its usual place.
  const coverage = new Map(overview.pitch.map((s) => [s.code as string, s.coverage]));
  const spots = (
    shape?.length
      ? shape.map((s) => {
          // Every player gets a dot. A position the club doesn't count (Inställningar ›
          // Positioner) borrows the other phase's, else it is drawn without a colour.
          const code = s.codes.find((c) => coverage.has(c));
          return { key: s.key, code: code ?? s.codes[0]!, title: s.label, t: code ? coverage.get(code)!.t : null, x: s.x, y: s.y };
        })
      : overview.pitch.map((s) => ({ key: s.code, code: s.code as string, title: POSITION_LABELS[s.code], t: s.coverage.t as number | null, ...pitchPoint(s.code) }))
  ).map((s) => ({ ...s, style: { left: `${s.x}%`, top: `${s.y}%`, transform: "translate(-50%, -50%)" } as const }));
  const flat = (s: { x: number; y: number }) => ({ left: `${100 - s.y}%`, top: `${s.x}%`, transform: "translate(-50%, -50%)" }) as const;
  return (
    <Card
      title={title}
      href={`${base}/datahub`}
      linkLabel={link}
      compact={
        // Only a small pitch with a dot per position: the place says which position it is.
        <div aria-hidden="true">
          <Pitch label="" orientation="horizontal" className="w-full max-w-40">
            {spots.map((s) => (
              <span
                key={s.key}
                className="absolute size-2.5 rounded-full ring-1 ring-white/70"
                style={{ ...flat(s), background: s.t === null ? "var(--surface-muted)" : scaleColor(s.t) }}
              />
            ))}
          </Pitch>
        </div>
      }
    >
      <div className="flex flex-1 items-center gap-4">
        <div className="w-36 shrink-0 [&>div]:max-w-none">
          <Pitch label={t("home.pitch.label", "Hur väl varje position är besatt")}>
            {spots.map((s) => (
              <span
                key={s.key}
                data-spot={s.code}
                className="absolute flex h-5 min-w-7 items-center justify-center rounded-full px-1 text-[10px] font-bold text-on-scale shadow"
                style={{ ...s.style, background: s.t === null ? "var(--surface-muted)" : scaleColor(s.t) }}
                title={s.title}
              >
                {s.code}
              </span>
            ))}
          </Pitch>
        </div>
        <div className="flex min-w-0 flex-col gap-2 text-sm">
          {thin.length === 0 ? (
            <p>{t("home.pitch.allGood", "Alla positioner har så många bra alternativ som ni vill.")}</p>
          ) : (
            <>
              <p className="font-semibold">{t("home.pitch.thin", "Tunt besatta positioner")}</p>
              <ul className="flex flex-col gap-1">
                {thin.slice(0, 4).map((p) => (
                  <li key={p.code} className="flex justify-between gap-2">
                    <span className="truncate">{POSITION_LABELS[p.code]}</span>
                    <span className="shrink-0 tabular-nums text-muted">
                      {t("home.pitch.of", "{n} av {target}")
                        .replace("{n}", String(p.strongCount))
                        .replace("{target}", String(p.target))}
                    </span>
                  </li>
                ))}
              </ul>
              {thin.length > 4 && (
                <p className="text-muted">{t("home.pitch.more", "och {n} till").replace("{n}", String(thin.length - 4))}</p>
              )}
            </>
          )}
          <Legend
            items={[
              { color: scaleColor(0), label: t("home.pitch.low", "Saknas") },
              { color: scaleColor(1), label: t("home.pitch.high", "Väl besatt") },
            ]}
          />
        </div>
      </div>
    </Card>
  );
}

function Legend({ items }: { items: { color: string; label: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full" style={{ background: i.color }} aria-hidden="true" />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// Match
// ---------------------------------------------------------------------------

const OUTCOME_LETTER: Record<Outcome, string> = { win: "V", draw: "O", loss: "F" };
const OUTCOME_CLASS: Record<Outcome, string> = {
  win: "bg-primary text-on-primary",
  draw: "bg-surface-muted text-foreground",
  loss: "bg-danger text-white",
};
const OUTCOME_FILL: Record<Outcome, string> = { win: "var(--primary)", draw: "var(--muted)", loss: "var(--danger)" };

export function MatchCard({ base, summary }: { base: string; summary: MatchSummary | null }) {
  const title = t("home.match.title", "Matcher");
  const link = t("nav.menu.match", "Match");
  if (!summary || summary.played === 0) {
    return (
      <Card
        title={title}
        href={`${base}/matcher`}
        linkLabel={link}
        compact={<TileEmpty>{t("home.match.tileEmpty", "Inga matcher än")}</TileEmpty>}
      >
        <Empty>{t("home.match.empty", "Inga spelade matcher än. Matcherna läggs in under Säsong.")}</Empty>
        {summary?.next && <NextMatch next={summary.next} />}
      </Card>
    );
  }
  const outcomeName: Record<Outcome, string> = {
    win: t("home.match.win", "vinst"),
    draw: t("home.match.draw", "oavgjord"),
    loss: t("home.match.loss", "förlust"),
  };
  return (
    <Card
      title={title}
      href={`${base}/matcher`}
      linkLabel={link}
      compact={
        <TileValue value={summary.points} label={t("home.match.tilePoints", "poäng")}>
          <ol className="flex gap-0.5" aria-hidden="true">
            {summary.form.map((o, i) => (
              <li key={i} className={`flex size-4 items-center justify-center rounded-[4px] text-[9px] font-bold ${OUTCOME_CLASS[o]}`}>
                {OUTCOME_LETTER[o]}
              </li>
            ))}
          </ol>
        </TileValue>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Big
          value={summary.points}
          label={t("home.match.points", "poäng på {n} matcher").replace("{n}", String(summary.played))}
          hint={`${summary.wins} V · ${summary.draws} O · ${summary.losses} F`}
        />
        <Big
          value={`${summary.goalsFor}–${summary.goalsAgainst}`}
          label={t("home.match.goals", "gjorda–insläppta mål")}
        />
      </div>
      <div className="flex items-center gap-2">
        <span className="text-sm text-muted">{t("home.match.form", "Form")}</span>
        <ol className="flex gap-1" aria-label={t("home.match.formLabel", "De senaste matcherna, äldst först")}>
          {summary.form.map((o, i) => (
            <li
              key={i}
              className={`flex size-6 items-center justify-center rounded text-xs font-bold ${OUTCOME_CLASS[o]}`}
              title={outcomeName[o]}
            >
              <span aria-hidden="true">{OUTCOME_LETTER[o]}</span>
              <span className="sr-only">{outcomeName[o]}</span>
            </li>
          ))}
        </ol>
      </div>
      <GoalDifferenceChart summary={summary} label={t("home.match.chart", "Målskillnad match för match")} />
      {summary.next && <NextMatch next={summary.next} />}
    </Card>
  );
}

function NextMatch({ next }: { next: { opponent: string; playedOn: string | null } }) {
  return (
    <p className="text-sm">
      <span className="text-muted">{t("home.match.next", "Nästa")}: </span>
      <span className="font-semibold">{next.opponent}</span>
      {next.playedOn && <span className="text-muted"> · {formatDate(next.playedOn)}</span>}
    </p>
  );
}

const dateFormat = new Intl.DateTimeFormat("sv-SE", { day: "numeric", month: "short", timeZone: "UTC" });
function formatDate(iso: string): string {
  return dateFormat.format(new Date(`${iso}T00:00:00Z`));
}

/** One bar per played match: up for a win, down for a loss, a dot for a draw. */
function GoalDifferenceChart({ summary, label }: { summary: MatchSummary; label: string }) {
  const results = summary.results;
  const max = Math.max(2, ...results.map((r) => Math.abs(r.goalsFor - r.goalsAgainst)));
  const width = 300;
  const height = 64;
  const mid = height / 2;
  const step = width / Math.max(results.length, 1);
  const barWidth = Math.min(18, step * 0.7);
  return (
    <div>
      <p className="mb-1 text-xs text-muted">{label}</p>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-16 w-full" role="img" aria-label={label} preserveAspectRatio="none">
        <line x1="0" x2={width} y1={mid} y2={mid} stroke="var(--border)" strokeWidth="1" />
        {results.map((r, i) => {
          const diff = r.goalsFor - r.goalsAgainst;
          const h = diff === 0 ? 3 : (Math.abs(diff) / max) * (mid - 2);
          const x = i * step + (step - barWidth) / 2;
          return (
            <rect
              key={i}
              x={x}
              y={diff >= 0 ? mid - h + (diff === 0 ? 1.5 : 0) : mid}
              width={barWidth}
              height={h}
              rx="2"
              fill={OUTCOME_FILL[r.outcome]}
            >
              <title>{`${r.opponent} ${r.goalsFor}–${r.goalsAgainst}`}</title>
            </rect>
          );
        })}
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Träning
// ---------------------------------------------------------------------------

export function TrainingCard({ base, summary }: { base: string; summary: TrainingSummary | null }) {
  const title = t("home.training.title", "Träning och tillgänglighet");
  const link = t("nav.menu.training", "Träning");
  const total = summary ? summary.available + summary.limited + summary.unavailable : 0;
  const availability = summary && total > 0 && (
    <div>
      <div className="mb-1 flex h-3 w-full overflow-hidden rounded-full bg-surface-muted" aria-hidden="true">
        <div style={{ width: `${(summary.available / total) * 100}%`, background: "var(--scale-high)" }} />
        <div style={{ width: `${(summary.limited / total) * 100}%`, background: "var(--scale-mid)" }} />
        <div style={{ width: `${(summary.unavailable / total) * 100}%`, background: "var(--scale-low)" }} />
      </div>
      <Legend
        items={[
          { color: "var(--scale-high)", label: `${summary.available} ${t("home.training.available", "spelbara")}` },
          { color: "var(--scale-mid)", label: `${summary.limited} ${t("home.training.limited", "begränsade")}` },
          { color: "var(--scale-low)", label: `${summary.unavailable} ${t("home.training.unavailable", "ej spelbara")}` },
        ]}
      />
    </div>
  );
  const availabilityBar = summary && total > 0 && (
    <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-surface-muted" aria-hidden="true">
      <div style={{ width: `${(summary.available / total) * 100}%`, background: "var(--scale-high)" }} />
      <div style={{ width: `${(summary.limited / total) * 100}%`, background: "var(--scale-mid)" }} />
      <div style={{ width: `${(summary.unavailable / total) * 100}%`, background: "var(--scale-low)" }} />
    </div>
  );
  const availableLabel = t("home.training.tileAvailable", "spelbara");
  if (!summary || summary.sessions.length === 0) {
    return (
      <Card
        title={title}
        shortTitle={t("nav.menu.training", "Träning")}
        href={`${base}/fys`}
        linkLabel={link}
        compact={
          summary && total > 0 ? (
            <TileValue value={summary.available} label={availableLabel}>
              {availabilityBar}
            </TileValue>
          ) : (
            <TileEmpty>{t("home.training.tileEmpty", "Ingen träning än")}</TileEmpty>
          )
        }
      >
        <Empty>{t("home.training.empty", "Ingen träning registrerad än. Närvaron fylls i under Träning.")}</Empty>
        {availability}
      </Card>
    );
  }
  const label = t("home.training.chart", "Närvaro de senaste {n} passen").replace("{n}", String(summary.sessions.length));
  return (
    <Card
      title={title}
      shortTitle={t("nav.menu.training", "Träning")}
      href={`${base}/fys`}
      linkLabel={link}
      compact={
        <TileValue
          value={formatPercent(summary.attendance === null ? null : summary.attendance * 100)}
          label={t("home.training.tileAttendance", "närvaro")}
        >
          {availabilityBar}
          {total > 0 && (
            <span className="text-[11px] text-muted">
              {summary.available} {availableLabel}
            </span>
          )}
        </TileValue>
      }
    >
      <Big value={formatPercent(summary.attendance === null ? null : summary.attendance * 100)} label={t("home.training.attendance", "träningsnärvaro")} />
      <div>
        <p className="mb-1 text-xs text-muted">{label}</p>
        <svg viewBox="0 0 300 64" className="h-16 w-full" role="img" aria-label={label} preserveAspectRatio="none">
          {summary.sessions.map((s, i) => {
            const step = 300 / summary.sessions.length;
            const w = Math.min(22, step * 0.7);
            const h = Math.max(2, s.share * 62);
            return (
              <rect key={s.heldOn + i} x={i * step + (step - w) / 2} y={64 - h} width={w} height={h} rx="2" fill={scaleColor((s.share - 0.5) / 0.5)}>
                <title>{`${formatDate(s.heldOn)}: ${Math.round(s.share * 100)} %`}</title>
              </rect>
            );
          })}
        </svg>
      </div>
      {availability}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Scouting
// ---------------------------------------------------------------------------

export function ScoutingCard({ base, summary }: { base: string; summary: ScoutingSummary }) {
  const title = t("home.scouting.title", "Scouting");
  const link = t("home.scouting.link", "Scoutingtavlan");
  const rows = [
    { label: t("scouting.status.found", "Upptäckt"), value: summary.found },
    { label: t("scouting.status.watching", "Bevakas"), value: summary.watching },
    { label: t("scouting.status.target", "Aktuell för värvning"), value: summary.target },
  ];
  const total = rows.reduce((s, r) => s + r.value, 0);
  return (
    <Card
      title={title}
      href={`${base}/scouting`}
      linkLabel={link}
      compact={
        total === 0 ? (
          <TileEmpty>{t("home.scouting.tileEmpty", "Ingen scoutad än")}</TileEmpty>
        ) : (
          <TileValue value={total} label={t("home.scouting.tileTotal", "på tavlan")}>
            <span className="text-[11px] text-muted">
              {t("home.scouting.tileTarget", "Aktuella: {n}").replace("{n}", String(summary.target))}
            </span>
          </TileValue>
        )
      }
    >
      {total === 0 ? (
        <Empty>{t("home.scouting.empty", "Inga spelare scoutade än.")}</Empty>
      ) : (
        <>
          <Big value={total} label={t("home.scouting.total", "spelare på tavlan")} />
          <ul className="flex flex-col gap-1.5">
            {rows.map((r) => (
              <li key={r.label} className="grid grid-cols-[9.5rem_1fr_1.75rem] items-center gap-2 text-sm">
                <span className="truncate">{r.label}</span>
                <Bar share={r.value / Math.max(...rows.map((x) => x.value), 1)} color="var(--primary)" />
                <span className="text-right font-semibold tabular-nums">{r.value}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Klubben: Spelidé and Säsong
// ---------------------------------------------------------------------------

export function ClubCard({
  base,
  parts,
  hasProfile,
  showIdea,
  showSeason,
}: {
  base: string;
  parts: { label: string; answered: number; total: number }[];
  hasProfile: boolean;
  showIdea: boolean;
  showSeason: boolean;
}) {
  const title = t("home.club.title", "Klubben");
  const answered = parts.reduce((s, p) => s + p.answered, 0);
  const total = parts.reduce((s, p) => s + p.total, 0);
  return (
    <Card
      title={title}
      href={showIdea ? `${base}/spelide` : `${base}/sasong`}
      linkLabel={showIdea ? t("nav.menu.playingIdea", "Spelidé") : t("nav.menu.season", "Säsong")}
      compact={
        showIdea ? (
          <TileValue
            value={formatPercent(total ? (answered / total) * 100 : null)}
            label={t("home.club.tileIdea", "spelidé")}
          >
            <span className="text-[11px] text-muted">
              {t("home.club.profile", "kravprofil")}: {hasProfile ? t("home.club.yes", "Klar") : t("home.club.no", "Saknas")}
            </span>
          </TileValue>
        ) : (
          <TileEmpty>{t("home.club.tileSeason", "Utvärdering och planering")}</TileEmpty>
        )
      }
    >
      {showIdea && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Big
              value={formatPercent(total ? (answered / total) * 100 : null)}
              label={t("home.club.idea", "av spelidén ifylld")}
            />
            <Big
              value={hasProfile ? t("home.club.yes", "Klar") : t("home.club.no", "Saknas")}
              label={t("home.club.profile", "kravprofil")}
            />
          </div>
          <ul className="flex flex-col gap-1.5" aria-label={t("home.club.parts", "Spelidén del för del")}>
            {parts.map((p) => (
              <li key={p.label} className="grid grid-cols-[7.5rem_1fr_2.75rem] items-center gap-2 text-sm">
                <span className="truncate">{p.label}</span>
                <Bar share={p.total ? p.answered / p.total : 0} color="var(--primary)" />
                <span className="text-right tabular-nums text-muted">
                  {p.answered}/{p.total}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {showSeason && (
        <Link href={`${base}/sasong`} className="-my-2 inline-flex min-h-11 items-center text-[13px] font-medium text-primary-ink hover:underline">
          {t("home.club.season", "Säsongens utvärdering och planering")}
        </Link>
      )}
    </Card>
  );
}
