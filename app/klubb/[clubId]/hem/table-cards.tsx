import { LeagueTableGrid, type LeagueTableCopy } from "@/components/league-table";
import { Pitch } from "@/components/pitch";
import { t } from "@/lib/i18n";
import { ownRow, type LeagueTable } from "@/lib/table/model";
import type { HomeTactic } from "@/lib/tactics/home-shape";
import { Card, Empty, TileEmpty } from "./cards";
import { TileValue } from "./tile";

// The cards TJ added to Hem on 2026-12-24: Tabell for every role that has it,
// and Taktik for the coaches, standing over both rows.

export function TableCard({
  base,
  tables,
  seasonLabel,
  earlier,
  copy,
  tall = false,
}: {
  base: string;
  /** Over both rows (the coaches' Hem): the whole table. One place: the rows around the own team. */
  tall?: boolean;
  tables: LeagueTable[];
  seasonLabel: string | null;
  /** The new season has no table yet, so this is the last one's final table. */
  earlier: boolean;
  copy: LeagueTableCopy;
}) {
  const title = t("home.table.title", "Tabell");
  const href = `${base}/tabell`;
  const link = t("home.table.link", "Hela tabellen");
  const main = tables.find((x) => x.kind === "league" && x.rows.length) ?? tables.find((x) => x.rows.length) ?? null;
  if (!main) {
    return (
      <Card title={title} href={href} linkLabel={link} icon="table" compact={<TileEmpty>{t("home.table.tileEmpty", "Ingen tabell än")}</TileEmpty>}>
        <Empty>{t("home.table.empty", "Tabellen visas här när laget är kopplat till Svenska Fotbollförbundet.")}</Empty>
      </Card>
    );
  }
  const own = ownRow(main);
  const played = Math.max(0, ...main.rows.map((r) => r.played));
  // A second competition (a cup) as one line under the table.
  const other = tables.find((x) => x.id !== main.id);
  const otherOwn = other ? ownRow(other) : null;
  return (
    <Card
      title={title}
      href={href}
      linkLabel={link}
      icon="table"
      compact={
        own ? (
          <TileValue value={`${own.position}:a`} label={t("home.table.tilePlace", "plats")}>
            <span className="text-[11px] text-muted">{t("home.table.tilePoints", "{n} poäng").replace("{n}", String(own.points))}</span>
          </TileValue>
        ) : (
          <TileEmpty>{main.name}</TileEmpty>
        )
      }
    >
      <p className="-mt-1 text-xs text-muted">
        {[main.name, earlier ? t("home.table.final", "slutställning {season}").replace("{season}", seasonLabel ?? "") : played ? t("table.afterRounds", "efter {n} omgångar").replace("{n}", String(played)) : null]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <div className="home-table min-h-0 flex-1 overflow-hidden">
        <LeagueTableGrid table={main} copy={copy} compact maxRows={tall ? 14 : 5} caption={main.name} />
      </div>
      {other && (
        <p className="mt-auto flex items-center justify-between gap-2 rounded-xl bg-surface-muted px-3 py-2 text-xs">
          <span className="truncate font-semibold">{other.name}</span>
          {otherOwn && <span className="shrink-0 text-muted">{t("home.table.otherPlace", "{place}:a i tabellen").replace("{place}", String(otherOwn.position))}</span>}
        </p>
      )}
    </Card>
  );
}

export function TacticsCard({ base, tactic }: { base: string; tactic: HomeTactic | null }) {
  const title = t("home.tactics.title", "Taktik");
  const href = `${base}/taktik`;
  const link = t("home.tactics.link", "Till taktiken");
  if (!tactic) {
    return (
      <Card title={title} href={href} linkLabel={link} icon="tactics" compact={<TileEmpty>{t("home.tactics.tileEmpty", "Ingen taktik än")}</TileEmpty>}>
        <Empty>{t("home.tactics.empty", "Ingen taktik ännu. Gör en laguppställning under Taktik, så syns den här.")}</Empty>
      </Card>
    );
  }
  const placed = tactic.spots.filter((s) => s.player).length;
  return (
    <Card
      title={title}
      href={href}
      linkLabel={link}
      icon="tactics"
      compact={<TileValue value={tactic.formation} label={tactic.name} />}
    >
      <p className="-mt-1 text-xs text-muted">
        {[tactic.name, tactic.formation, placed ? null : t("home.tactics.noPlayers", "inga spelare utsatta")].filter(Boolean).join(" · ")}
      </p>
      {/* Standing up, the goalkeeper at the bottom, as high as the two cards beside it. */}
      <div className="relative min-h-64 flex-1">
        <div className="absolute inset-0">
          <Pitch label={t("home.tactics.pitch", "Laguppställningen i {name}").replace("{name}", tactic.name)} orientation="vertical" stretch>
            {tactic.spots.map((s) => (
              <span
                key={s.key}
                className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5"
                style={{ left: `${s.x}%`, top: `${s.y}%` }}
                title={s.label}
              >
                <span className="flex size-7 items-center justify-center rounded-full bg-scale-high text-[11px] font-bold text-on-scale shadow ring-2 ring-white/90">
                  {s.shirt ?? ""}
                </span>
                <span className="max-w-24 truncate rounded bg-black/45 px-1 text-[10px] font-medium leading-tight text-white">
                  {s.player ?? s.label}
                </span>
              </span>
            ))}
          </Pitch>
        </div>
      </div>
    </Card>
  );
}
