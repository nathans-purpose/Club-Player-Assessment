import Link from "next/link";
import { InfoTip } from "@/components/info-tip";
import { loadPlatformClubs, requireAdmin, STEP_COUNT, stepsDone, type PlatformClub } from "@/lib/platform/admin";
import { startVisit } from "../actions";
import { Bar, PageHead, Tag, Tile, btnPrimary, when } from "../ui";

type Visit = { id: string; admin_name: string; started_at: string; ended_at: string | null; note: string | null };

const STEP_LABELS: [keyof PlatformClub["steps"], string][] = [
  ["teams", "Lag"],
  ["players", "Spelare"],
  ["leaders", "Ledare inbjudna"],
  ["identity", "Identitet"],
  ["assessment", "Första bedömningen"],
];

/** Every club: teams, people, last activity and how far it has come; one club's details beside the list. */
export default async function ClubsPage({ searchParams }: PageProps<"/admin/foreningar">) {
  const { supabase } = await requireAdmin("/admin/foreningar");
  const { klubb, q, fel } = (await searchParams) as { klubb?: string; q?: string; fel?: string };
  const clubs = await loadPlatformClubs();
  const query = (q ?? "").trim().toLowerCase();
  const shown = query ? clubs.filter((c) => c.name.toLowerCase().includes(query)) : clubs;
  const chosen = clubs.find((c) => c.id === klubb) ?? shown[0] ?? null;
  const { data: visits } = chosen
    ? await supabase
        .from("club_support_visits")
        .select("id, admin_name, started_at, ended_at, note")
        .eq("club_id", chosen.id)
        .order("started_at", { ascending: false })
        .limit(5)
        .returns<Visit[]>()
    : { data: [] as Visit[] };

  return (
    <>
      <PageHead
        title="Föreningar"
        info="Alla föreningar i Regia. Uppstart räknar fem steg: lag, spelare, inbjudna ledare, identitet och en första bedömning. När du går in i en förening blir du tillfälligt admin där i två timmar. Skador, styrelsens delar och meddelanden är stängda för dig, och föreningens admins ser besöket."
      />
      <div className="grid flex-1 gap-4 lg:grid-cols-[2fr_1fr]">
        <Tile>
          <form className="flex">
            <label className="sr-only" htmlFor="club-search">
              Sök förening
            </label>
            <input
              id="club-search"
              name="q"
              defaultValue={q}
              placeholder="Sök förening"
              className="min-h-11 w-full rounded-lg border border-border bg-surface px-3 focus-visible:outline-2 focus-visible:outline-primary-ink"
            />
          </form>
          {shown.length ? (
            <table className="w-full table-fixed border-collapse text-left">
              <thead className="text-sm text-muted">
                <tr>
                  <th className="px-2.5 pb-2 font-medium">Förening</th>
                  <th className="w-14 px-2.5 pb-2 font-medium max-sm:hidden">Lag</th>
                  <th className="w-24 px-2.5 pb-2 font-medium max-sm:hidden">Användare</th>
                  <th className="w-28 px-2.5 pb-2 font-medium max-md:hidden">Senast aktiv</th>
                  <th className="w-36 px-2.5 pb-2 font-medium">Uppstart</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((c) => {
                  const done = stepsDone(c);
                  const on = c.id === chosen?.id;
                  return (
                    <tr key={c.id} className={`border-t border-surface-muted ${on ? "bg-primary/5" : ""}`}>
                      <td className="px-2.5 py-3 font-medium">
                        <Link href={`/admin/foreningar?klubb=${c.id}${q ? `&q=${encodeURIComponent(q)}` : ""}`} className="block truncate hover:underline">
                          {c.name}
                        </Link>
                      </td>
                      <td className="num px-2.5 max-sm:hidden">{c.teams}</td>
                      <td className="num px-2.5 max-sm:hidden">{c.members}</td>
                      <td className="px-2.5 text-sm max-md:hidden">{when(c.lastActive, { withTime: false })}</td>
                      <td className="px-2.5">
                        <div className="flex items-center gap-2">
                          <Bar value={(done / STEP_COUNT) * 100} tone={done < 3 ? "yellow" : "green"} className="h-1.5 flex-1" />
                          <span className="num w-8 text-right text-xs text-muted">
                            {done}/{STEP_COUNT}
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p className="text-muted">{query ? "Ingen förening matchar sökningen." : "Inga föreningar än."}</p>
          )}
        </Tile>
        {chosen && (
          <Tile>
            <h2 className="text-lg font-semibold">{chosen.name}</h2>
            <div className="flex gap-7">
              {[
                [chosen.teams, "lag"],
                [chosen.members, "användare"],
              ].map(([n, label]) => (
                <div key={label}>
                  <div className="num text-2xl">{n}</div>
                  <div className="text-sm text-muted">{label}</div>
                </div>
              ))}
            </div>
            {chosen.teamNames.length > 0 && (
              <div>
                <h3 className="mb-1 text-sm text-muted">Lag</h3>
                <ul className="flex flex-wrap gap-1.5">
                  {chosen.teamNames.map((n) => (
                    <li key={n}>
                      <Tag tone="green">{n}</Tag>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div>
              <h3 className="mb-1 text-sm text-muted">Uppstart</h3>
              <ul className="flex flex-col gap-1">
                {STEP_LABELS.map(([key, label]) => (
                  <li key={key} className="flex items-center gap-2 text-sm">
                    <span aria-hidden className={chosen.steps[key] ? "text-primary-ink" : "text-muted"}>
                      {chosen.steps[key] ? "✓" : "○"}
                    </span>
                    <span className={chosen.steps[key] ? "" : "text-muted"}>{label}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <div className="mb-1 flex items-center gap-2">
                <h3 className="text-sm text-muted">Regia har varit inne</h3>
                <InfoTip label="Om besöken">Föreningens admins ser samma lista under Inställningar.</InfoTip>
              </div>
              {visits?.length ? (
                <ul className="flex flex-col">
                  {visits.map((v) => (
                    <li key={v.id} className="flex gap-3 border-t border-surface-muted py-2 text-sm first:border-0">
                      <span className="num w-16 shrink-0 text-muted">{when(v.started_at, { withTime: false })}</span>
                      <span className="min-w-0">
                        <span className="font-medium">{v.admin_name}</span>
                        {v.note ? `: ${v.note}` : v.ended_at ? "" : " (inne nu)"}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">Inga besök än.</p>
              )}
            </div>
            {fel && (
              <p role="alert" className="text-sm text-danger">
                Det gick inte att gå in i föreningen.
              </p>
            )}
            <form action={startVisit} className="mt-auto">
              <input type="hidden" name="club" value={chosen.id} />
              <button type="submit" className={`${btnPrimary} w-full`}>
                {chosen.visitingUntil ? "Fortsätt hjälpa till" : "Gå in och hjälp till"}
              </button>
            </form>
          </Tile>
        )}
      </div>
    </>
  );
}
