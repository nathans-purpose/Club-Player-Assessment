import { LeagueTableGrid, type LeagueTableCopy } from "@/components/league-table";
import { LeagueTableScroll } from "@/components/league-table-scroll";
import { Pitch } from "@/components/pitch";
import { t } from "@/lib/i18n";
import { ownRow, type LeagueTable } from "@/lib/table/model";
import type { HomeTactic } from "@/lib/tactics/home-shape";
import { Card, Empty, TileEmpty } from "./cards";
import { Mini, MiniRow } from "./mini";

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
  /** Over both rows (the coaches' Hem): a taller card, so more rows show at once. */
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
        <Empty info={t("home.table.empty.info", "Tabellen visas här när laget är kopplat till Svenska Fotbollförbundet.")}>{t("home.table.empty.short", "Ingen tabell ännu.")}</Empty>
      </Card>
    );
  }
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
        // The table itself, small (TJ, 2026-12-31): club and points, the own
        // team in the middle; a finger scrolls it, a press opens the whole table.
        <Mini>
          <p className="flex shrink-0 justify-between gap-1 text-[10px] leading-none text-muted">
            <span className="truncate">{main.name}</span>
            <span>{t("home.table.pointsShort", "P")}</span>
          </p>
          <LeagueTableScroll label={main.name} className="relative z-[2] min-h-0 flex-1 !rounded-none [scrollbar-width:none] [mask-image:linear-gradient(to_bottom,transparent,#000_0.6rem,#000_calc(100%-0.6rem),transparent)]">
            <ol>
              {main.rows.map((r) => (
                <MiniRow key={`${r.position}-${r.team}`} lead={r.position} narrow end={r.points} endTone="text-foreground font-semibold" strong={r.own}>
                  {r.team}
                </MiniRow>
              ))}
            </ol>
          </LeagueTableScroll>
        </Mini>
      }
    >
      <p className="text-xs text-muted">
        {[main.name, earlier ? t("home.table.final", "slutställning {season}").replace("{season}", seasonLabel ?? "") : played ? t("table.afterRounds", "efter {n} omgångar").replace("{n}", String(played)) : null]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {/* The whole table, filling the card (TJ, 2026-12-26): the own team in view,
          the rest a scroll away, gliding back to the own team after a while. */}
      <div className={`home-table relative flex-1 ${tall ? "min-h-80" : "min-h-44"} max-sm:h-[min(26rem,55dvh)]`}>
        <LeagueTableScroll className="absolute inset-0" label={main.name}>
          <LeagueTableGrid table={main} copy={copy} compact stickyHead caption={main.name} />
        </LeagueTableScroll>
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

/**
 * Taktik for the coaches. With `marks` (the coach's Hem, TJ 2026-12-25), a
 * player in the line-up who is away shows red and a doubtful one yellow, so
 * the coach sees at once whom to replace.
 */
export function TacticsCard({
  base,
  tactic,
  marks,
}: {
  base: string;
  tactic: HomeTactic | null;
  marks?: ReadonlyMap<string, "unavailable" | "limited">;
}) {
  const title = t("home.tactics.title", "Taktik");
  const href = `${base}/taktik`;
  const link = t("home.tactics.link", "Till taktiken");
  if (!tactic) {
    return (
      <Card title={title} href={href} linkLabel={link} icon="tactics" compact={<TileEmpty>{t("home.tactics.tileEmpty", "Ingen taktik än")}</TileEmpty>}>
        <Empty info={t("home.tactics.empty.info", "Gör en laguppställning under Taktik, så syns den här.")}>{t("home.tactics.empty.short", "Ingen taktik ännu.")}</Empty>
      </Card>
    );
  }
  const placed = tactic.spots.filter((s) => s.player).length;
  const mark = (id: string | null) => (id ? marks?.get(id) ?? null : null);
  const missing = tactic.spots.filter((s) => mark(s.playerId) === "unavailable").length;
  return (
    <Card
      title={title}
      href={href}
      linkLabel={link}
      icon="tactics"
      compactFill
      compact={
        // The phone (TJ, 2026-12-30): the shape only, a number in each dot, no names; red for a player who is away.
        <div className="flex min-h-0 flex-1 flex-col gap-1">
          <p className="truncate text-[11px] text-muted">
            {tactic.formation}
            {missing > 0 && <span className="font-semibold text-danger"> · {missing} borta</span>}
          </p>
          <div className="relative min-h-0 flex-1">
            <div className="absolute inset-0">
              <Pitch label={t("home.tactics.pitch", "Laguppställningen i {name}").replace("{name}", tactic.name)} orientation="vertical" stretch>
                {tactic.spots.map((s) => {
                  const m = mark(s.playerId);
                  return (
                    <span
                      key={s.key}
                      className={`absolute flex size-[18px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[9px] font-bold text-on-scale shadow ring-1 ring-white/90 ${
                        m === "unavailable" ? "bg-scale-low ring-2 ring-danger" : m === "limited" ? "bg-scale-mid" : "bg-scale-high"
                      }`}
                      style={{ left: `${s.x}%`, top: `${s.y}%` }}
                      title={s.player ?? s.label}
                    >
                      {s.shirt ?? ""}
                    </span>
                  );
                })}
              </Pitch>
            </div>
          </div>
        </div>
      }
    >
      <p className="text-xs text-muted">
        {[tactic.name, tactic.formation, placed ? null : t("home.tactics.noPlayers", "inga spelare utsatta")].filter(Boolean).join(" · ")}
        {missing > 0 && (
          <span className="font-semibold text-danger">
            {" · "}
            {(missing === 1 ? t("home.tactics.missingOne", "1 i elvan är borta") : t("home.tactics.missingMany", "{n} i elvan är borta")).replace("{n}", String(missing))}
          </span>
        )}
      </p>
      {/* Standing up, the goalkeeper at the bottom, as high as the two cards beside it. */}
      <div className="relative min-h-64 flex-1">
        <div className="absolute inset-0">
          <Pitch label={t("home.tactics.pitch", "Laguppställningen i {name}").replace("{name}", tactic.name)} orientation="vertical" stretch>
            {tactic.spots.map((s) => {
              const m = mark(s.playerId);
              const note = m === "unavailable" ? t("home.tactics.away", "borta") : m === "limited" ? t("home.tactics.doubtful", "osäker") : null;
              return (
                <span
                  key={s.key}
                  className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5"
                  style={{ left: `${s.x}%`, top: `${s.y}%` }}
                  title={note ? `${s.label}, ${note}` : s.label}
                  data-mark={m ?? undefined}
                >
                  <span
                    className={`flex items-center justify-center rounded-full text-[11px] font-bold text-on-scale shadow ${
                      m === "unavailable"
                        ? "size-8 bg-scale-low ring-[3px] ring-danger"
                        : m === "limited"
                          ? "size-7 bg-scale-mid ring-2 ring-white/90"
                          : "size-7 bg-scale-high ring-2 ring-white/90"
                    }`}
                  >
                    {m === "unavailable" ? "!" : (s.shirt ?? "")}
                  </span>
                  <span
                    className={`max-w-24 truncate rounded px-1 text-[10px] font-medium leading-tight text-white ${m === "unavailable" ? "bg-danger" : "bg-black/45"}`}
                  >
                    {s.player ?? s.label}
                    {note && <span className="sr-only">, {note}</span>}
                  </span>
                </span>
              );
            })}
          </Pitch>
        </div>
      </div>
    </Card>
  );
}
