import Link from "next/link";
import type { ReactNode } from "react";
import { ArcMeter } from "@/components/arc-meter";
import { InfoTip } from "@/components/info-tip";
import { MenuIcon } from "@/components/menu-icon";
import { Pitch, pitchPoint } from "@/components/pitch";
import { attributeT, COVERAGE_COLORS, coverageStatus, SCALE_COLORS, scaleColor, type CoverageStatus } from "@/lib/calc";
import { formatPercent, formatScore } from "@/lib/format";
import type { MatchSummary, Outcome, ScoutingSummary, TrainingSummary } from "@/lib/home/summary";
import { t } from "@/lib/i18n";
import type { MenuItem } from "@/lib/navigation/menu";
import type { Overview } from "@/lib/overview";
import { POSITION_LABELS, POSITION_LEVEL_LABELS, type PositionLevel } from "@/lib/positions";
import { POSITION_GROUP_LABELS } from "@/lib/playing-idea/attributes";
import type { PositionGroup } from "@/lib/playing-idea/attributes";
import type { BlendedSpot } from "@/lib/tactics/phases";
import { Peek } from "@/components/peek";
import { HomeTile } from "./tile";
import { Mini, MiniBar, MiniHead, MiniList, MiniRow } from "./mini";

// The cards on Hem. Each one is a few numbers and at most one small chart,
// with a link to the page that has the rest.

/** Which menu icon a card shows, from the page it links to. */
function iconFor(href: string): MenuItem {
  if (href.includes("/styrelse")) return "board";
  if (href.endsWith("/ekonomi")) return "finance";
  if (href.endsWith("/matcher")) return "match";
  if (href.endsWith("/fys")) return "training";
  if (href.endsWith("/scouting")) return "scouting";
  if (href.endsWith("/spelide") || href.endsWith("/sasong")) return "playingIdea";
  if (href.endsWith("/datahub")) return "datahub";
  return "squad";
}

export function Card({
  title,
  href,
  shortTitle,
  linkLabel,
  icon,
  compact,
  bare,
  whole,
  compactFill = true,
  children,
}: {
  title: string;
  compactFill?: boolean;
  bare?: boolean;
  /** false: only the corner link opens the page (Tillgänglighet). */
  whole?: boolean;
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
      bare={bare}
      whole={whole}
      compactFill={compactFill}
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
export function TileEmpty({ children }: { children: ReactNode }) {
  return <p className="my-auto text-xs leading-snug text-muted">{children}</p>;
}

export function Big({ value, label, hint }: { value: ReactNode; label: string; hint?: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="num text-2xl leading-none">{value}</div>
      {/* No line break inside a range such as (1–10). */}
      <div className="mt-1 text-[13px] text-muted">{label.replaceAll("–", "–\u2060")}</div>
      {hint && <div className="text-[13px] text-muted">{hint}</div>}
    </div>
  );
}

export function Empty({ children, info }: { children: ReactNode; info?: ReactNode }) {
  if (!info) return <p className="flex flex-1 items-center rounded-xl bg-surface-muted p-3 text-sm text-muted">{children}</p>;
  // The short state shows; how it fills up sits behind a faded "i".
  return (
    <div className="flex flex-1 items-center gap-2 rounded-xl bg-surface-muted p-3 text-sm text-muted">
      <p>{children}</p>
      <InfoTip label={t("common.explain", "Förklaring")}>{info}</InfoTip>
    </div>
  );
}

/** A thin horizontal bar, 0–1. */
function Bar({ share, color, label, thin }: { share: number; color: string; label?: string; thin?: boolean }) {
  return (
    <div className={`${thin ? "h-1.5" : "h-2.5"} w-full overflow-hidden rounded-full bg-surface-muted`} aria-hidden={label ? undefined : true}>
      <div className="h-full rounded-full" style={{ width: `${Math.round(Math.max(0, Math.min(1, share)) * 100)}%`, background: color }} />
    </div>
  );
}

/** "Stäng" on the small windows that open from a card. */
function closeLabel(): string {
  return t("home.tile.close", "Stäng");
}

/** "visa mer" after a part's own name, for screen readers. */
function more(what: string): string {
  return `${what}: ${t("home.peek.more", "visa mer")}`;
}

/** The button at the bottom of a small window, to the page with everything. */
function PeekButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-3 text-sm font-semibold text-on-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
    >
      {children}
      <span aria-hidden="true">&nbsp;›</span>
    </Link>
  );
}

