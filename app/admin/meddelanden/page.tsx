import Link from "next/link";
import { loadAdmins, loadHistory, logLine, requireAdmin } from "@/lib/platform/admin";
import { loadAllSupport, loadPeopleById, loadRequestAccounts, loadSupportMessages, loadSupportPreviews } from "@/lib/support/data";
import { setConversationClosed } from "../actions";
import { AssignSelect } from "../forms";
import { Avatar, Choices, PageHead, Tag, btn, btnPrimary, btnQuiet, when } from "../ui";
import { AdminRead, AdminReply, NewConversationForm } from "./parts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Meddelanden (TJ, 2026-12-29): Regia's administrators write to any person
 * with an account, in any club, for example to answer a fault report or a
 * request. The person answers while the case is open; once it is closed they
 * can only read it, and a new matter goes through Felanmälan.
 */
export default async function SupportPage({ searchParams }: PageProps<"/admin/meddelanden">) {
  const { supabase, userId } = await requireAdmin("/admin/meddelanden");
  const sp = (await searchParams) as Record<string, string | undefined>;
  const closedTab = sp.visa === "stangda";
  const who = sp.vem === "mina" || sp.vem === "utan" ? sp.vem : "alla";
  const [all, admins] = await Promise.all([loadAllSupport(supabase), loadAdmins()]);
  const forWho = all.filter((c) => (who === "mina" ? c.assignedTo === userId : who === "utan" ? !c.assignedTo : true));
  const shown = forWho.filter((c) => Boolean(c.closedAt) === closedTab);
  const openId = sp.id && UUID.test(sp.id) ? sp.id.toLowerCase() : null;
  const open = openId ? (all.find((c) => c.id === openId) ?? null) : null;
  const writing = !open && sp.ny === "1";

  // A new message from a fault report, a request or a person.
  const reportId = writing && sp.felanmalan && UUID.test(sp.felanmalan) ? sp.felanmalan : null;
  const requestId = writing && sp.forfragan && UUID.test(sp.forfragan) ? sp.forfragan : null;
  const [report, request, requestAccounts] = await Promise.all([
    reportId
      ? supabase.from("error_reports").select("id, reporter_id, message, created_at").eq("id", reportId).maybeSingle().then((r) => r.data)
      : null,
    requestId ? supabase.from("contact_requests").select("id, club, created_at").eq("id", requestId).maybeSingle().then((r) => r.data) : null,
    requestId ? loadRequestAccounts(supabase) : new Map<string, string>(),
  ]);
  const toId =
    (report?.reporter_id as string | null | undefined) ??
    (requestId ? requestAccounts.get(requestId) : undefined) ??
    (writing && sp.till && UUID.test(sp.till) ? sp.till : null);

  const [people, messages, history] = await Promise.all([
    loadPeopleById(supabase, [...shown.map((c) => c.userId), ...(open ? [open.userId] : []), ...(toId ? [toId] : [])]),
    open ? loadSupportMessages(supabase, open.id) : Promise.resolve([]),
    open ? loadHistory([open.id]) : Promise.resolve(new Map()),
  ]);
  const previews = await loadSupportPreviews(
    supabase,
    shown.map((c) => c.id),
  );
  const adminById = new Map(admins.map((a) => [a.userId, a]));
  const person = (id: string) => people.get(id) ?? { userId: id, name: "Borttaget konto", clubs: [] };
  const href = (closed: boolean, w: string, extra = "") =>
    `/admin/meddelanden?${new URLSearchParams({ ...(closed ? { visa: "stangda" } : {}), ...(w === "alla" ? {} : { vem: w }) })}${extra}`;
  const keep = href(closedTab, who);

  return (
    <>
      <PageHead
        title="Meddelanden"
        info="Skriv till vem som helst med ett konto i Regia, i vilken förening som helst. Personen ser meddelandet i Meddelanden, märkt Regia, och kan svara tills ärendet stängs. Efter det kan de bara läsa det, och nya frågor går via Felanmälan. Ni ser aldrig föreningarnas egna meddelanden. Stängda ärenden raderas efter 12 månader."
      >
        <Choices
          items={[
            { href: href(closedTab, "mina"), label: "Mina", on: who === "mina" },
            { href: href(closedTab, "alla"), label: "Alla", on: who === "alla" },
            { href: href(closedTab, "utan"), label: "Utan ansvarig", on: who === "utan" },
          ]}
        />
        <Link href="/admin/meddelanden?ny=1" className={btnPrimary} data-testid="support-new-link">
          <span aria-hidden className="text-lg leading-none">+</span>
          Nytt meddelande
        </Link>
      </PageHead>
      <div className="grid min-h-[32rem] gap-4 lg:grid-cols-[minmax(17rem,24rem)_minmax(0,1fr)]">
        <section className={`card flex min-h-0 flex-col overflow-hidden ${open || writing ? "max-lg:hidden" : ""}`}>
          <div className="border-b border-border p-3">
            <Choices
              items={[
                {
                  href: href(false, who),
                  on: !closedTab,
                  label: (
                    <>
                      Öppna <span className="num text-muted">{forWho.filter((c) => !c.closedAt).length}</span>
                    </>
                  ),
                },
                {
                  href: href(true, who),
                  on: closedTab,
                  label: (
                    <>
                      Stängda <span className="num text-muted">{forWho.filter((c) => c.closedAt).length}</span>
                    </>
                  ),
                },
              ]}
            />
          </div>
          {shown.length ? (
            <ul className="min-h-0 flex-1 overflow-y-auto" data-testid="support-list">
              {shown.map((c) => {
                const p = person(c.userId);
                const last = previews.get(c.id);
                const owner = c.assignedTo ? adminById.get(c.assignedTo) : null;
                return (
                  <li key={c.id}>
                    <Link
                      href={`${keep}&id=${c.id}`}
                      aria-current={open?.id === c.id ? "page" : undefined}
                      className={`flex min-h-16 items-center gap-3 border-b border-border/60 px-4 py-2.5 hover:bg-surface-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-ink ${
                        open?.id === c.id ? "bg-primary/10" : ""
                      }`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-2">
                          <span className={`truncate text-sm ${c.adminUnread ? "font-bold" : "font-semibold"}`}>{p.name}</span>
                          <span className="ml-auto shrink-0 text-xs text-muted">{when(c.lastMessageAt)}</span>
                        </span>
                        <span className="block truncate text-xs font-medium">{c.subject}</span>
                        <span className={`block truncate text-xs ${c.adminUnread ? "font-semibold text-foreground" : "text-muted"}`}>
                          {last ? `${last.fromAdmin ? `${last.authorId === userId ? "Du" : (last.authorName ?? "Regia")}: ` : ""}${last.body}` : ""}
                        </span>
                      </span>
                      <Avatar person={owner ? { userId: owner.userId, name: owner.name } : null} />
                      {c.adminUnread && <span className="size-2.5 shrink-0 rounded-full bg-danger" aria-label="Nytt svar" />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="p-4 text-sm text-muted">{closedTab ? "Inga stängda ärenden." : "Inga öppna ärenden."}</p>
          )}
        </section>

        <section className={`card flex min-h-0 flex-col overflow-hidden ${open || writing ? "" : "max-lg:hidden"}`}>
          {open ? (
            <>
              <AdminRead id={open.id} unread={open.adminUnread} />
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-3">
                <Link href={keep} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-surface-muted lg:hidden" aria-label="Tillbaka">
                  ‹
                </Link>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-base font-bold" data-testid="support-title">
                    {open.subject}
                  </h2>
                  <p className="truncate text-sm text-muted">
                    {person(open.userId).name}
                    {person(open.userId).clubs.length > 0 && ` · ${person(open.userId).clubs.join(", ")}`}
                  </p>
                </div>
                {open.closedAt ? <Tag>Stängt {when(open.closedAt, { withTime: false })}</Tag> : <Tag tone="green">Öppet</Tag>}
              </div>
              <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2">
                <AssignSelect id={open.id} kind="conversation" current={open.assignedTo} admins={admins} me={userId} />
                {open.errorReportId && (
                  <Link href="/admin/felanmalningar" className={btnQuiet}>
                    Gäller en felanmälan ›
                  </Link>
                )}
                {open.contactRequestId && (
                  <Link href="/admin/forfragningar" className={btnQuiet}>
                    Gäller en förfrågan ›
                  </Link>
                )}
                <form action={setConversationClosed} className="ml-auto">
                  <input type="hidden" name="id" value={open.id} />
                  <input type="hidden" name="closed" value={open.closedAt ? "0" : "1"} />
                  <button type="submit" className={btn} data-testid="support-close">
                    {open.closedAt ? "Öppna igen" : "Stäng ärendet"}
                  </button>
                </form>
              </div>
              <ol className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-4 py-4" data-testid="support-messages">
                {messages.map((m, i) => {
                  const ours = m.fromAdmin;
                  const prev = messages[i - 1];
                  const showName = !prev || prev.fromAdmin !== m.fromAdmin || prev.authorId !== m.authorId;
                  return (
                    <li key={m.id} className={`flex max-w-[85%] flex-col ${ours ? "items-end self-end" : "items-start self-start"}`}>
                      {showName && (
                        <span className="mb-0.5 px-1 text-xs font-semibold text-muted">
                          {ours ? (m.authorId === userId ? "Du" : (m.authorName ?? "Regia")) : person(open.userId).name}
                        </span>
                      )}
                      <div
                        className={`rounded-2xl px-3.5 py-2 text-sm leading-relaxed break-words whitespace-pre-wrap ${
                          ours ? "rounded-br-md bg-primary text-on-primary" : "rounded-bl-md bg-surface-muted"
                        }`}
                      >
                        {m.body}
                      </div>
                      <time dateTime={m.createdAt} className="mt-0.5 px-1 text-[0.6875rem] text-muted">
                        {when(m.createdAt)}
                      </time>
                    </li>
                  );
                })}
                {open.closedAt && (
                  <li className="self-center rounded-full bg-surface-muted px-3 py-1 text-xs text-muted">
                    Ärendet stängdes {when(open.closedAt)}. {person(open.userId).name} kan läsa men inte svara.
                  </li>
                )}
              </ol>
              {(history.get(open.id) ?? []).length > 0 && (
                <details className="border-t border-border px-4 py-2 text-sm">
                  <summary className="cursor-pointer text-muted">Händelser</summary>
                  <ul className="mt-1 flex flex-col">
                    {(history.get(open.id) ?? []).map((e: { id: string; at: string; actor_name: string | null; summary: string }) => (
                      <li key={e.id} className="flex gap-3 py-1">
                        <span className="num w-24 shrink-0 text-muted">{when(e.at)}</span>
                        <span>{logLine(e)}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {!open.closedAt && <AdminReply id={open.id} />}
            </>
          ) : writing ? (
            <NewConversationForm
              key={`${toId ?? ""}${reportId ?? ""}${requestId ?? ""}`}
              to={toId ? person(toId) : null}
              subject={report ? "Om din felanmälan" : request ? "Om er förfrågan" : ""}
              report={reportId}
              request={requestId}
              about={
                report
                  ? `Gäller felanmälan ${when(report.created_at as string, { withTime: false })}${report.message ? `: "${String(report.message).slice(0, 80)}"` : ""}`
                  : request
                    ? `Gäller förfrågan från ${request.club as string}, ${when(request.created_at as string, { withTime: false })}`
                    : null
              }
            />
          ) : (
            <div className="grid flex-1 place-items-center p-6 text-sm text-muted">Välj ett ärende, eller skriv ett nytt meddelande.</div>
          )}
        </section>
      </div>
    </>
  );
}
