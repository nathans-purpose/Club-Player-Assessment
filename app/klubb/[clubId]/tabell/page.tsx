import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CupGames, LeagueTableGrid } from "@/components/league-table";
import { EditableText } from "@/components/text-edit";
import { requireClubMember } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { InfoTip } from "@/components/info-tip";
import { t, te } from "@/lib/i18n";
import { leagueTableCopy } from "@/lib/table/copy";
import { isStale, loadFogisLink, loadShownTables, syncTeamTables } from "@/lib/table/data";
import { ownRow, tableColumns, type LeagueTable } from "@/lib/table/model";
import { RefreshButton } from "./refresh-button";
import { keepPage } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Tabell – ${APP_NAME}` };

// Tabell (TJ, 2026-12-24): the team's league and cup tables, from Svenska
// Fotbollförbundet or put in by hand. One table fills the page; a league and
// a cup share it, side by side. Everyone in the club sees it, the board too.
export default function TablePage({ params }: PageProps<"/klubb/[clubId]/tabell">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Tables params={params} />
    </Suspense>
  );
}

const dateTime = new Intl.DateTimeFormat("sv-SE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Stockholm" });
const dateOnly = new Intl.DateTimeFormat("sv-SE", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Stockholm" });

async function Tables({ params }: Pick<PageProps<"/klubb/[clubId]/tabell">, "params">) {
  const { clubId } = await params;
  return <TablesKept clubId={clubId} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function TablesKept({ clubId }: { clubId: string }) {
  "use cache: private";
  keepPage();
  const context = await requireClubMember(clubId);
  const { supabase, club, team, role } = context;
  const title = te("table.title", "Tabell");
  if (!team) {
    return (
      <>
        <EditableText as="h1" className="text-2xl font-bold" {...title} />
        <EditableText as="p" className="card p-4" {...te("settings.noTeam", "Klubben har inget lag ännu.")} />
      </>
    );
  }

  // An admin's visit fetches the tables again when they are older than a few hours.
  const isAdmin = role === "admin";
  const link = isAdmin ? await loadFogisLink(supabase, clubId) : null;
  if (link?.keyHint && !context.viewingPast && isStale(link.syncedAt)) {
    const { data } = await supabase.from("teams").select("fogis_team_id").eq("id", team.id).maybeSingle();
    if (data?.fogis_team_id) await syncTeamTables(context, { id: team.id, fogisTeamId: data.fogis_team_id });
  }
  const { tables, seasonLabel, earlier } = await loadShownTables(context, team.id);
  const copy = leagueTableCopy();
  const fromFogis = tables.some((x) => x.source === "fogis");
  const latest = tables.map((x) => x.fetchedAt ?? x.updatedAt).sort().at(-1);

  const source = fromFogis
    ? t("table.source.fogis", "Hämtas automatiskt från Svenska Fotbollförbundet")
    : t("table.source.manual", "Inlagd för hand");
  const columns = tableColumns(tables.length);

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <div className="min-w-0">
          <p className="text-xs text-muted">{[club.name, team.name, seasonLabel].filter(Boolean).join(" · ")}</p>
          <EditableText as="h1" className="text-2xl font-bold" {...title} />
        </div>
        {tables.length > 0 && (
          <p className="flex items-center gap-2 text-sm text-muted">
            <span className={`size-2 rounded-full ${fromFogis ? "bg-scale-high" : "bg-muted"}`} aria-hidden="true" />
            {source}
            {latest && (
              <span>
                · {t("table.updated", "uppdaterad {when}").replace("{when}", dateTime.format(new Date(latest)))}
              </span>
            )}
          </p>
        )}
        <span className="flex-1" />
        {isAdmin && link?.keyHint && !context.viewingPast && (
          <RefreshButton clubId={clubId} label={t("table.refresh", "Uppdatera nu")} pendingLabel={t("table.refreshing", "Hämtar …")} />
        )}
      </div>

      {earlier && (
        <p className="rounded-xl bg-surface-muted px-3 py-2 text-sm">
          {t("table.earlier", "Säsongen har ingen tabell ännu. Här är slutställningen från {season}.").replace("{season}", seasonLabel ?? "")}
        </p>
      )}

      {tables.length === 0 ? (
        <div className="card flex max-w-prose flex-col gap-2 p-5">
          <div className="flex items-center gap-2">
            <EditableText as="p" className="font-semibold" {...te("table.empty.title", "Ingen tabell ännu")} />
            <InfoTip label={t("common.explain", "Förklaring")}>
              {isAdmin
                ? t(
                    "table.empty.admin",
                    "Lägg in föreningens nyckel från Svenska Fotbollförbundet under Inställningar › Tabell, så hämtas serien och cuperna automatiskt.",
                  )
                : t("table.empty.leader", "Tabellen visas här när klubbens admin har kopplat laget till Svenska Fotbollförbundet.")}
            </InfoTip>
          </div>
          {isAdmin && (
            <Link
              href={`/klubb/${clubId}/installningar/tabell`}
              className="inline-flex min-h-11 items-center self-start rounded-lg bg-primary px-4 font-semibold text-on-primary hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
            >
              {t("table.empty.setUp", "Koppla laget")}
            </Link>
          )}
        </div>
      ) : (
        <div className={`table-grid grid min-h-0 flex-1 gap-4 ${columns === 2 ? "lg:grid-cols-2" : ""}`}>
          {tables.map((table) => (
            <TableCard key={table.id} table={table} names={[club.name, club.shortName ?? ""].filter(Boolean)} copy={copy} />
          ))}
        </div>
      )}
    </>
  );
}

function TableCard({
  table,
  names,
  copy,
}: {
  table: LeagueTable;
  names: string[];
  copy: ReturnType<typeof leagueTableCopy>;
}) {
  const own = ownRow(table);
  const played = Math.max(0, ...table.rows.map((r) => r.played));
  const meta = [
    table.kind === "cup" ? t("table.kind.cup", "Cup") : t("table.kind.league", "Serie"),
    played ? t("table.afterRounds", "efter {n} omgångar").replace("{n}", String(played)) : null,
    own ? t("table.ownPlace", "{team} på {place}:e plats").replace("{team}", own.team).replace("{place}", String(own.position)) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <section className="card card-glow flex min-w-0 flex-col gap-2 p-4" aria-labelledby={`table-${table.id}`}>
      <div>
        <h2 id={`table-${table.id}`} className="font-semibold">
          {table.name}
        </h2>
        <p className="text-xs text-muted">{meta}</p>
      </div>
      {table.rows.length > 0 && (
        <div>
          <LeagueTableGrid table={table} copy={copy} caption={table.name} />
        </div>
      )}
      {table.games.length > 0 && (
        <CupGames games={table.games} ownNames={names} dateLabel={(iso) => dateOnly.format(new Date(iso.length > 10 ? iso : `${iso}T12:00:00Z`))} />
      )}
      {(table.promoted > 0 || table.relegated > 0) && (
        <p className="mt-auto flex gap-4 pt-1 text-xs text-muted">
          {table.promoted > 0 && (
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-1 rounded-full bg-scale-high" aria-hidden="true" />
              {table.kind === "cup" ? t("table.legend.through", "Går vidare") : t("table.legend.up", "Uppflyttning")}
            </span>
          )}
          {table.relegated > 0 && (
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-1 rounded-full bg-scale-low" aria-hidden="true" />
              {t("table.legend.down", "Nedflyttning")}
            </span>
          )}
        </p>
      )}
    </section>
  );
}
