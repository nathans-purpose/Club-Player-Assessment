// Tabell: the team's league and cup tables. Pure functions that check stored
// rows, turn the FOGIS club API's answers into them, and pick what Hem shows.
// Only team names and numbers: nothing about people is kept.

export type TableRow = {
  position: number;
  team: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  /** The club's own team. */
  own: boolean;
};

/** A knockout cup's match, for a cup without a table. */
export type CupGame = {
  round: string;
  date: string | null;
  home: string;
  away: string;
  homeGoals: number | null;
  awayGoals: number | null;
};

export type LeagueTable = {
  id: string;
  name: string;
  kind: "league" | "cup";
  source: "fogis" | "manual";
  shown: boolean;
  rows: TableRow[];
  games: CupGame[];
  promoted: number;
  relegated: number;
  fetchedAt: string | null;
  updatedAt: string;
};

const int = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : typeof v === "string" && /^-?\d+$/.test(v.trim()) ? Number(v.trim()) : null);
const text = (v: unknown, max = 120): string | null => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

/** Stored rows, checked: anything malformed is dropped, the rest sorted by position. */
export function parseRows(value: unknown): TableRow[] {
  if (!Array.isArray(value)) return [];
  return value
    .flatMap((r): TableRow[] => {
      if (!r || typeof r !== "object") return [];
      const o = r as Record<string, unknown>;
      const team = text(o.team);
      const nums = ["position", "played", "wins", "draws", "losses", "goalsFor", "goalsAgainst", "points"].map((k) => int(o[k]));
      if (!team || nums.some((n) => n === null)) return [];
      const [position, played, wins, draws, losses, goalsFor, goalsAgainst, points] = nums as number[];
      return [{ position, team, played, wins, draws, losses, goalsFor, goalsAgainst, points, own: o.own === true }];
    })
    .sort((a, b) => a.position - b.position);
}

export function parseGames(value: unknown): CupGame[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((g): CupGame[] => {
    if (!g || typeof g !== "object") return [];
    const o = g as Record<string, unknown>;
    const home = text(o.home);
    const away = text(o.away);
    if (!home || !away) return [];
    return [
      {
        round: text(o.round, 60) ?? "",
        date: typeof o.date === "string" && /^\d{4}-\d{2}-\d{2}/.test(o.date) ? o.date.slice(0, 16) : null,
        home,
        away,
        homeGoals: int(o.homeGoals),
        awayGoals: int(o.awayGoals),
      },
    ];
  });
}

/** Is this row's place one that goes up (green) or down (red) at the end of the season? */
export function zoneOf(row: Pick<TableRow, "position">, table: Pick<LeagueTable, "promoted" | "relegated">, count: number): "up" | "down" | null {
  if (table.promoted > 0 && row.position <= table.promoted) return "up";
  if (table.relegated > 0 && row.position > count - table.relegated) return "down";
  return null;
}

export const goalDifference = (r: Pick<TableRow, "goalsFor" | "goalsAgainst">) => r.goalsFor - r.goalsAgainst;

/** "+19", "0", "−20" with a real minus sign. */
export function signed(n: number): string {
  return n > 0 ? `+${n}` : n < 0 ? `\u2212${-n}` : "0";
}

/** The own team's row, if the table has one. */
export function ownRow(table: Pick<LeagueTable, "rows">): TableRow | null {
  return table.rows.find((r) => r.own) ?? null;
}

/**
 * Marks the club's own team in a table by name: the exact name, else a name
 * that starts with the club's (FOGIS writes "Solna FC" and sometimes "Solna FC 2").
 */
export function markOwn(rows: readonly Omit<TableRow, "own">[], names: readonly string[]): TableRow[] {
  const norm = (s: string) => s.toLocaleLowerCase("sv-SE").replace(/\s+/g, " ").trim();
  const wanted = names.map(norm).filter(Boolean);
  const exact = rows.findIndex((r) => wanted.includes(norm(r.team)));
  const index = exact >= 0 ? exact : rows.findIndex((r) => wanted.some((w) => norm(r.team).startsWith(`${w} `)));
  return rows.map((r, i) => ({ ...r, own: i === index }));
}

// ---------------------------------------------------------------------------
// FOGIS club API (Svenska Fotbollförbundet)
// ---------------------------------------------------------------------------

/** A team of the club, from /club/details. */
export type FogisTeam = { id: number; name: string; ageCategory: string | null };

