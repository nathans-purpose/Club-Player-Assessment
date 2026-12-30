import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isUuid } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { InfoLine, InfoTip } from "@/components/info-tip";
import { t } from "@/lib/i18n";
import { POSITION_GROUP_LABELS } from "@/lib/playing-idea/attributes";
import { shortDay } from "@/lib/staff-tabs/assignments";
import { loadRecipientOptions, loadScouted, loadSubmissions, requireStaffTab } from "@/lib/staff-tabs/data";
import { loadReportSide } from "@/lib/staff-tabs/report-view";
import { incomingReplies, isSubmissionKind, SUBMISSION_KIND_LABELS, type Submission, type SubmissionReply } from "@/lib/staff-tabs/submissions";
import { ForwardForm } from "./forward-form";
import { ReadButton } from "./read-button";
import { ReplyForm } from "./reply-form";
import { SideSwitch } from "./side-switch";
import { WishlistButton } from "./wishlist-button";
import { SendForm } from "./send-form";
import { keepPage, type SearchQuery } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Rapporter – ${APP_NAME}` };

// Scouting › Rapporter (TJ, 2026-12-25): the recruitment team sends scout
// reports and analyses to the sporting director, who reads and answers them
// here. Two sides behind one tab (TJ, 2026-12-26): the sporting director's
// (read, answer) and the recruitment team's (send, see your own, get the
// answers). See lib/staff-tabs/report-view.
export default function ReportsPage({ params, searchParams }: PageProps<"/klubb/[clubId]/scouting/rapporter">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Reports params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const card = "card flex min-w-0 flex-col gap-3 p-4";
const chip = "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-semibold";
const link = "inline-flex min-h-9 items-center text-sm font-medium text-primary-ink underline";

async function Reports({ params, searchParams }: Pick<PageProps<"/klubb/[clubId]/scouting/rapporter">, "params" | "searchParams">) {
  const { clubId } = await params;
  return <ReportsKept clubId={clubId} query={{ ...(await searchParams) }} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function ReportsKept({ clubId, query }: { clubId: string; query: SearchQuery }) {
  "use cache: private";
  keepPage();
  const context = await requireStaffTab(clubId);
  if (!context) notFound();
  const { supabase, team, userId } = context;
  const [view, submissions, scouted, { data: opponentRows }, recipients] = await Promise.all([
    loadReportSide(supabase, clubId, userId),
    loadSubmissions(supabase, team.id),
    loadScouted(supabase, team.id),
    supabase.from("opponent_reports").select("id, opponent, against, played_on").eq("team_id", team.id).order("played_on", { ascending: false }).limit(30),
    loadRecipientOptions(supabase, clubId),
  ]);
  // Someone a report was sent to reads it here even without Scouting in their menu.
  if (!context.access.scouting && !view.canDirect) notFound();
  const scouting = context.access.scouting;
  const opponentsAccess = context.access.opponents;
  const base = `/klubb/${clubId}`;
  const director = view.side === "director";
  const wished = new Set(scouted.filter((p) => p.status === "target").map((p) => p.id));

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

  // Your inbox: what was sent to your roles, also by yourself in another role.
  const inbox = submissions.filter((s) => s.toMe);
  const unread = inbox.filter((s) => !s.readByMe);
  const read = inbox.filter((s) => s.readByMe);
  const mine = submissions.filter((s) => s.sentBy === userId);
  const answers = incomingReplies(submissions, userId, view.isScout);
  const newAnswers = answers.filter((r) => !r.read);
  const oldAnswers = answers.filter((r) => r.read);

  function replyLine(r: SubmissionReply, s: Submission) {
    const to = r.audience === "team" ? "hela rekryteringsteamet" : s.sentBy === userId ? "dig" : s.sentByName;
    return (
      <li key={r.id} className="flex flex-col gap-0.5 border-s-2 border-primary/50 ps-3">
        <span className="text-xs text-muted">
          {r.sentBy === userId ? "Ditt svar" : `Svar från ${r.sentByName}`} till {to} · {shortDay(r.createdAt)}
        </span>
        <p className="max-w-prose whitespace-pre-line text-sm [overflow-wrap:anywhere]">{r.message}</p>
      </li>
    );
  }

  function links(s: Submission) {
    return (
      <>
        {scouting && s.player && (
          <Link href={`${base}/scouting/${s.player.id}`} className={link}>
            {s.report ? "Läs rapporten" : "Öppna spelaren"}
          </Link>
        )}
        {opponentsAccess && s.opponent && (
          <Link href={`${base}/matcher/motstandare/${s.opponent.id}`} className={link}>
            Öppna liverapporten
          </Link>
        )}
      </>
    );
  }

  // "Till Sportchefen" and, when passed on, "Vidare till Huvudtränaren av Mats Lind".
  function recipientLine(s: Submission) {
    if (s.recipients.length === 0) return null;
    const first = s.recipients.filter((r) => r.addedBy === s.sentBy);
    const later = s.recipients.filter((r) => r.addedBy !== s.sentBy);
    const byWho = new Map<string, string[]>();
    for (const r of later) {
      const who = r.addedBy === userId ? "dig" : r.addedByName;
      byWho.set(who, [...(byWho.get(who) ?? []), r.label]);
    }
    return (
      <p className="text-xs text-muted">
        {first.length > 0 && <>Till {first.map((r) => r.label).join(", ")}</>}
        {[...byWho].map(([who, labels]) => (
          <span key={who}>
            {first.length > 0 ? " · " : ""}Skickad vidare till {labels.join(", ")} av {who}
          </span>
        ))}
      </p>
    );
  }

  function item(s: Submission, { forDirector }: { forDirector: boolean }) {
    return (
      <li key={s.id} className="flex flex-col gap-1.5 border-b border-border py-3 last:border-b-0">
        <div className="flex flex-wrap items-center gap-2">
          {forDirector && !s.readByMe && <span className="size-2 shrink-0 rounded-full bg-danger" aria-label="Oläst" />}
          <span className={`${chip} bg-surface-muted`}>{SUBMISSION_KIND_LABELS[s.kind]}</span>
          <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{s.title}</span>
          <span className="text-xs text-muted">
            {forDirector ? `${s.sentByName} · ` : ""}
            {shortDay(s.createdAt)}
          </span>
          {forDirector && s.player && wished.has(s.player.id) && <span className={`${chip} bg-scale-high/25 text-primary-ink`}>På önskelistan</span>}
          {!forDirector && (
            <span className={`${chip} ms-auto ${s.readers.length ? "bg-scale-high/25 text-primary-ink" : "bg-surface-muted text-muted"}`}>
              {s.readers.length ? `Läst av ${s.readers.join(", ")}` : "Inte läst än"}
            </span>
          )}
        </div>
        {recipientLine(s)}
        {s.message && <p className="max-w-prose whitespace-pre-line text-sm [overflow-wrap:anywhere]">{s.message}</p>}
        {s.report?.summary && !s.message && <p className="max-w-prose text-sm text-muted">”{s.report.summary}”</p>}
        {s.replies.length > 0 && <ul className="flex flex-col gap-2 py-1">{s.replies.map((r) => replyLine(r, s))}</ul>}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {links(s)}
          {forDirector && <ReplyForm clubId={clubId} submissionId={s.id} senderName={s.sentByName} />}
          {forDirector && (
            <ForwardForm clubId={clubId} submissionId={s.id} options={recipients.filter((o) => !o.roleIds.every((id) => s.recipients.some((r) => r.roleId === id)))} />
          )}
          {forDirector && view.canWishlist && s.player && !wished.has(s.player.id) && <WishlistButton clubId={clubId} playerId={s.player.id} />}
          {forDirector && <ReadButton clubId={clubId} id={s.id} read={!s.readByMe} label={s.readByMe ? "Markera oläst" : "Markera läst"} />}
        </div>
      </li>
    );
  }

  function answer(r: (typeof answers)[number]) {
    return (
      <li key={r.id} className="flex flex-col gap-1.5 border-b border-border py-3 last:border-b-0">
        <div className="flex flex-wrap items-center gap-2">
          {!r.read && <span className="size-2 shrink-0 rounded-full bg-danger" aria-label="Oläst" />}
          <span className={`${chip} ${r.toMe ? "bg-primary/15 text-primary-ink" : "bg-surface-muted"}`}>{r.toMe ? "Till dig" : "Till hela teamet"}</span>
          <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">Svar på: {r.submission.title}</span>
          <span className="text-xs text-muted">
            {r.sentByName} · {shortDay(r.createdAt)}
          </span>
        </div>
        <p className="max-w-prose whitespace-pre-line text-sm [overflow-wrap:anywhere]">{r.message}</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {links(r.submission)}
          <ReadButton clubId={clubId} id={r.id} reply read={!r.read} label={r.read ? "Markera oläst" : "Markera läst"} />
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
          <InfoLine
            className="text-sm text-muted"
            text={t("scouting.reports.noneUnread.short", "Inget nytt.")}
            info={t("scouting.reports.noneUnread.info", "Rapporter som skickas till dig hamnar här.")}
          />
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
  const answersGrid = (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <section aria-labelledby="answers-new" className={card}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="answers-new" className="text-lg font-semibold">
            {t("scouting.reports.answersNew", "Nya svar")} ({newAnswers.length})
          </h2>
          {newAnswers.length > 1 && <ReadButton clubId={clubId} id={null} reply read label="Markera alla som lästa" />}
        </div>
        {newAnswers.length === 0 ? (
          <InfoLine
            className="text-sm text-muted"
            text={t("scouting.reports.noAnswers.short", "Inga nya svar.")}
            info={t("scouting.reports.noAnswers.info", "När någon svarar på en rapport du har skickat hamnar svaret här.")}
          />
        ) : (
          <ul>{newAnswers.map(answer)}</ul>
        )}
      </section>
      <section aria-labelledby="answers-read" className={card}>
        <h2 id="answers-read" className="text-lg font-semibold">
          {t("scouting.reports.answersRead", "Lästa svar")} ({oldAnswers.length})
        </h2>
        {oldAnswers.length === 0 ? (
          <p className="text-sm text-muted">{t("scouting.reports.noneRead", "Inget läst än.")}</p>
        ) : (
          <ul>{oldAnswers.slice(0, 30).map(answer)}</ul>
        )}
      </section>
    </div>
  );
  const sendGrid = (
    <div id="skicka" className="grid scroll-mt-4 items-start gap-4 lg:grid-cols-[1.2fr_1fr]">
      <section aria-labelledby="send" className={card}>
        <h2 id="send" className="text-lg font-semibold">
          {t("scouting.reports.send", "Skicka internt")}
        </h2>
        <SendForm
          key={`${initial.kind}-${playerId}-${opponentId}`}
          clubId={clubId}
          players={players}
          opponents={opponents}
          recipients={recipients}
          initial={initial}
        />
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
  // Coming from a player or a live report means coming to send something.
  const cameToSend = Boolean(playerId || opponentId || kindParam);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold">{t("scouting.reports.title", "Rapporter")}</h1>
            <InfoTip label={t("common.aboutPage", "Om sidan")}>
              {director
                ? t("scouting.reports.leadDirector", "Scoutrapporter och analyser som rekryteringsteamet har skickat till dig. Svara den som skickade, eller skicka rapporten vidare.")
                : t("scouting.reports.leadScout", "Skicka en scoutrapport eller en analys internt, till sportchefen, tränarna eller styrelsen. Svaren hamnar här.")}
            </InfoTip>
          </div>
        </div>
        {view.switchTo && (
          <SideSwitch
            clubId={clubId}
            to={view.switchTo.side}
            area={view.switchTo.area}
            label={view.switchTo.side === "team" ? t("scouting.reports.toTeam", "Visa rekryteringsteamets vy") : t("scouting.reports.toDirector", "Visa det som skickats till dig")}
          />
        )}
      </div>
      {director ? (
        inboxGrid
      ) : cameToSend ? (
        <>
          {sendGrid}
          {answersGrid}
        </>
      ) : (
        <>
          {answersGrid}
          {sendGrid}
        </>
      )}
    </div>
  );
}
