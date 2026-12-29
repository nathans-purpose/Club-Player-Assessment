import Link from "next/link";
import { requireClubMember } from "@/lib/assessment/data";
import { t } from "@/lib/i18n";
import { loadAttachables, loadAttachmentViews } from "@/lib/messages/attachments";
import {
  loadMentionPages,
  loadMentionPlayers,
  loadMessages,
  loadOpenRequests,
  loadPeople,
  loadThreadRequests,
  loadThreads,
  readerReach,
  type Request,
} from "@/lib/messages/data";
import { ATTACHMENT_KIND_LABEL, canOpenAttachment } from "@/lib/messages/access";
import { attachmentKey, parseAttachmentKey, parseBody, plainText, type AttachmentRef } from "@/lib/messages/tokens";
import { loadClubNav } from "@/lib/navigation/data";
import { parseSnapshot, type Snapshot } from "@/lib/messages/snapshot-model";
import { RegiaSymbol } from "@/components/brand";
import { loadMySupport, loadSupportMessages, loadSupportPreviews } from "@/lib/support/data";
import { SnapshotOpener } from "./snapshot-view";
import { MarkRegiaRead, RegiaClosed, RegiaReply } from "./regia";
import { AttachmentIcon, Composer, MarkRead, NewThread, RequestDoneButton, ThreadRefresh } from "./composer";

// Meddelanden (TJ, 2026-12-28): conversations between the club's staff. A
// message can name a player with @ (pressing the name opens the player's
// profile), a page with # (pressing it opens the page), and send a training
// plan or a tactic along, so a colleague can jump straight to what needs
// doing. Shown as its own page, or as a layer over the page one is on.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const timeFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", hour: "2-digit", minute: "2-digit" });
const dayFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", day: "numeric", month: "short" });
const dayKey = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", year: "numeric", month: "2-digit", day: "2-digit" });