/** The club and its teams from the details answer. Unknown shapes give nothing rather than throwing. */
export function parseClubDetails(json: unknown): { clubId: number | null; clubName: string | null; teams: FogisTeam[] } {
  const o = (json && typeof json === "object" ? json : {}) as Record<string, unknown>;
  const club = (o.club && typeof o.club === "object" ? o.club : o) as Record<string, unknown>;
  const list = Array.isArray(club.teams) ? club.teams : Array.isArray(o.teams) ? o.teams : [];
  const teams = list.flatMap((t): FogisTeam[] => {
    if (!t || typeof t !== "object") return [];
    const x = t as Record<string, unknown>;
    const id = int(x.teamId ?? x.id);
    const name = text(x.teamName ?? x.name);
    if (!id || id <= 0 || !name) return [];
    return [{ id, name, ageCategory: text(x.ageCategoryName ?? x.ageCategory, 60) }];
  });
  return {
    clubId: int(club.clubId ?? club.id),
    clubName: text(club.clubName ?? club.name),
    teams,
  };
}

/** One competition the team plays in, with its table, from /team-standings/{teamId}. */
export type FogisStanding = {
  competitionId: number;
  name: string;
  kind: "league" | "cup";
  /** FOGIS's season name, e.g. "2026". */
  season: string | null;
  rows: TableRow[];
  promoted: number;
  relegated: number;
};

const CUP_WORDS = /cup|cupen|pokal|slutspel|kval/i;

/**
 * The team's competitions and their tables. FOGIS calls a team in a
 * competition an "engagement"; each has the competition's whole table
 * (standingsExtended.teamEngagements), with how many go up and down.
 */
export function parseTeamStandings(json: unknown, ownTeamId: number): FogisStanding[] {
  const o = (json && typeof json === "object" ? json : {}) as Record<string, unknown>;
  const team = (o.team && typeof o.team === "object" ? o.team : o) as Record<string, unknown>;
  const engagements = Array.isArray(team.teamEngagementsWithStandings) ? team.teamEngagementsWithStandings : [];
  return engagements.flatMap((e): FogisStanding[] => {
    if (!e || typeof e !== "object") return [];
    const eng = e as Record<string, unknown>;
    const st = (eng.standingsExtended && typeof eng.standingsExtended === "object" ? eng.standingsExtended : {}) as Record<string, unknown>;
    const competitionId = int(eng.competitionId ?? st.competitionId);
    const name = text(eng.competitionName ?? st.competitionName);
    if (!competitionId || competitionId <= 0 || !name) return [];
    const list = Array.isArray(st.teamEngagements) ? st.teamEngagements : [];
    const rows = list
      .flatMap((r): TableRow[] => {
        if (!r || typeof r !== "object") return [];
        const x = r as Record<string, unknown>;
        const teamName = text(x.teamName);
        const position = int(x.position);
        if (!teamName || position === null) return [];
        const n = (k: string) => int(x[k]) ?? 0;
        return [
          {
            position,
            team: teamName,
            played: n("games"),
            wins: n("wins"),
            draws: n("draws"),
            losses: n("losses"),
            goalsFor: n("goalsScored"),
            goalsAgainst: n("goalsConceded"),
            points: n("points"),
            own: int(x.teamId) === ownTeamId,
          },
        ];
      })
      .sort((a, b) => a.position - b.position);
    const competition = (eng.competition && typeof eng.competition === "object" ? eng.competition : {}) as Record<string, unknown>;
    const typeName = text(competition.competitionTypeName) ?? "";
    return [
      {
        competitionId,
        name,
        kind: CUP_WORDS.test(typeName) || CUP_WORDS.test(name) ? "cup" : "league",
        season: text(st.seasonName, 20),
        rows,
        promoted: Math.max(0, Math.min(20, int(st.teamsPromoted) ?? 0)),
        relegated: Math.max(0, Math.min(20, int(st.teamsRelegated) ?? 0)),
      },
    ];
  });
}

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

/** How Tabell lays its tables out: one fills the page, two side by side (TJ), more two per row. */
export function tableColumns(count: number): 1 | 2 {
  return count <= 1 ? 1 : 2;
}

/** The table Hem shows: the first league shown, else the first table. */
export function homeTable<T extends Pick<LeagueTable, "kind" | "rows">>(tables: readonly T[]): T | null {
  return tables.find((t) => t.kind === "league" && t.rows.length) ?? tables.find((t) => t.rows.length) ?? null;
}

/**
 * At most `max` rows around the club's own team, for a small card on Hem: the
 * own team stays in view, near the middle, without cutting the table's ends short
 * when it is at the top or bottom.
 */
export function tableWindow<T extends Pick<TableRow, "own">>(rows: readonly T[], max: number): T[] {
  if (rows.length <= max) return [...rows];
  const own = Math.max(0, rows.findIndex((r) => r.own));
  const start = Math.min(Math.max(0, own - Math.floor((max - 1) / 2)), rows.length - max);
  return rows.slice(start, start + max);
}
