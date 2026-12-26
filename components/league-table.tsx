import { goalDifference, signed, zoneOf, type CupGame, type LeagueTable, type TableRow } from "@/lib/table/model";

// One league or cup table, as on Tabell and (with fewer columns) on Hem. The
// club's own team is marked; the places that go up and down at the end of the
// season get a green or red mark at the start of the row.

export type LeagueTableCopy = {
  team: string;
  played: string;
  wins: string;
  draws: string;
  losses: string;
  goals: string;
  difference: string;
  points: string;
  playedLong: string;
  winsLong: string;
  drawsLong: string;
  lossesLong: string;
  goalsLong: string;
  differenceLong: string;
  pointsLong: string;
  up: string;
  down: string;
};

const ZONE_COLOR = { up: "var(--scale-high)", down: "var(--scale-low)" } as const;

export function LeagueTableGrid({
  table,
  copy,
  compact = false,
  stickyHead = false,
  caption,
}: {
  table: Pick<LeagueTable, "rows" | "promoted" | "relegated">;
  copy: LeagueTableCopy;
  /** Hem: position, team, matches, goal difference and points only. */
  compact?: boolean;
  /** Hem: the heading stays on top while the rows scroll under it. */
  stickyHead?: boolean;
  caption: string;
}) {
  const count = table.rows.length;
  const rows = table.rows;
  const head = (short: string, long: string, className = "") => (
    <th scope="col" className={`w-10 px-1.5 py-1 text-right text-[11px] font-medium text-muted ${className}`}>
      <abbr title={long} className="no-underline">
        {short}
      </abbr>
    </th>
  );
  return (
    <table className="league-table w-full border-collapse text-sm tabular-nums">
      <caption className="sr-only">{caption}</caption>
      <thead className={stickyHead ? "sticky top-0 z-[1] bg-[color-mix(in_srgb,var(--surface)_88%,transparent)] backdrop-blur-sm" : undefined}>
        <tr className="border-b border-border">
          <th scope="col" className="w-9 px-1.5 py-1 text-left text-[11px] font-medium text-muted">
            <span className="sr-only">#</span>
          </th>
          <th scope="col" className="px-1.5 py-1 text-left text-[11px] font-medium text-muted">
            {copy.team}
          </th>
          {head(copy.played, copy.playedLong)}
          {!compact && head(copy.wins, copy.winsLong)}
          {!compact && head(copy.draws, copy.drawsLong)}
          {!compact && head(copy.losses, copy.lossesLong)}
          {!compact && head(copy.goals, copy.goalsLong, "w-16 max-sm:hidden")}
          {head(copy.difference, copy.differenceLong)}
          {head(copy.points, copy.pointsLong)}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <Row key={`${r.position}-${r.team}`} row={r} zone={zoneOf(r, table, count)} compact={compact} copy={copy} />
        ))}
      </tbody>
    </table>
  );
}

function Row({ row, zone, compact, copy }: { row: TableRow; zone: "up" | "down" | null; compact: boolean; copy: LeagueTableCopy }) {
  const cell = "px-1.5 text-right num";
  return (
    <tr
      className={`border-b border-border/60 ${row.own ? "bg-tile font-semibold" : ""}`}
      aria-current={row.own ? "true" : undefined}
      data-own={row.own || undefined}
    >
      <td className="h-[var(--table-row,2rem)] whitespace-nowrap px-1.5 text-left text-muted">
        <span
          className="mr-1.5 inline-block h-4 w-1 rounded-full align-middle"
          style={{ background: zone ? ZONE_COLOR[zone] : "transparent" }}
          aria-hidden="true"
        />
        <span className="num">{row.position}</span>
        {zone && <span className="sr-only"> ({zone === "up" ? copy.up : copy.down})</span>}
      </td>
      <td className={`max-w-0 truncate px-1.5 ${row.own ? "text-primary-ink" : ""}`} title={row.team}>
        {row.team}
      </td>
      <td className={cell}>{row.played}</td>
      {!compact && <td className={cell}>{row.wins}</td>}
      {!compact && <td className={cell}>{row.draws}</td>}
      {!compact && <td className={cell}>{row.losses}</td>}
      {!compact && (
        <td className={`${cell} whitespace-nowrap max-sm:hidden`}>
          {row.goalsFor}–{row.goalsAgainst}
        </td>
      )}
      <td className={cell}>{signed(goalDifference(row))}</td>
      <td className={`${cell} font-semibold`}>{row.points}</td>
    </tr>
  );
}

/** A knockout cup without a table: its matches, round by round. */
export function CupGames({ games, ownNames, dateLabel }: { games: CupGame[]; ownNames: readonly string[]; dateLabel: (iso: string) => string }) {
  const own = (team: string) => ownNames.some((n) => team.toLocaleLowerCase("sv-SE").startsWith(n.toLocaleLowerCase("sv-SE")));
  return (
    <ol className="flex flex-col gap-1.5">
      {games.map((g, i) => (
        <li key={i} className="flex items-center gap-3 rounded-xl bg-surface-muted px-3 py-2 text-sm">
          <span className="w-28 shrink-0 text-xs text-muted">
            {g.round}
            {g.date && <span className="block">{dateLabel(g.date)}</span>}
          </span>
          <span className="min-w-0 flex-1 truncate">
            <span className={own(g.home) ? "font-semibold text-primary-ink" : ""}>{g.home}</span> –{" "}
            <span className={own(g.away) ? "font-semibold text-primary-ink" : ""}>{g.away}</span>
          </span>
          <span className="num shrink-0 font-semibold">{g.homeGoals !== null && g.awayGoals !== null ? `${g.homeGoals}–${g.awayGoals}` : "–"}</span>
        </li>
      ))}
    </ol>
  );
}
