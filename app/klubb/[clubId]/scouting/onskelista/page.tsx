import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { InfoLine, InfoTip } from "@/components/info-tip";
import { t } from "@/lib/i18n";
import { POSITION_GROUP_LABELS } from "@/lib/playing-idea/attributes";
import { shortDay } from "@/lib/staff-tabs/assignments";
import { loadScouted, loadSubmissions, requireStaffTab } from "@/lib/staff-tabs/data";
import { loadReportSide } from "@/lib/staff-tabs/report-view";
import { WishlistButton } from "../rapporter/wishlist-button";
import { keepPage } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Önskelista – ${APP_NAME}` };

// Scouting › Önskelista (TJ, 2026-12-26): the players the sporting director
// has approved after the reports and answers back and forth, gathered in one
// place with what was said about them. It is the same list as the players
// marked "Aktuell för värvning" on the player board, so there are never two
// lists for the same thing.
export default function WishlistPage({ params }: PageProps<"/klubb/[clubId]/scouting/onskelista">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Wishlist params={params} />
    </Suspense>
  );
}

const card = "card flex min-w-0 flex-col gap-3 p-4";
const chip = "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-semibold";

async function Wishlist({ params }: Pick<PageProps<"/klubb/[clubId]/scouting/onskelista">, "params">) {
  const { clubId } = await params;
  return <WishlistKept clubId={clubId} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function WishlistKept({ clubId }: { clubId: string }) {
  "use cache: private";
  keepPage();
  const context = await requireStaffTab(clubId);
  if (!context?.access.scouting) notFound();
  const { supabase, team, userId } = context;
  const [view, scouted, submissions] = await Promise.all([loadReportSide(supabase, clubId, userId), loadScouted(supabase, team.id), loadSubmissions(supabase, team.id)]);
  const base = `/klubb/${clubId}`;
  const year = new Date().getFullYear();
  const players = scouted.filter((p) => p.status === "target");
  const groups = Object.entries(POSITION_GROUP_LABELS)
    .map(([group, label]) => ({ group, label, players: players.filter((p) => p.group === group) }))
    .filter((g) => g.players.length > 0);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold">{t("scouting.wishlist.title", "Önskelista")}</h1>
          <InfoTip label={t("common.aboutPage", "Om sidan")}>
            {t(
              "scouting.wishlist.lead",
              "Spelarna som sportchefen har godkänt, med rapporterna och svaren samlade. Samma spelare står som Aktuell för värvning på spelartavlan.",
            )}
          </InfoTip>
        </div>
      </div>
      {groups.length === 0 ? (
        <section className={card}>
          <InfoLine
            className="text-sm text-muted"
            text={t("scouting.wishlist.empty.short", "Inga spelare än.")}
            info={
              view.side === "director"
                ? t("scouting.wishlist.emptyDirector.info", "Tryck på Lägg på önskelistan vid en scoutrapport under Rapporter när alla är överens.")
                : t("scouting.wishlist.empty.info", "Sportchefen lägger spelare här när alla är överens.")
            }
          />
        </section>
      ) : (
        <div className="grid items-stretch gap-4 md:grid-cols-2 xl:grid-cols-3">
          {groups.map((g) => (
            <section key={g.group} aria-labelledby={`g-${g.group}`} className={card}>
              <h2 id={`g-${g.group}`} className="text-lg font-semibold">
                {g.label} ({g.players.length})
              </h2>
              <ul className="flex flex-col">
                {g.players.map((p) => {
                  const sent = submissions.filter((s) => s.player?.id === p.id);
                  const lastReply = sent.flatMap((s) => s.replies).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
                  const latest = [...p.reports].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
                  return (
                    <li key={p.id} className="flex flex-col gap-1.5 border-b border-border py-3 last:border-b-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`${base}/scouting/${p.id}`} className="min-w-0 font-semibold text-primary-ink underline [overflow-wrap:anywhere]">
                          {p.fullName}
                        </Link>
                        <span className="text-xs text-muted">
                          {[p.birthYear ? `${year - p.birthYear} år` : null, p.currentClub].filter(Boolean).join(" · ")}
                        </span>
                        {p.targetYear && <span className={`${chip} bg-surface-muted`}>Inför {p.targetYear}</span>}
                      </div>
                      {latest?.summary && (
                        <p className="max-w-prose text-sm text-muted">
                          ”{latest.summary}” <span className="text-xs">({latest.authorName})</span>
                        </p>
                      )}
                      {lastReply && (
                        <p className="max-w-prose border-s-2 border-primary/50 ps-3 text-sm [overflow-wrap:anywhere]">
                          <span className="block text-xs text-muted">
                            {lastReply.sentByName} · {shortDay(lastReply.createdAt)}
                          </span>
                          {lastReply.message}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                        <span className="text-xs text-muted">
                          {p.reports.length} {p.reports.length === 1 ? "rapport" : "rapporter"} · {sent.length} skickade till sportchefen
                        </span>
                        {view.side === "director" && <WishlistButton clubId={clubId} playerId={p.id} on={false} />}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
