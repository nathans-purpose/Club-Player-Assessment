import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isUuid } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { POSITION_GROUP_LABELS } from "@/lib/playing-idea/attributes";
import { shortDay } from "@/lib/staff-tabs/assignments";
import { loadScouted, loadSendRights, loadSubmissions, requireStaffTab } from "@/lib/staff-tabs/data";
import { isSubmissionKind, SUBMISSION_KIND_LABELS, type Submission } from "@/lib/staff-tabs/submissions";
import { ReadButton } from "./read-button";
import { SendForm } from "./send-form";

export const metadata: Metadata = { title: `Rapporter – ${APP_NAME}` };

// Scouting › Rapporter (TJ, 2026-12-25): the recruitment team sends scout
// reports and analyses to the sporting director, who reads them here. The
// way back from Uppdrag.
export default function ReportsPage({ params, searchParams }: PageProps<"/klubb/[clubId]/scouting/rapporter">) {
  return (
    <Suspense fallback={<p className="text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Reports params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const card = "card flex min-w-0 flex-col gap-3 p-4";
const chip = "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-semibold";
const link = "inline-flex min-h-9 items-center text-sm font-medium text-primary-ink underline";
const primary =
  "inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 font-semibold text-on-primary hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";

async function Reports({ params, searchParams }: Pick<PageProps<"/klubb/[clubId]/scouting/rapporter">, "params" | "searchParams">) {
  const { clubId } = await params;
  const query = await searchParams;
  const context = await requireStaffTab(clubId);
  if (!context?.access.scouting) notFound();
  const { supabase, team, userId } = context;
  const [rights, submissions, scouted, { data: opponentRows }] = await Promise.all([
    loadSendRights(supabase, clubId, userId, context.role === "admin"),
    loadSubmissions(supabase, team.id),
    loadScouted(supabase, team.id),
    supabase.from("opponent_reports").select("id, opponent, against, played_on").eq("team_id", team.id).order("played_on", { ascending: false }).limit(30),
  ]);
  const base = `/klubb/${clubId}`;
  const director = rights.canDirect;
  const canSend = rights.canSend;

  // A link from a player or a live report opens the form ready filled.
  const pick = (v: string | string[] | undefined) => (typeof v === "string" && isUuid(v) ? v : "");
  const kindParam = typeof query.typ === "string" && isSubmissionKind(query.typ) ? query.typ : null;
  const playerId = pick(query.spelare);
  const opponentId = pick(query.motstandare);
  const initial = {
    kind: kindParam ?? (opponentId ? "opponent" : "player"),
    playerId,
    reportId: pick(query.rapport) || (scouted.find((p) => p.id === playerId)?.reports.find((r) => r.authorId === userId)?.id ?? ""),
    opponentId,
  } as const;
  const players = scouted
    .filter((p) => p.status !== "closed" || p.id === playerId)
    .map((p) => ({
      id: p.id,
      label: [p.fullName, POSITION_GROUP_LABELS[p.group], p.currentClub].filter(Boolean).join(" · "),
      // Your own reports first.
      reports: [...p.reports]
        .sort((a, b) => Number(b.authorId === userId) - Number(a.authorId === userId))
        .map((r) => ({ id: r.id, label: [r.authorName, r.watchedOn ?? r.createdAt.slice(0, 10), r.matchLabel].filter(Boolean).join(" · ") })),
    }));
  const opponents = (opponentRows ?? []).map((o) => ({
    id: o.id as string,
    label: [o.opponent as string, o.against ? `mot ${o.against as string}` : null, o.played_on as string].filter(Boolean).join(" · "),
  }));

  const unread = submissions.filter((s) => !s.readAt);
  const read = submissions.filter((s) => s.readAt);
  const mine = submissions.filter((s) => s.sentBy === userId);

  function item(s: Submission, { forDirector }: { forDirector: boolean }) {
    return (
      <li key={s.id} className="flex flex-col gap-1.5 border-b border-border py-3 last:border-b-0">
        <div className="flex flex-wrap items-center gap-2">
          {forDirector && !s.readAt && <span className="size-2 shrink-0 rounded-full bg-danger" aria-label="Oläst" />}
          <span className={`${chip} bg-surface-muted`}>{SUBMISSION_KIND_LABELS[s.kind]}</span>
          <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{s.title}</span>
          <span className="text-xs text-muted">
            {forDirector ? `${s.sentByName} · ` : ""}
            {shortDay(s.createdAt)}
          </span>
          {!forDirector && (
            <span className={`${chip} ms-auto ${s.readAt ? "bg-scale-high/25 text-primary-ink" : "bg-surface-muted text-muted"}`}>
              {s.readAt ? `Läst av ${s.readByName}` : "Inte läst än"}
            </span>
          )}
        </div>
        {s.message && <p className="max-w-prose whitespace-pre-line text-sm [overflow-wrap:anywhere]">{s.message}</p>}
        {s.report?.summary && !s.message && <p className="max-w-prose text-sm text-muted">”{s.report.summary}”</p>}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {s.player && (
            <Link href={`${base}/scouting/${s.player.id}`} className={link}>
              {s.report ? "Läs rapporten" : "Öppna spelaren"}
            </Link>
          )}
          {s.opponent && (
            <Link href={`${base}/matcher/motstandare/${s.opponent.id}`} className={link}>
              Öppna liverapporten
            </Link>
          )}
          {forDirector && <ReadButton clubId={clubId} id={s.id} read={!s.readAt} label={s.readAt ? "Markera oläst" : "Markera läst"} />}
        </div>
      </li>
    );
  }

  const inboxGrid = (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <section aria-labelledby="unread" className={card}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="unread" className="text-lg font-semibold">
            {t("scouting.reports.unread", "Nya")} ({unread.length})
          </h2>
          {unread.length > 1 && <ReadButton clubId={clubId} id={null} read label="Markera alla som lästa" />}
        </div>
        {unread.length === 0 ? (
          <p className="text-sm text-muted">{t("scouting.reports.noneUnread", "Inget nytt från rekryteringsteamet.")}</p>
        ) : (
          <ul>{unread.map((s) => item(s, { forDirector: true }))}</ul>
        )}
      </section>
      <section aria-labelledby="read" className={card}>
        <h2 id="read" className="text-lg font-semibold">
          {t("scouting.reports.read", "Lästa")} ({read.length})
        </h2>
        {read.length === 0 ? (
          <p className="text-sm text-muted">{t("scouting.reports.noneRead", "Inget läst än.")}</p>
        ) : (
          <ul>{read.slice(0, 30).map((s) => item(s, { forDirector: true }))}</ul>
        )}
      </section>
    </div>
  );
  const sendGrid = (
    <div id="skicka" className="grid scroll-mt-4 items-start gap-4 lg:grid-cols-[1.2fr_1fr]">
      <section aria-labelledby="send" className={card}>
        <h2 id="send" className="text-lg font-semibold">
          {t("scouting.reports.send", "Skicka till sportchefen")}
        </h2>
        <SendForm key={`${initial.kind}-${playerId}-${opponentId}`} clubId={clubId} players={players} opponents={opponents} initial={initial} />
      </section>
      <section aria-labelledby="sent" className={card}>
        <h2 id="sent" className="text-lg font-semibold">
          {t("scouting.reports.sent", "Du har skickat")} ({mine.length})
        </h2>
        {mine.length === 0 ? (
          <p className="text-sm text-muted">{t("scouting.reports.noneSent", "Inget skickat än.")}</p>
        ) : (
          <ul>{mine.slice(0, 30).map((s) => item(s, { forDirector: false }))}</ul>
        )}
      </section>
    </div>
  );
  // Someone who both reads and sends (an admin, or a sporting director who is
  // also in the recruitment team) gets the form first when they came to send
  // something, otherwise the inbox first.
  const cameToSend = Boolean(playerId || opponentId || kindParam);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{t("scouting.reports.title", "Rapporter")}</h1>
          <p className="max-w-prose text-muted">
            {director
              ? t("scouting.reports.leadDirector", "Scoutrapporter och analyser som rekryteringsteamet har skickat till dig.")
              : t("scouting.reports.leadScout", "Skicka en scoutrapport eller en analys till sportchefen när du är klar.")}
          </p>
        </div>
        {director && canSend && !cameToSend && (
          <a href="#skicka" className={primary}>
            {t("scouting.reports.sendButton", "Skicka en rapport")}
          </a>
        )}
      </div>

      {director && canSend ? (
        cameToSend ? (
          <>
            {sendGrid}
            {inboxGrid}
          </>
        ) : (
          <>
            {inboxGrid}
            {sendGrid}
          </>
        )
      ) : director ? (
        inboxGrid
      ) : (
        sendGrid
      )}
    </div>
  );
}
