import "server-only";
import { parseClubDetails, parseTeamStandings, type FogisStanding, type FogisTeam } from "./model";

// Svenska Fotbollförbundet's club API ("SvFF Club Football API", product Club
// Data). A club applies for its own free key in the API portal; the key only
// reaches that club's own teams. Documented at
// https://api-fogis-association.developer.azure-api.net/ (60 calls a minute,
// 1000 a day per club). The answers hold no player data; the games' referee
// contact details are never asked for here.

const BASE = "https://forening-api.svenskfotboll.se/club";

export class FogisError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message);
  }
}

async function get(path: string, key: string): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      headers: { ApiKey: key, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new FogisError("Förbundets tjänst svarar inte just nu. Försök igen om en stund.", null);
  }
  if (res.status === 401) throw new FogisError("Nyckeln godtogs inte. Kontrollera att den är rätt kopierad och att ansökan är godkänd.", 401);
  if (res.status === 403) throw new FogisError("Nyckeln saknar behörighet till klubbdata. Kontrollera prenumerationen Club data i förbundets portal.", 403);
  if (res.status === 429) throw new FogisError("Förbundets gräns för antal hämtningar är nådd. Försök igen senare.", 429);
  if (!res.ok) throw new FogisError(`Förbundets tjänst svarade med fel (${res.status}). Försök igen senare.`, res.status);
  return res.json();
}

/** The club the key belongs to and its teams: tests the key too. */
export async function fetchClub(key: string): Promise<{ clubId: number | null; clubName: string | null; teams: FogisTeam[] }> {
  return parseClubDetails(await get("/details", key));
}

/** The team's competitions with their whole tables. */
export async function fetchStandings(key: string, fogisTeamId: number): Promise<FogisStanding[]> {
  return parseTeamStandings(await get(`/team-standings/${fogisTeamId}`, key), fogisTeamId);
}