/** A short list of people in a small window, each a link with an optional value at the end. */
function PeopleList({
  heading,
  people,
  empty,
}: {
  heading: string;
  people: { key: string; name: string; href?: string; value?: ReactNode; valueColor?: string }[];
  empty?: string;
}) {
  return (
    <div>
      <p className="mb-1 text-xs font-medium text-muted">{heading}</p>
      {people.length === 0 ? (
        <p className="text-sm text-muted">{empty ?? "–"}</p>
      ) : (
        <ul className="flex flex-col">
          {people.map((p) => (
            <li key={p.key}>
              {p.href ? (
                <Link
                  href={p.href}
                  className="-mx-2 flex min-h-9 items-center justify-between gap-2 rounded-lg px-2 text-sm hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
                >
                  <span className="truncate">{p.name}</span>
                  {p.value !== undefined && <PersonValue value={p.value} color={p.valueColor} />}
                </Link>
              ) : (
                <span className="flex min-h-8 items-center justify-between gap-2 text-sm">
                  <span className="truncate">{p.name}</span>
                  {p.value !== undefined && <PersonValue value={p.value} color={p.valueColor} />}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PersonValue({ value, color }: { value: ReactNode; color?: string }) {
  return color ? (
    <span className="shrink-0 rounded-md px-1.5 text-xs font-semibold tabular-nums text-on-scale" style={{ background: color }}>
      {value}
    </span>
  ) : (
    <span className="shrink-0 text-xs tabular-nums text-muted">{value}</span>
  );
}

// ---------------------------------------------------------------------------
// Trupp
// ---------------------------------------------------------------------------

export function SquadCard({
  base,
  overview,
  hasSeason,
  toSquad = false,
}: {
  base: string;
  overview: Overview | null;
  hasSeason: boolean;
  /** Open Trupp instead of Datahub: when Datahub has a card of its own on Hem (the sporting director's). */
  toSquad?: boolean;
}) {
  const title = t("home.squad.title", "Truppen");
  const link = toSquad ? t("nav.menu.squad", "Trupp") : t("home.squad.link", "Datahub");
  const squadHref = toSquad ? `${base}/trupp` : `${base}/datahub`;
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
    .map((c) => ({ id: c.id, name: c.name, value: overview.radar.team[c.id] ?? null }))
    .filter((r): r is { id: string; name: string; value: number } => r.value !== null);
  return (
    <Card
      title={title}
      href={squadHref}
      linkLabel={link}
      compact={
        <Mini>
          <MiniHead value={formatScore(kpis.teamAverage)} label={`${t("home.squad.tileAverage", "snitt")} · ${kpis.submitted}/${kpis.expected} ${t("home.squad.tileSent", "inskickade")}`} />
          <MiniList label={t("home.squad.categories", "Lagets snitt per egenskap")}>
            {rows.map((r) => (
              <li key={r.id} className="grid shrink-0 grid-cols-[minmax(0,4.5rem)_1fr_1.5rem] items-center gap-1.5 py-0.5 text-[11px] leading-tight">
                <span className="truncate">{r.name}</span>
                <Bar share={r.value / 10} color={scaleColor(attributeT(r.value))} thin />
                <span className="num text-right text-[10px] font-semibold">{formatScore(r.value)}</span>
              </li>
            ))}
          </MiniList>
        </Mini>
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
        {/* To the list of players, where the ones still to assess are. */}
        <Link
          href={`${base}/spelare`}
          aria-label={`${t("home.squad.submitted", "Inskickade bedömningar")} ${kpis.submitted}/${kpis.expected}: ${t("home.squad.toAssess", "till Bedöm spelare")}`}
          className="peek !w-auto px-1"
          data-tip={t("home.squad.assessTip", "Bedöm spelare")}
        >
          <span className="peek-dot block">
            <ArcMeter
              share={share}
              value={`${kpis.submitted}/${kpis.expected}`}
              label={t("home.squad.submitted", "Inskickade bedömningar")}
              caption={formatPercent(share * 100)}
              size={124}
            />
          </span>
        </Link>
      </div>
      {overview.waiting || rows.length === 0 ? (
        <Empty>{t("home.squad.waiting", "Bilden av laget visas när fler bedömningar är inskickade.")}</Empty>
      ) : (
        <ul className="-mx-1.5 flex flex-col gap-0.5" aria-label={t("home.squad.categories", "Lagets snitt per egenskap")}>
          {rows.map((r) => (
            <li key={r.id}>
              <Peek
                label={more(`${r.name} ${formatScore(r.value)}`)}
                closeLabel={closeLabel()}
                title={
                  <span className="flex items-baseline gap-2">
                    {r.name}
                    <span className="num text-lg">{formatScore(r.value)}</span>
                    <span className="text-xs font-normal text-muted">{t("home.squad.teamAverage", "lagets snitt")}</span>
                  </span>
                }
                detail={<CategoryDetail base={base} overview={overview} categoryId={r.id} />}
                className="grid grid-cols-[7.5rem_1fr_2.25rem] items-center gap-2 px-1.5 py-0.5 text-sm"
              >
                <span className="truncate">{r.name}</span>
                <span className="peek-bar block">
                  <Bar share={r.value / 10} color={scaleColor(attributeT(r.value))} />
                </span>
                <span className="text-right font-semibold tabular-nums">{formatScore(r.value)}</span>
              </Peek>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** One attribute in a small window: who is best and who is lowest in the squad. */
function CategoryDetail({ base, overview, categoryId }: { base: string; overview: Overview; categoryId: string }) {
  const rated = overview.players
    .map((p) => ({ p, value: p.categoryAverages[categoryId] ?? null }))
    .filter((x): x is { p: Overview["players"][number]; value: number } => x.value !== null)
    .sort((a, b) => b.value - a.value);
  const row = ({ p, value }: (typeof rated)[number]) => ({
    key: p.id,
    name: `${p.shirtNumber ? `${p.shirtNumber} ` : ""}${p.fullName}`,
    href: `${base}/spelare/${p.id}/samlad`,
    value: formatScore(value),
    valueColor: scaleColor(attributeT(value)),
  });
  const shown = Math.min(3, Math.floor(rated.length / 2));
  return (
    <>
      <p className="text-sm text-muted">
        {t("home.squad.ratedOf", "{n} av {total} spelare har ett betyg här.")
          .replace("{n}", String(rated.length))
          .replace("{total}", String(overview.players.length))}
      </p>
      {rated.length === 0 ? null : shown === 0 ? (
        <PeopleList heading={t("home.squad.rated", "Bedömda")} people={rated.map(row)} />
      ) : (
        <div className="grid grid-cols-2 gap-4">
          <PeopleList heading={t("home.squad.best", "Bäst")} people={rated.slice(0, shown).map(row)} />
          <PeopleList heading={t("home.squad.lowest", "Lägst")} people={rated.slice(-shown).reverse().map(row)} />
        </div>
      )}
      <PeekButton href={`${base}/datahub?flik=data`}>{t("home.squad.allInDatahub", "Alla spelare i Datahub")}</PeekButton>
    </>
  );
}

// ---------------------------------------------------------------------------
// Planen
// ---------------------------------------------------------------------------

/** What each colour on Planen means, against the number of players the club wants per position. */
const STATUS_LABELS = (): Record<CoverageStatus, string> => ({
  over: t("home.pitch.over", "Fler än ni vill ha"),
  met: t("home.pitch.met", "Som ni vill ha"),
  short: t("home.pitch.short", "En för lite"),
  missing: t("home.pitch.missing", "Saknas"),
});

export function PitchCard({
  base,
  overview,
  shape,
  asDatahub = false,
  upright = false,
}: {
  base: string;
  overview: Overview | null;
  shape?: BlendedSpot[] | null;
  /** Named Datahub, with its name and link showing: the sporting director's big card. */
  asDatahub?: boolean;
  /** Standing up, the goalkeeper at the bottom: in a tall card (the sporting director's Datahub, TJ). */
  upright?: boolean;
}) {
  const title = asDatahub ? t("nav.menu.datahub", "Datahub") : t("home.pitch.title", "Planen");
  const link = asDatahub ? t("home.pitch.toDatahub", "Till Datahub") : t("home.pitch.link", "Se planen");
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
  // Like Datahub's default: everyone who can play a position counts. Each
  // position's colour compares its players with the number the club wants.
  const coverage = new Map(overview.pitch.map((s) => [s.code as string, s.coverage]));
  // With a formation (Taktik or Identitet) the dots stand where the players do,
  // halfway between their place with and without the ball (Sammanlagt).
  // Without one, every marked position at its usual place.
  const spots = (
    shape?.length
      ? shape.map((s) => {
          // Every player gets a dot. A position the club doesn't count (Inställningar ›
          // Positioner) borrows the other phase's, else it is drawn without a colour.
          const code = s.codes.find((c) => coverage.has(c));
          return { key: s.key, code: code ?? s.codes[0]!, title: s.label, x: s.x, y: s.y };
        })
      : overview.pitch.map((s) => ({ key: s.code, code: s.code as string, title: POSITION_LABELS[s.code], ...pitchPoint(s.code) }))
  ).map((s) => {
    const c = coverage.get(s.code);
    const status = c ? coverageStatus(c) : null;
    const count = c && c.target > 0 ? ` ${t("home.pitch.of", "{n} av {target}").replace("{n}", String(c.strongCount)).replace("{target}", String(c.target))}` : "";
    return {
      ...s,
      // The abbreviation on the dot says which position it is, so the tip only says how it is covered.
      tip: `${status ? STATUS_LABELS()[status] : t("home.pitch.notCounted", "Räknas inte")}${count ? ` ·${count}` : ""}`,
      color: status ? COVERAGE_COLORS[status] : "var(--surface-muted)",
      // Lying down: the goalkeeper on the left, the attack to the right. Standing up: the goalkeeper at the bottom.
      style: upright
        ? ({ left: `${s.x}%`, top: `${s.y}%`, transform: "translate(-50%, -50%)" } as const)
        : ({ left: `${100 - s.y}%`, top: `${s.x}%`, transform: "translate(-50%, -50%)" } as const),
      // The phone's small tile always lies down.
      flat: { left: `${100 - s.y}%`, top: `${s.x}%`, transform: "translate(-50%, -50%)" } as const,
    };
  });
  return (
    <Card
      title={title}
      href={`${base}/datahub`}
      linkLabel={link}
      bare={!asDatahub}
      compactFill={false}
      compact={
        // Only a small pitch with a dot per position: the place says which position it is.
        <div aria-hidden="true">
          <Pitch label="" orientation="horizontal" className="w-full">
            {spots.map((s) => (
              <span key={s.key} className="absolute size-2.5 rounded-full ring-1 ring-white/70" style={{ ...s.flat, background: s.color }} />
            ))}
          </Pitch>
        </div>
      }
    >
      {/* The pitch fills almost the whole card (as high as the cards beside it). */}
      <div className="relative min-h-48 flex-1">
        <div className="absolute inset-0">
          <Pitch label={t("home.pitch.label", "Hur väl varje position är besatt")} orientation={upright ? "vertical" : "horizontal"} stretch>
            {spots.map((s) => (
              <Peek
                key={s.key}
                label={more(`${s.title}: ${s.tip}`)}
                closeLabel={closeLabel()}
                title={s.title}
                tip={s.tip}
                detail={<PositionDetail base={base} overview={overview} code={s.code} />}
                className="absolute !w-auto rounded-full p-0.5"
                style={s.style}
              >
                <span
                  data-spot={s.code}
                  className="peek-dot flex h-6 min-w-9 items-center justify-center rounded-full px-1.5 text-[11px] font-bold text-on-scale shadow ring-2 ring-white/90"
                  style={{ background: s.color }}
                >
                  {s.code}
                </span>
              </Peek>
            ))}
          </Pitch>
        </div>
      </div>
    </Card>
  );
}

/** One position in a small window: who can play it, best fit first. */
function PositionDetail({ base, overview, code }: { base: string; overview: Overview; code: string }) {
  const spot = overview.pitch.find((p) => p.code === code);
  const byId = new Map(overview.players.map((p) => [p.id, p]));
  const people = (spot?.players ?? []).flatMap(({ id, level }) => {
    const p = byId.get(id);
    return p
      ? [
          {
            key: id,
            name: `${p.shirtNumber ? `${p.shirtNumber} ` : ""}${p.fullName}`,
            href: `${base}/spelare/${id}/samlad`,
            value: POSITION_LEVEL_LABELS[level as PositionLevel],
          },
        ]
      : [];
  });
  return (
    <>
      <PeopleList
        heading={t("home.pitch.canPlay", "Kan spela här, bäst först")}
        people={people.slice(0, 8)}
        empty={t("home.pitch.nobody", "Ingen i truppen är markerad för positionen.")}
      />
      {people.length > 8 && (
        <p className="text-xs text-muted">{t("home.pitch.more", "och {n} till").replace("{n}", String(people.length - 8))}</p>
      )}
      <PeekButton href={`${base}/datahub`}>{t("home.pitch.open", "Se planen i Datahub")}</PeekButton>
    </>
  );
}

export function Legend({ items }: { items: { color: string; label: string }[] }) {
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
// Win in the green of Träning och tillgänglighet, draw grey, loss red, the
// same red as the level colours (TJ). The letter is always written on it.
const OUTCOME_FILL: Record<Outcome, string> = { win: "var(--scale-high)", draw: SCALE_COLORS.mid, loss: "var(--scale-low)" };
const OUTCOME_CLASS: Record<Outcome, string> = { win: "text-on-scale", draw: "text-on-scale", loss: "text-on-scale" };
const outcomeStyle = (o: Outcome) => ({ background: OUTCOME_FILL[o] });

export function MatchCard({ base, summary }: { base: string; summary: MatchSummary | null }) {
  const title = t("home.match.title", "Matcher");
  const link = t("nav.menu.match", "Match");
  if (!summary || summary.played === 0) {
    return (
      <Card
        title={title}
        href={`${base}/matcher`}
        linkLabel={link}
        compact={
          summary?.next ? (
            <Mini className="justify-center">
              <p className="truncate text-[13px] font-semibold leading-tight">{summary.next.opponent}</p>
              <p className="text-[10px] leading-tight text-muted">
                {t("home.match.nextShort", "Nästa")}
                {summary.next.playedOn ? ` · ${formatDate(summary.next.playedOn)}` : ""}
              </p>
            </Mini>
          ) : (
            <TileEmpty>{t("home.match.tileEmpty", "Inga matcher än")}</TileEmpty>
          )
        }
      >
        <Empty info={t("home.match.empty.info", "Matcherna läggs in under Säsong.")}>{t("home.match.empty.short", "Inga spelade matcher än.")}</Empty>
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
        <Mini>
          {summary.next && (
            <div className="min-w-0 shrink-0">
              <p className="truncate text-[13px] font-semibold leading-tight">{summary.next.opponent}</p>
              <p className="text-[10px] leading-tight text-muted">
                {t("home.match.nextShort", "Nästa")}
                {summary.next.playedOn ? ` · ${formatDate(summary.next.playedOn)}` : ""}
              </p>
            </div>
          )}
          <MiniHead value={summary.points} label={`${t("home.match.tilePoints", "poäng")} · ${summary.wins}-${summary.draws}-${summary.losses}`} />
          <ol className="flex shrink-0 gap-0.5" aria-hidden="true">
            {summary.form.map((o, i) => (
              <li key={i} className={`flex size-4 items-center justify-center rounded-[4px] text-[9px] font-bold ${OUTCOME_CLASS[o]}`} style={outcomeStyle(o)}>
                {OUTCOME_LETTER[o]}
              </li>
            ))}
          </ol>
          <MiniList label={t("home.match.formLabel", "De senaste matcherna, äldst först")}>
            {[...summary.results].reverse().map((r, i) => (
              <MiniRow key={r.id ?? i} dot={OUTCOME_FILL[r.outcome]} end={`${r.goalsFor}–${r.goalsAgainst}`}>
                {r.opponent}
              </MiniRow>
            ))}
          </MiniList>
        </Mini>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Big
          value={summary.points}
          label={t("home.match.points", "poäng på {n} matcher").replace("{n}", String(summary.played))}
          hint={`${summary.wins} V · ${summary.draws} O · ${summary.losses} F`}
        />
        {/* The next opponent while there are matches left; the goals once the season is over (TJ). */}
        {summary.next ? (
          <div className="min-w-0">
            <div className="truncate text-lg font-semibold leading-tight" title={summary.next.opponent}>
              {summary.next.opponent}
            </div>
            <div className="mt-1 text-[13px] text-muted">{t("home.match.nextOpponent", "nästa motståndare")}</div>
            {summary.next.playedOn && <div className="text-[13px] text-muted">{formatDate(summary.next.playedOn)}</div>}
          </div>
        ) : (
          <Big
            value={`${summary.goalsFor}–${summary.goalsAgainst}`}
            label={t("home.match.goals", "gjorda–insläppta mål")}
          />
        )}
      </div>
      <div className="flex items-center gap-2">
        <span className="text-sm text-muted">{t("home.match.form", "Form")}</span>
        <ol className="flex gap-1" aria-label={t("home.match.formLabel", "De senaste matcherna, äldst först")}>
          {summary.results.slice(-5).map((r, i) => {
            const chip = (
              <span className={`peek-dot flex size-6 items-center justify-center rounded text-xs font-bold ${OUTCOME_CLASS[r.outcome]}`} style={outcomeStyle(r.outcome)}>
                <span aria-hidden="true">{OUTCOME_LETTER[r.outcome]}</span>
                <span className="sr-only">
                  {outcomeName[r.outcome]} {r.opponent} {r.goalsFor}–{r.goalsAgainst}
                </span>
              </span>
            );
            return (
              <li key={r.id ?? i}>
                {r.id ? (
                  <Link href={`${base}/matcher/${r.id}`} className="peek !w-auto rounded-md p-0.5" data-tip={matchTip(r)}>
                    {chip}
                  </Link>
                ) : (
                  chip
                )}
              </li>
            );
          })}
        </ol>
      </div>
      <GoalDifferenceChart base={base} summary={summary} label={t("home.match.chart", "Målskillnad match för match")} />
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

/** What the label over a match says: the opponent, the score and what a press does. */
function matchTip(r: MatchSummary["results"][number]): string {
  return `${r.opponent} ${r.goalsFor}–${r.goalsAgainst} · ${
    r.hasReport ? t("home.match.seeReport", "Se utvärderingen") : t("home.match.evaluate", "Utvärdera")
  }`;
}

/**
 * One bar per played match: up for a win, down for a loss, a short one for a
 * draw. Each bar opens the match's evaluation, or the form to write one.
 */
function GoalDifferenceChart({ base, summary, label }: { base: string; summary: MatchSummary; label: string }) {
  const results = summary.results;
  const max = Math.max(2, ...results.map((r) => Math.abs(r.goalsFor - r.goalsAgainst)));
  // Half the chart's height (32px) for the biggest difference.
  const half = 30;
  return (
    <div>
      <p className="mb-1 text-xs text-muted">{label}</p>
      <ol className="relative flex h-16 w-full items-stretch" aria-label={label}>
        <span className="absolute inset-x-0 top-1/2 h-px bg-border" aria-hidden="true" />
        {results.map((r, i) => {
          const diff = r.goalsFor - r.goalsAgainst;
          const h = diff === 0 ? 3 : Math.max(3, (Math.abs(diff) / max) * half);
          const bar = (
            <span className="relative block h-full w-full">
              <span
                className="peek-dot absolute left-1/2 w-[min(18px,70%)] -translate-x-1/2 rounded-sm"
                style={{
                  height: h,
                  background: OUTCOME_FILL[r.outcome],
                  ...(diff > 0 ? { bottom: "50%" } : diff < 0 ? { top: "50%" } : { top: "calc(50% - 1.5px)" }),
                }}
              />
            </span>
          );
          const name = `${r.opponent} ${r.goalsFor}–${r.goalsAgainst}`;
          return (
            <li key={r.id ?? i} className="min-w-0 flex-1">
              {r.id ? (
                <Link href={`${base}/matcher/${r.id}`} className="peek h-full rounded-md" data-tip={matchTip(r)} aria-label={matchTip(r)}>
                  {bar}
                </Link>
              ) : (
                <span className="block h-full" title={name}>
                  {bar}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Träning
// ---------------------------------------------------------------------------

export function TrainingCard({
  base,
  summary,
  players = [],
}: {
  base: string;
  summary: TrainingSummary | null;
  /** The squad's names, for who was at a session and who was missing. */
  players?: { id: string; name: string }[];
}) {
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
            <Mini className="justify-center gap-1.5">
              <MiniHead value={summary.available} label={availableLabel} />
              {availabilityBar}
              <p className="text-[10px] leading-tight text-muted">
                {summary.limited} {t("home.training.limited", "begränsade")} · {summary.unavailable} {t("home.training.unavailableShort", "borta")}
              </p>
            </Mini>
          ) : (
            <TileEmpty>{t("home.training.tileEmpty", "Ingen träning än")}</TileEmpty>
          )
        }
      >
        <Empty info={t("home.training.empty.info", "Närvaron fylls i under Träning.")}>{t("home.training.empty.short", "Ingen träning registrerad än.")}</Empty>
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
        <Mini className="gap-1.5">
          <MiniHead value={formatPercent(summary.attendance === null ? null : summary.attendance * 100)} label={t("home.training.tileAttendance", "närvaro")} />
          {/* One small column per session, like the computer's chart. */}
          <ol className="flex min-h-6 flex-1 items-end gap-0.5" aria-hidden="true">
            {summary.sessions.map((s, i) => (
              <li
                key={s.id ?? s.heldOn + i}
                className="min-w-0 flex-1 rounded-sm"
                style={{ height: `${Math.max(6, s.share * 100)}%`, background: scaleColor((s.share - 0.5) / 0.5) }}
              />
            ))}
          </ol>
          {availabilityBar}
          {total > 0 && (
            <span className="shrink-0 text-[10px] leading-none text-muted">
              {summary.available} {availableLabel} · {summary.unavailable} {t("home.training.unavailableShort", "borta")}
            </span>
          )}
        </Mini>
      }
    >
      <Big value={formatPercent(summary.attendance === null ? null : summary.attendance * 100)} label={t("home.training.attendance", "träningsnärvaro")} />
      <div>
        <p className="mb-1 text-xs text-muted">{label}</p>
        {/* One column per session; each opens who was there and who was missing. */}
        <ol className="flex h-16 w-full items-stretch" aria-label={label}>
          {summary.sessions.map((s, i) => {
            const day = formatDay(s.heldOn);
            const percent = `${Math.round(s.share * 100)} %`;
            return (
              <li key={s.id ?? s.heldOn + i} className="min-w-0 flex-1">
                <Peek
                  label={more(`${day} ${percent}`)}
                  closeLabel={closeLabel()}
                  tip={`${day} · ${percent}`}
                  title={day.charAt(0).toUpperCase() + day.slice(1)}
                  detail={<SessionDetail base={base} session={s} players={players} />}
                  className="relative h-full rounded-md"
                >
                  <span
                    className="peek-dot absolute bottom-0 left-1/2 w-[min(22px,70%)] -translate-x-1/2 rounded-sm"
                    style={{ height: `${Math.max(3, s.share * 100)}%`, background: scaleColor((s.share - 0.5) / 0.5) }}
                  />
                </Peek>
              </li>
            );
          })}
        </ol>
      </div>
      {availability}
    </Card>
  );
}

const dayFormat = new Intl.DateTimeFormat("sv-SE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
function formatDay(iso: string): string {
  return dayFormat.format(new Date(`${iso}T00:00:00Z`));
}

/** One training session in a small window: who was there and who was missing. */
function SessionDetail({
  base,
  session,
  players,
}: {
  base: string;
  session: TrainingSummary["sessions"][number];
  players: { id: string; name: string }[];
}) {
  const absent = new Set(session.absent);
  const missing = players.filter((p) => absent.has(p.id));
  const present = players.filter((p) => !absent.has(p.id));
  return (
    <>
      <p className="text-sm">
        <span className="num text-lg">{present.length}</span>{" "}
        <span className="text-muted">
          {t("home.training.presentOf", "av {total} närvarande").replace("{total}", String(players.length))}
        </span>
      </p>
      <PeopleList
        heading={t("home.training.missing", "Saknades")}
        people={missing.map((p) => ({ key: p.id, name: p.name }))}
        empty={t("home.training.nobodyMissing", "Alla var där.")}
      />
      {present.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-medium text-muted">{t("home.training.present", "Var där")}</p>
          <p className="text-sm leading-relaxed">{present.map((p) => p.name).join(", ")}</p>
        </div>
      )}
      {session.id && (
        <PeekButton href={`${base}/fys/narvaro?pass=${session.id}`}>{t("home.training.openSession", "Öppna passet i Närvaro")}</PeekButton>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Scouting
// ---------------------------------------------------------------------------

export function ScoutingCard({
  base,
  summary,
  players = [],
  tall = false,
}: {
  base: string;
  summary: ScoutingSummary;
  /** Over two rows: the latest players on the board are listed under the steps. */
  tall?: boolean;
  /** The players on the board, for the list under each step. */
  players?: { id: string; name: string; status: string; group: string | null }[];
}) {
  const title = t("home.scouting.title", "Scouting");
  const link = t("home.scouting.link", "Scoutingtavlan");
  const rows = [
    { status: "found", label: t("scouting.status.found", "Upptäckt"), value: summary.found },
    { status: "watching", label: t("scouting.status.watching", "Bevakas"), value: summary.watching },
    { status: "target", label: t("scouting.status.target", "Aktuell för värvning"), value: summary.target },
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
          <Mini>
            <MiniBar
              parts={[
                { n: summary.target, color: "var(--primary)" },
                { n: summary.watching, color: "var(--scale-mid)" },
                { n: summary.found, color: "var(--border)" },
              ]}
            />
            <p className="flex shrink-0 gap-2 text-[10px] leading-tight text-muted">
              <span>
                <b className="num text-foreground">{summary.target}</b> {t("home.scouting.tileTargetShort", "aktuella")}
              </span>
              <span>
                <b className="num text-foreground">{summary.watching}</b> {t("home.scouting.tileWatching", "bevakas")}
              </span>
              <span>
                <b className="num text-foreground">{summary.found}</b> {t("home.scouting.tileFound", "upptäckta")}
              </span>
            </p>
            <MiniList label={t("home.scouting.latest", "Senast på tavlan")}>
              {[...players]
                .sort((a, b) => STEP_ORDER.indexOf(a.status) - STEP_ORDER.indexOf(b.status))
                .map((p) => (
                  <MiniRow
                    key={p.id}
                    dot={p.status === "target" ? "var(--primary)" : p.status === "watching" ? "var(--scale-mid)" : "var(--border)"}
                    end={p.group && p.group in POSITION_GROUP_LABELS ? POSITION_GROUP_LABELS[p.group as PositionGroup] : undefined}
                  >
                    {p.name}
                  </MiniRow>
                ))}
            </MiniList>
          </Mini>
        )
      }
    >
      {total === 0 ? (
        <Empty>{t("home.scouting.empty", "Inga spelare scoutade än.")}</Empty>
      ) : (
        <>
          <Big value={total} label={t("home.scouting.total", "spelare på tavlan")} />
          <ul className="-mx-1.5 flex flex-col gap-0.5">
            {rows.map((r) => {
              const inStep = players.filter((p) => p.status === r.status);
              return (
                <li key={r.status}>
                  <Peek
                    label={more(`${r.label} ${r.value}`)}
                    closeLabel={closeLabel()}
                    title={
                      <span className="flex items-baseline gap-2">
                        {r.label}
                        <span className="num text-lg">{r.value}</span>
                      </span>
                    }
                    detail={
                      <>
                        <PeopleList
                          heading={t("home.scouting.players", "Spelare")}
                          people={inStep.slice(0, 10).map((p) => ({
                            key: p.id,
                            name: p.name,
                            href: `${base}/scouting/${p.id}`,
                            value: p.group && p.group in POSITION_GROUP_LABELS ? POSITION_GROUP_LABELS[p.group as PositionGroup] : undefined,
                          }))}
                          empty={t("home.scouting.none", "Ingen spelare här just nu.")}
                        />
                        {inStep.length > 10 && (
                          <p className="text-xs text-muted">{t("home.pitch.more", "och {n} till").replace("{n}", String(inStep.length - 10))}</p>
                        )}
                        <PeekButton href={`${base}/scouting#col-${r.status}`}>{link}</PeekButton>
                      </>
                    }
                    className="grid grid-cols-[9.5rem_1fr_1.75rem] items-center gap-2 px-1.5 py-0.5 text-sm"
                  >
                    <span className="truncate">{r.label}</span>
                    <span className="peek-bar block">
                      <Bar share={r.value / Math.max(...rows.map((x) => x.value), 1)} color="var(--primary)" />
                    </span>
                    <span className="text-right font-semibold tabular-nums">{r.value}</span>
                  </Peek>
                </li>
              );
            })}
          </ul>
          {tall && (
            <div className="flex min-h-0 flex-col">
              <p className="mb-1 text-xs font-medium text-muted">{t("home.scouting.latest", "Senast på tavlan")}</p>
              <ul className="flex flex-col">
                {players.slice(0, 8).map((p) => (
                  <li key={p.id}>
                    <Link
                      href={`${base}/scouting/${p.id}`}
                      className="-mx-1.5 flex min-h-9 items-center gap-2 rounded-lg px-1.5 text-sm hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
                    >
                      <span className="min-w-0 flex-1 truncate">{p.name}</span>
                      {p.group && p.group in POSITION_GROUP_LABELS && (
                        <span className="shrink-0 text-xs text-muted">{POSITION_GROUP_LABELS[p.group as PositionGroup]}</span>
                      )}
                      <span className="shrink-0 rounded-full bg-surface-muted px-2 py-0.5 text-xs font-medium">
                        {rows.find((r) => r.status === p.status)?.label ?? p.status}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </Card>
  );
}

/** Aktuella first, then the ones being watched, then the rest. */
const STEP_ORDER = ["target", "watching", "found"];

export type ReportInbox = {
  unread: number;
  items: { id: string; kind: string; title: string; from: string; sentOn: string; read: boolean }[];
};

/**
 * Rapporter (TJ, 2026-12-26): the sporting director's own card, what the
 * recruitment team has sent, unread first. It shows even when nothing has
 * come in, so the way there is never hidden.
 */
export function ReportsCard({ base, inbox }: { base: string; inbox: ReportInbox | null }) {
  const kinds: Record<string, string> = { player: "Scoutrapport", opponent: "Motståndaranalys", analysis: "Analys" };
  const href = `${base}/scouting/rapporter`;
  const items = inbox?.items ?? [];
  const unread = inbox?.unread ?? 0;
  return (
    <Card
      title={t("home.reports.title", "Rapporter")}
      href={href}
      linkLabel={t("home.reports.link", "Alla rapporter")}
      icon="scouting"
      compact={
        items.length ? (
          <Mini>
            <MiniHead value={unread} label={unread === 1 ? t("home.reports.tileOne", "ny") : t("home.reports.tile", "nya")} tone={unread ? "text-danger" : ""} />
            <MiniList label={t("home.reports.title", "Rapporter")}>
              {items.map((r) => (
                <MiniRow key={r.id} dot={r.read ? "var(--border)" : "var(--danger)"} end={r.sentOn.slice(5).replace("-", "/")}>
                  <span className={r.read ? "" : "font-semibold"}>{r.title}</span>
                </MiniRow>
              ))}
            </MiniList>
          </Mini>
        ) : (
          <TileEmpty>{t("home.reports.tileNone", "Inga nya")}</TileEmpty>
        )
      }
    >
      <Big value={unread} label={unread === 1 ? t("home.reports.newOne", "ny rapport från rekryteringsteamet") : t("home.reports.new", "nya rapporter från rekryteringsteamet")} />
      {items.length === 0 ? (
        <Empty info={t("home.reports.none.info", "Rekryteringsteamet skickar scoutrapporter och analyser hit från Scouting › Rapporter.")}>{t("home.reports.none.short", "Inga rapporter än.")}</Empty>
      ) : (
        <ul className="-mx-1 flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-1 [scrollbar-width:thin]">
          {items.map((r) => (
            <li key={r.id}>
              <Link
                href={href}
                className="-mx-1.5 flex min-h-9 items-center gap-2 rounded-lg px-1.5 text-sm hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
              >
                <span className={`size-2 shrink-0 rounded-full ${r.read ? "bg-transparent" : "bg-danger"}`} aria-label={r.read ? undefined : "Oläst"} />
                <span className="min-w-0 flex-1">
                  <span className={`block truncate ${r.read ? "" : "font-semibold"}`}>{r.title}</span>
                  <span className="block truncate text-xs text-muted">{[kinds[r.kind], r.from, r.sentOn].filter(Boolean).join(" · ")}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Klubben: Identitet and Säsong
// ---------------------------------------------------------------------------

export function ClubCard({
  base,
  parts,
  hasProfile,
  showIdea,
  showSeason,
}: {
  base: string;
  parts: { label: string; answered: number; total: number; href?: string }[];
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
      linkLabel={showIdea ? t("nav.menu.playingIdea", "Identitet") : t("nav.menu.season", "Säsong")}
      compact={
        showIdea ? (
          <Mini>
            <MiniHead
              value={formatPercent(total ? (answered / total) * 100 : null)}
              label={`${t("home.club.tileIdea", "identitet")} · ${t("home.club.profile", "kravprofil")} ${hasProfile ? t("home.club.yesLower", "klar") : t("home.club.noLower", "saknas")}`}
            />
            <MiniList label={t("home.club.parts", "Identiteten del för del")}>
              {parts.map((p) => (
                <li key={p.label} className="grid shrink-0 grid-cols-[minmax(0,4.5rem)_1fr_1.75rem] items-center gap-1.5 py-0.5 text-[11px] leading-tight">
                  <span className="truncate">{p.label}</span>
                  <Bar share={p.total ? p.answered / p.total : 0} color="var(--primary)" thin />
                  <span className="num text-right text-[10px] text-muted">
                    {p.answered}/{p.total}
                  </span>
                </li>
              ))}
            </MiniList>
          </Mini>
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
              label={t("home.club.idea", "av identiteten ifylld")}
            />
            <Big
              value={hasProfile ? t("home.club.yes", "Klar") : t("home.club.no", "Saknas")}
              label={t("home.club.profile", "kravprofil")}
            />
          </div>
          <ul className="-mx-1.5 flex flex-col gap-0.5" aria-label={t("home.club.parts", "Identiteten del för del")}>
            {parts.map((p) => {
              const content = (
                <>
                  <span className="truncate">{p.label}</span>
                  <span className="peek-bar block">
                    <Bar share={p.total ? p.answered / p.total : 0} color="var(--primary)" />
                  </span>
                  <span className="text-right tabular-nums text-muted">
                    {p.answered}/{p.total}
                  </span>
                </>
              );
              const grid = "grid grid-cols-[7.5rem_1fr_2.75rem] items-center gap-2 px-1.5 py-0.5 text-sm";
              return (
                <li key={p.label}>
                  {p.href ? (
                    // Straight to that part of the playing idea, to read or fill in.
                    <Link
                      href={p.href}
                      className={`peek ${grid}`}
                      aria-label={`${p.label} ${p.answered}/${p.total}`}
                    >
                      {content}
                    </Link>
                  ) : (
                    <div className={grid}>{content}</div>
                  )}
                </li>
              );
            })}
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

// ---------------------------------------------------------------------------
// Styrelsen
// ---------------------------------------------------------------------------

export function BoardCard({
  base,
  nextMeeting,
  counts,
  upcoming,
}: {
  base: string;
  /** The next meeting's date and how many days away it is. */
  nextMeeting: { label: string; days: string } | null;
  counts: { open: number; late: number; done: number; inProgress: number; notStarted: number };
  /** The next few things in the year wheel. */
  upcoming: { key: string; title: string; when: string }[];
}) {
  const segments = [
    { n: counts.done, color: "var(--scale-high)", label: t("home.board.done", "klara i år") },
    { n: counts.inProgress, color: "var(--scale-mid)", label: t("home.board.inProgress", "pågår") },
    { n: counts.notStarted, color: "var(--border)", label: t("home.board.notStarted", "ej påbörjade") },
    { n: counts.late, color: "var(--scale-low)", label: t("home.board.late", "försenade") },
  ];
  const total = segments.reduce((s, x) => s + x.n, 0);
  return (
    <Card
      title={t("home.board.title", "Styrelsen")}
      href={`${base}/styrelse`}
      linkLabel={t("nav.menu.board", "Styrelse")}
      compact={
        <Mini>
          <MiniHead value={counts.open} label={t("home.board.openShort", "öppna beslut")} />
          {total > 0 && <MiniBar parts={segments} />}
          <MiniList label={t("home.board.year", "Närmast i årshjulet")}>
            {nextMeeting && (
              <MiniRow lead={nextMeeting.label} strong={false}>
                {t("home.board.nextMeetingShort", "Nästa möte")}
              </MiniRow>
            )}
            {upcoming.map((u) => (
              <MiniRow key={u.key} lead={u.when}>
                {u.title}
              </MiniRow>
            ))}
          </MiniList>
        </Mini>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Big
          value={nextMeeting?.label ?? "–"}
          label={nextMeeting ? t("home.board.nextMeeting", "nästa möte") : t("home.board.noMeeting", "inget möte inlagt")}
          hint={nextMeeting?.days}
        />
        <Big
          value={counts.open}
          label={t("home.board.open", "öppna beslut")}
          hint={counts.late > 0 ? <span className="text-danger">{t("home.board.lateCount", "{n} försenade").replace("{n}", String(counts.late))}</span> : undefined}
        />
      </div>
      {total > 0 && (
        <div className="flex flex-col gap-1.5">
          <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-surface-muted" aria-hidden="true">
            {segments.filter((x) => x.n > 0).map((x) => (
              <div key={x.label} style={{ flex: x.n, background: x.color }} />
            ))}
          </div>
          <Legend items={segments.filter((x) => x.n > 0).map((x) => ({ color: x.color, label: `${x.n} ${x.label}` }))} />
        </div>
      )}
      {upcoming.length > 0 && (
        <div>
          <p className="text-xs text-muted">{t("home.board.year", "Närmast i årshjulet")}</p>
          <ul className="mt-1 flex flex-col gap-1 text-sm">
            {upcoming.map((u) => (
              <li key={u.key} className="flex justify-between gap-3">
                <span className="truncate">{u.title}</span>
                <span className="num whitespace-nowrap">{u.when}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
