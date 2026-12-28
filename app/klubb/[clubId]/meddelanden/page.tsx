import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireClubMember } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { loadMentionPages, loadMentionPlayers, loadMessages, loadPeople, loadThreads } from "@/lib/messages/data";
import { parseBody, plainText } from "@/lib/messages/tokens";
import { loadClubNav } from "@/lib/navigation/data";
import { Composer, MarkRead, NewThread, ThreadRefresh } from "./composer";

export const metadata: Metadata = { title: `Meddelanden – ${APP_NAME}` };

// Meddelanden (TJ, 2026-12-28): conversations between the club's staff. A
// message can name a player with @ (pressing the name opens the player's
// profile) and a page with # (pressing it opens the page), so a colleague can
// jump straight to what needs doing.
export default function MessagesPage({ params, searchParams }: PageProps<"/klubb/[clubId]/meddelanden">) {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-(--home-gap) p-(--home-gap) sm:px-4 lg:min-h-0 lg:flex-1">
      <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
        <Messages params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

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

async function Messages({ params, searchParams }: Pick<PageProps<"/klubb/[clubId]/meddelanden">, "params" | "searchParams">) {
  const { clubId } = await params;
  const query = await searchParams;
  const context = await requireClubMember(clubId);
  const { supabase, userId } = context;
  const [nav, people, players] = await Promise.all([loadClubNav(clubId), loadPeople(supabase, clubId), loadMentionPlayers(context)]);
  const pages = loadMentionPages(nav?.menu);
  const threads = await loadThreads(supabase, clubId, userId, people);
  const now = new Date();

  const wanted = typeof query.t === "string" && UUID.test(query.t) ? query.t.toLowerCase() : null;
  const open = wanted ? (threads.find((th) => th.id === wanted) ?? null) : null;
  const writing = !open && (query.ny === "1" || threads.length === 0);
  const to = typeof query.till === "string" && UUID.test(query.till) ? query.till.toLowerCase() : null;
  const messages = open ? await loadMessages(supabase, open.id) : [];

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
    <div className="grid gap-(--home-gap) lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)]">
      {/* The conversations. On a phone they give way to the open one. */}
      <section
        aria-labelledby="messages-title"
        className={`card flex min-h-0 flex-col overflow-hidden rounded-2xl ${open || writing ? "max-lg:hidden" : ""}`}
      >
        <div className="flex items-center gap-2 border-b border-border px-4 py-3 max-sm:pl-16">
          <h1 id="messages-title" className="text-lg font-bold">
            {t("messages.title", "Meddelanden")}
          </h1>
          <Link
            href={`${base}?ny=1`}
            className="ml-auto inline-flex min-h-11 items-center gap-1 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
            data-testid="messages-new"
          >
            <span aria-hidden className="text-lg leading-none">+</span>
            {t("messages.new", "Nytt")}
          </Link>
        </div>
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
        ) : (
          <p className="p-4 text-sm text-muted">{t("messages.empty", "Inga meddelanden än.")}</p>
        )}
      </section>

      {/* The open conversation, or a new one. */}
      <section
        className={`card flex flex-col overflow-hidden rounded-2xl max-lg:h-[calc(100dvh-2*var(--home-gap))] max-lg:min-h-[28rem] lg:min-h-0 ${open || writing ? "" : "max-lg:hidden"}`}
      >
        {open ? (
          <>
            <MarkRead clubId={clubId} threadId={open.id} />
            <ThreadRefresh />
            <div className="flex items-center gap-2 border-b border-border px-3 py-2.5 max-sm:pl-14 sm:px-4">
              <Link
                href={base}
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
                  {open.people.map((p) => (p.role ? `${p.name} (${p.role})` : p.name)).join(", ")}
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
                      {parseBody(m.body).map((s, k) =>
                        s.kind === "text" ? (
                          <span key={k}>{s.text}</span>
                        ) : s.kind === "player" ? (
                          myPlayers.has(s.id) ? (
                            <a key={k} href={`${base}/spelare/${s.id}`} className={linkClass} data-testid="mention-player">
                              @{s.name}
                            </a>
                          ) : (
                            <span key={k} className="font-semibold">@{s.name}</span>
                          )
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
            <Composer clubId={clubId} threadId={open.id} players={players} pages={pages} />
          </>
        ) : writing ? (
          <NewThread
            clubId={clubId}
            people={others}
            players={players}
            pages={pages}
            initialTo={to && others.some((p) => p.id === to) ? [to] : []}
            backHref={threads.length ? base : null}
          />
        ) : (
          <div className="grid flex-1 place-items-center p-6 text-sm text-muted">{t("messages.pick", "Välj ett samtal till vänster.")}</div>
        )}
      </section>
    </div>
  );
}