/** "14:05" today, else "3 jan." */
function when(iso: string, now: Date) {
  const d = new Date(iso);
  return dayKey.format(d) === dayKey.format(now) ? timeFormat.format(d) : dayFormat.format(d);
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

export async function MessagesView({
  clubId,
  query,
  overlay = false,
}: {
  clubId: string;
  query: Record<string, string | string[] | undefined>;
  /** In the layer over a page: links change the address without a new history step, so closing goes back. */
  overlay?: boolean;
}) {
  const context = await requireClubMember(clubId);
  const { supabase, userId } = context;
  const [nav, people, players] = await Promise.all([loadClubNav(clubId), loadPeople(supabase, clubId), loadMentionPlayers(context)]);
  const pages = loadMentionPages(nav?.menu);
  const reach = readerReach(nav, Boolean(context.team));
  const [threads, openRequests, regia] = await Promise.all([
    loadThreads(supabase, clubId, userId, people),
    loadOpenRequests(supabase, clubId, userId),
    // Meddelanden från Regia: the person's own, in every club they are in.
    loadMySupport(supabase, userId),
  ]);
  const now = new Date();

  const wantedRegia = typeof query.regia === "string" && UUID.test(query.regia) ? query.regia.toLowerCase() : null;
  const openRegia = wantedRegia ? (regia.find((c) => c.id === wantedRegia) ?? null) : null;
  const wanted = typeof query.t === "string" && UUID.test(query.t) ? query.t.toLowerCase() : null;
  const open = !openRegia && wanted ? (threads.find((th) => th.id === wanted) ?? null) : null;
  const writing = !open && !openRegia && (query.ny === "1" || (threads.length === 0 && regia.length === 0));
  const [regiaPreviews, regiaMessages] = await Promise.all([
    loadSupportPreviews(
      supabase,
      regia.map((c) => c.id),
    ),
    openRegia ? loadSupportMessages(supabase, openRegia.id) : Promise.resolve([]),
  ]);
  const to = typeof query.till === "string" && UUID.test(query.till) ? query.till.toLowerCase() : null;
  const [messages, attachables, requests] = await Promise.all([
    open ? loadMessages(supabase, open.id) : Promise.resolve([]),
    open || writing ? loadAttachables(context, reach) : Promise.resolve([]),
    open ? loadThreadRequests(supabase, open.id) : Promise.resolve([] as Request[]),
  ]);
  const requestById = new Map(requests.map((r) => [r.id, r]));
  const today = dayKey.format(now);
  // What the messages on screen send along, as the reader may see it now.
  const refs: AttachmentRef[] = messages.flatMap((m) => parseBody(m.body).flatMap((s) => (s.kind === "attachment" ? [s] : [])));
  const [attachmentViews, snapshotRows] = await Promise.all([
    loadAttachmentViews(context, refs, reach),
    // "Skicka som bild": read-only copies kept with the messages on screen.
    refs.length && open
      ? supabase
          .from("message_snapshots")
          .select("message_id, attachment_key, data")
          .eq("thread_id", open.id)
          .then((r) => r.data ?? [])
      : Promise.resolve([] as { message_id: string; attachment_key: string; data: unknown }[]),
  ]);
  const snapshots = new Map<string, Snapshot>();
  for (const r of snapshotRows as { message_id: string; attachment_key: string; data: unknown }[]) {
    const snap = parseSnapshot(r.data);
    if (snap) snapshots.set(`${r.message_id}|${r.attachment_key}`, snap);
  }
  const bifoga = (Array.isArray(query.bifoga) ? query.bifoga : query.bifoga ? [query.bifoga] : [])
    .flatMap((k) => {
      const ref = parseAttachmentKey(k);
      return ref ? [attachmentKey(ref)] : [];
    })
    .filter((k) => attachables.some((a) => a.key === k));

  // The reader's own links: players on teams they may open, pages in their menu.
  const myPlayers = new Set(players.map((p) => p.id));
  const myPages = new Set(pages.map((p) => p.path));
  const names = new Map(people.map((p) => [p.id, p.name]));
  const base = `/klubb/${clubId}/meddelanden`;
  const others = people.filter((p) => p.id !== userId);
  const title = (th: (typeof threads)[number]) => th.subject || th.people.map((p) => p.name).join(", ") || t("messages.onlyYou", "Bara du");

  const linkClass =
    "rounded-md bg-primary/12 px-1 font-semibold text-primary-ink underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-primary-ink";

  return (
    <div data-phone-full={overlay ? undefined : true} className={`${overlay ? "" : "max-sm:[&_[data-overlay-head]]:pr-[6.5rem] max-sm:[&_[data-overlay-head]]:pl-16 "}grid gap-(--home-gap) max-lg:flex max-lg:min-h-0 max-lg:flex-1 max-lg:flex-col lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)]`}>
      {/* The conversations. On a phone they give way to the open one. */}
      <section
        aria-labelledby="messages-title"
        className={`card flex min-h-0 flex-col overflow-hidden rounded-2xl max-lg:flex-1 ${open || writing || openRegia ? "max-lg:hidden" : ""}`}
      >
        <div data-overlay-head className="flex items-center gap-2 border-b border-border px-4 py-3 max-sm:pl-16">
          <h1 id="messages-title" className="text-lg font-bold">
            {t("messages.title", "Meddelanden")}
          </h1>
          <Link
            href={`${base}?ny=1`}
            replace={overlay}
            prefetch={overlay ? false : undefined}
            scroll={false}
            className="ml-auto inline-flex min-h-11 items-center gap-1 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
            data-testid="messages-new"
          >
            <span aria-hidden className="text-lg leading-none">+</span>
            {t("messages.new", "Nytt")}
          </Link>
        </div>
        {regia.length > 0 && (
          <div className="max-h-[40%] shrink-0 overflow-y-auto border-b border-border" data-testid="regia-list">
            <h2 className="px-4 pt-2 text-xs font-semibold text-muted">Från Regia</h2>
            <ul>
              {regia.map((c) => {
                const last = regiaPreviews.get(c.id);
                const current = openRegia?.id === c.id;
                return (
                  <li key={c.id}>
                    <Link
                      href={`${base}?regia=${c.id}`}
                      replace={overlay}
                      prefetch={overlay ? false : undefined}
                      scroll={false}
                      aria-current={current ? "page" : undefined}
                      className={`flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-surface-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-ink ${current ? "bg-primary/10" : ""}`}
                    >
                      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-foreground text-background">
                        <RegiaSymbol className="h-5 w-auto [&_path]:fill-current" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-2">
                          <span className={`truncate text-sm ${c.userUnread ? "font-bold" : "font-semibold"}`}>{c.subject}</span>
                          <span className="ml-auto shrink-0 text-xs text-muted">{when(c.lastMessageAt, now)}</span>
                        </span>
                        <span className={`block truncate text-xs ${c.userUnread ? "font-semibold text-foreground" : "text-muted"}`}>
                          {c.closedAt ? "Stängt · " : ""}
                          {last ? `${last.fromAdmin ? "" : "Du: "}${last.body}` : ""}
                        </span>
                      </span>
                      {c.userUnread && <span className="size-2.5 shrink-0 rounded-full bg-danger" aria-label={t("messages.unread", "Oläst")} />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        <OpenRequests
          toDo={openRequests.toDo}
          waiting={openRequests.waiting}
          names={new Map(people.map((p) => [p.id, p.name]))}
          base={base}
          overlay={overlay}
          today={today}
          current={open?.id ?? null}
        />
        {threads.length ? (
          <ul className="min-h-0 flex-1 overflow-y-auto" data-testid="messages-list">
            {threads.map((th) => {
              const current = open?.id === th.id;
              const preview = th.preview ? plainText(th.preview) : "";
              const by = th.previewBy === userId ? t("messages.you", "Du") : null;
              return (
                <li key={th.id}>
                  <Link
                    href={`${base}?t=${th.id}`}
                    replace={overlay}
                    prefetch={overlay ? false : undefined}
                    scroll={false}
                    aria-current={current ? "page" : undefined}
                    className={`flex min-h-16 items-center gap-3 border-b border-border/60 px-4 py-2.5 hover:bg-surface-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-ink ${current ? "bg-primary/10" : ""}`}
                  >
                    <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/15 text-sm font-bold text-primary-ink">
                      {th.people.length > 1 ? th.people.length + 1 : initials(th.people[0]?.name ?? "?")}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-2">
                        <span className={`truncate text-sm ${th.unread ? "font-bold" : "font-semibold"}`}>{title(th)}</span>
                        <span className="ml-auto shrink-0 text-xs text-muted">{when(th.lastAt, now)}</span>
                      </span>
                      <span className={`block truncate text-xs ${th.unread ? "font-semibold text-foreground" : "text-muted"}`}>
                        {by ? `${by}: ` : ""}
                        {preview}
                      </span>
                    </span>
                    {th.unread && (
                      <span className="size-2.5 shrink-0 rounded-full bg-danger" aria-label={t("messages.unread", "Oläst")} />
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : regia.length ? null : (
          <p className="p-4 text-sm text-muted">{t("messages.empty", "Inga meddelanden än.")}</p>
        )}
      </section>

      {/* The open conversation, or a new one. */}
      <section
        className={`card flex flex-col overflow-hidden rounded-2xl max-lg:min-h-0 max-lg:flex-1 lg:min-h-0 ${open || writing || openRegia ? "" : "max-lg:hidden"}`}
      >
        {openRegia ? (
          <>
            <MarkRegiaRead clubId={clubId} id={openRegia.id} unread={openRegia.userUnread} />
            <ThreadRefresh />
            <div data-overlay-head className="flex items-center gap-2 border-b border-border px-3 py-2.5 max-sm:pl-14 sm:px-4">
              <Link
                href={base}
                replace={overlay}
                prefetch={overlay ? false : undefined}
                scroll={false}
                className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink lg:hidden"
                aria-label={t("messages.back", "Tillbaka till meddelandena")}
              >
                ‹
              </Link>
              <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-foreground text-background">
                <RegiaSymbol className="h-4.5 w-auto [&_path]:fill-current" />
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-base font-bold" data-testid="thread-title">
                  {openRegia.subject}
                </h2>
                <p className="truncate text-xs text-muted">{openRegia.closedAt ? "Från Regia · stängt" : "Från Regia"}</p>
              </div>
            </div>
            <ol className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 py-4 sm:px-4" data-testid="regia-messages">
              {regiaMessages.map((m, i) => {
                const mine = !m.fromAdmin;
                const prev = regiaMessages[i - 1];
                const showName = !mine && (!prev || !prev.fromAdmin || prev.authorId !== m.authorId);
                return (
                  <li key={m.id} className={`flex max-w-[85%] flex-col ${mine ? "items-end self-end" : "items-start self-start"}`}>
                    {showName && (
                      <span className="mb-0.5 px-1 text-xs font-semibold text-muted">{m.authorName ? `${m.authorName}, Regia` : "Regia"}</span>
                    )}
                    <div
                      className={`rounded-2xl px-3.5 py-2 text-sm leading-relaxed break-words whitespace-pre-wrap ${
                        mine ? "rounded-br-md bg-primary text-on-primary" : "rounded-bl-md bg-surface-muted"
                      }`}
                    >
                      {m.body}
                    </div>
                    <time dateTime={m.createdAt} className="mt-0.5 px-1 text-[0.6875rem] text-muted">
                      {when(m.createdAt, now)}
                    </time>
                  </li>
                );
              })}
            </ol>
            {openRegia.closedAt ? <RegiaClosed /> : <RegiaReply clubId={clubId} id={openRegia.id} />}
          </>
        ) : open ? (
          <>
            <MarkRead clubId={clubId} threadId={open.id} unread={open.unread} />
            <ThreadRefresh clubId={clubId} lastAt={threads.reduce((max, th) => (th.lastAt > max ? th.lastAt : max), open.lastAt)} />
            <div data-overlay-head className="flex items-center gap-2 border-b border-border px-3 py-2.5 max-sm:pl-14 sm:px-4">
              <Link
                href={base}
                replace={overlay}
                prefetch={overlay ? false : undefined}
                scroll={false}
                className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink lg:hidden"
                aria-label={t("messages.back", "Tillbaka till meddelandena")}
              >
                ‹
              </Link>
              <div className="min-w-0">
                <h2 className="truncate text-base font-bold" data-testid="thread-title">
                  {title(open)}
                </h2>
                <p className="truncate text-xs text-muted">
                  {open.subject || open.people.length > 1
                    ? open.people.map((p) => (p.role ? `${p.name} (${p.role})` : p.name)).join(", ")
                    : open.people[0]?.role}
                </p>
              </div>
            </div>
            <ol className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 py-4 sm:px-4" data-testid="thread-messages">
              {messages.map((m, i) => {
                const mine = m.authorId === userId;
                const prev = messages[i - 1];
                const showName = !mine && prev?.authorId !== m.authorId;
                return (
                  <li key={m.id} className={`flex max-w-[85%] flex-col ${mine ? "items-end self-end" : "items-start self-start"}`}>
                    {showName && (
                      <span className="mb-0.5 px-1 text-xs font-semibold text-muted">
                        {(m.authorId && names.get(m.authorId)) || t("messages.formerMember", "Tidigare ledare")}
                      </span>
                    )}
                    <div
                      className={`rounded-2xl px-3.5 py-2 text-sm leading-relaxed break-words whitespace-pre-wrap ${
                        mine ? "rounded-br-md bg-primary text-on-primary [&_a]:bg-white/20 [&_a]:text-on-primary" : "rounded-bl-md bg-surface-muted"
                      }`}
                    >
                      {parseBody(m.body).map((s, k, all) =>
                        s.kind === "text" ? (
                          // A card starts on its own line already.
                          <span key={k}>{all[k + 1]?.kind === "attachment" ? s.text.replace(/\n+$/, "") : s.text}</span>
                        ) : s.kind === "player" ? (
                          myPlayers.has(s.id) ? (
                            <Link key={k} href={`${base}/oppna/spelare/${s.id}`} prefetch={false} className={linkClass} data-testid="mention-player">
                              @{s.name}
                            </Link>
                          ) : (
                            <span key={k} className="font-semibold">@{s.name}</span>
                          )
                        ) : s.kind === "request" ? (
                          <RequestCard
                            key={k}
                            clubId={clubId}
                            task={s.task}
                            request={requestById.get(s.id)}
                            names={names}
                            userId={userId}
                            mine={mine}
                            today={today}
                          />
                        ) : s.kind === "attachment" ? (
                          <AttachmentCard
                            key={k}
                            clubId={clubId}
                            attachment={s}
                            view={attachmentViews.get(attachmentKey(s))}
                            roleMay={canOpenAttachment(s.type, reach)}
                            snapshot={snapshots.get(`${m.id}|${attachmentKey(s)}`)}
                            sender={(m.authorId && names.get(m.authorId)) || t("messages.formerMember", "Tidigare ledare")}
                            mine={mine}
                          />
                        ) : myPages.has(s.path) ? (
                          <Link key={k} href={`/klubb/${clubId}/${s.path}`} className={linkClass} data-testid="mention-page">
                            #{s.label}
                          </Link>
                        ) : (
                          <span key={k} className="font-semibold">#{s.label}</span>
                        ),
                      )}
                    </div>
                    <time dateTime={m.createdAt} className="mt-0.5 px-1 text-[0.6875rem] text-muted">
                      {when(m.createdAt, now)}
                    </time>
                  </li>
                );
              })}
            </ol>
            <Composer
              clubId={clubId}
              threadId={open.id}
              players={players}
              pages={pages}
              attachables={attachables}
              people={open.people.filter((p) => people.some((q) => q.id === p.id))}
            />
          </>
        ) : writing ? (
          <NewThread
            clubId={clubId}
            people={others}
            players={players}
            pages={pages}
            initialTo={to && others.some((p) => p.id === to) ? [to] : []}
            backHref={threads.length || regia.length ? base : null}
            attachables={attachables}
            initialAttached={bifoga}
            replace={overlay}
          />
        ) : (
          <div className="grid flex-1 place-items-center p-6 text-sm text-muted">{t("messages.pick", "Välj ett samtal till vänster.")}</div>
        )}
      </section>
    </div>
  );
}

/** A training plan or a tactic sent along: opens it on its team; greyed when gone or not the reader's. */
function AttachmentCard({
  clubId,
  attachment,
  view,
  roleMay,
  snapshot,
  sender,
  mine,
}: {
  clubId: string;
  attachment: AttachmentRef & { label: string };
  view: { label: string; detail: string } | undefined;
  /** Whether the reader's roles open this kind at all. */
  roleMay: boolean;
  /** A read-only copy sent along ("Skicka som bild"), for a reader who can't open it. */
  snapshot?: Snapshot;
  sender: string;
  mine: boolean;
}) {
  const kind = attachment.type === "tactic" && attachment.sub ? "Taktiktavla" : ATTACHMENT_KIND_LABEL[attachment.type];
  const inner = (
    <>
      <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${mine ? "bg-white/15" : "bg-primary/12 text-primary-ink"}`}>
        <AttachmentIcon type={attachment.type} />
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block text-[0.6875rem] font-semibold tracking-wide uppercase ${mine ? "opacity-80" : "text-muted"}`}>{kind}</span>
        <span className="block truncate font-semibold first-letter:uppercase">{view?.label ?? attachment.label}</span>
        <span className={`block truncate text-xs ${mine ? "opacity-80" : "text-muted"}`}>
          {view?.detail ??
            (snapshot
              ? "Skickad som bild · tryck för att se"
              : roleMay
                ? "Finns inte längre, eller hör till ett lag du inte når"
                : "Din roll kan inte öppna det här")}
        </span>
      </span>
      {(view || snapshot) && <span aria-hidden className="text-lg">›</span>}
    </>
  );
  const box = `my-1 flex w-72 max-w-full items-center gap-3 rounded-xl border p-2 text-left whitespace-normal no-underline ${
    mine ? "border-white/25 bg-white/10" : "border-border bg-surface"
  }`;
  if (!view && snapshot) {
    return (
      <SnapshotOpener snapshot={snapshot} sender={sender} className={`${box} hover:brightness-105 focus-visible:outline-2 focus-visible:outline-primary-ink`}>
        {inner}
      </SnapshotOpener>
    );
  }
  if (!view) return <span className={`${box} opacity-60`}>{inner}</span>;
  const kindPath = { plan: "plan", tactic: "taktik", match: "match", assessment: "bedomning", opponent: "motstandare" }[attachment.type];
  const href = `/klubb/${clubId}/meddelanden/oppna/${kindPath}/${attachment.id}${attachment.sub ? `?s=${encodeURIComponent(attachment.sub)}` : ""}`;
  return (
    // Through the router, not a plain link: the conversation refreshes itself, and a refresh cut off by a
    // plain link leaving the page makes Next.js reload the conversation instead of following the link.
    <Link href={href} prefetch={false} className={`${box} hover:brightness-105 focus-visible:outline-2 focus-visible:outline-primary-ink`} data-testid="message-attachment">
      {inner}
    </Link>
  );
}

const dueFormat = new Intl.DateTimeFormat("sv-SE", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
/** "fre 2 jan" */
const dueLabel = (d: string) => dueFormat.format(new Date(`${d}T12:00:00Z`)).replace(/\./g, "");

const CheckIcon = ({ className = "size-5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
    <path d="M8 12.5l2.7 2.7L16.5 9" />
  </svg>
);

/**
 * A förfrågan in the conversation (TJ, 2026-12-29): who is asked, what, by
 * when, and a Klar button for the one asked (the one asking can also mark it).
 */
function RequestCard({
  clubId,
  task,
  request,
  names,
  userId,
  mine,
  today,
}: {
  clubId: string;
  task: string;
  request: Request | undefined;
  names: Map<string, string>;
  userId: string;
  mine: boolean;
  today: string;
}) {
  const who = request?.assigneeId ? (request.assigneeId === userId ? "dig" : (names.get(request.assigneeId) ?? "Tidigare ledare")) : null;
  const done = Boolean(request?.doneAt);
  const late = Boolean(request && !done && request.dueOn && request.dueOn < today);
  const canMark = Boolean(request && (request.assigneeId === userId || request.createdBy === userId));
  return (
    <span
      className={`my-1 flex w-80 max-w-full flex-col gap-1.5 rounded-xl border p-2.5 text-left whitespace-normal ${
        mine ? "border-white/25 bg-white/10" : "border-border bg-surface"
      }`}
      data-testid="message-request"
      data-done={done ? "true" : "false"}
    >
      <span className="flex items-start gap-2.5">
        <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${done ? "bg-scale-high/25 text-scale-high" : mine ? "bg-white/15" : "bg-primary/12 text-primary-ink"}`}>
          <CheckIcon />
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block text-[0.6875rem] font-semibold tracking-wide uppercase ${mine ? "opacity-80" : "text-muted"}`}>
            Förfrågan{who ? ` till ${who}` : ""}
          </span>
          <span className={`block font-semibold ${done ? "line-through opacity-70" : ""}`}>{task}</span>
          <span className={`block text-xs ${late ? "font-semibold text-danger" : mine ? "opacity-80" : "text-muted"}`}>
            {done
              ? `Klar${request?.doneBy ? ` · ${request.doneBy === userId ? "du" : (names.get(request.doneBy) ?? "")}` : ""}`
              : request?.dueOn
                ? `${late ? "Försenad, skulle vara klar" : "Senast"} ${dueLabel(request.dueOn)}`
                : request
                  ? "Ingen sista dag"
                  : "Finns inte längre"}
          </span>
        </span>
      </span>
      {request && canMark && (
        <RequestDoneButton clubId={clubId} requestId={request.id} done={done} onDark={mine} asker={request.assigneeId !== userId} />
      )}
    </span>
  );
}

/** Above the conversations: what the member is asked to do, and what they wait for from others. */
function OpenRequests({
  toDo,
  waiting,
  names,
  base,
  overlay,
  today,
  current,
}: {
  toDo: Request[];
  waiting: Request[];
  names: Map<string, string>;
  base: string;
  overlay: boolean;
  today: string;
  current: string | null;
}) {
  if (!toDo.length && !waiting.length) return null;
  const row = (r: Request, who: string | null) => {
    const late = Boolean(r.dueOn && r.dueOn < today);
    return (
      <li key={r.id}>
        <Link
          href={`${base}?t=${r.threadId}`}
          replace={overlay}
          prefetch={overlay ? false : undefined}
          scroll={false}
          aria-current={current === r.threadId ? "page" : undefined}
          className="flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
        >
          <span className="text-primary-ink">
            <CheckIcon className="size-4" />
          </span>
          <span className="min-w-0 flex-1 truncate">
            <span className="font-semibold">{r.task}</span>
            {who && <span className="text-muted"> · {who}</span>}
          </span>
          {r.dueOn && <span className={`shrink-0 text-xs ${late ? "font-semibold text-danger" : "text-muted"}`}>{dueLabel(r.dueOn)}</span>}
        </Link>
      </li>
    );
  };
  return (
    <div className="max-h-[40%] shrink-0 overflow-y-auto border-b border-border px-2 py-2" data-testid="open-requests">
      {toDo.length > 0 && (
        <section>
          <h2 className="px-2 pb-0.5 text-xs font-semibold text-muted">Att göra ({toDo.length})</h2>
          <ul>{toDo.map((r) => row(r, r.createdBy ? `från ${names.get(r.createdBy) ?? "tidigare ledare"}` : null))}</ul>
        </section>
      )}
      {waiting.length > 0 && (
        <section className={toDo.length ? "mt-1" : ""}>
          <h2 className="px-2 pb-0.5 text-xs font-semibold text-muted">Väntar på ({waiting.length})</h2>
          <ul>{waiting.map((r) => row(r, r.assigneeId ? (names.get(r.assigneeId) ?? "tidigare ledare") : null))}</ul>
        </section>
      )}
    </div>
  );
}
