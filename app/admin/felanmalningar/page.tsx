import Link from "next/link";
import { ERROR_REPORT_BUCKET } from "@/lib/error-report";
import { loadAdmins, loadHistory, logLine, requireAdmin, type ErrorReportRow } from "@/lib/platform/admin";
import { deleteReport, setReportHandled } from "../actions";
import { AssignSelect } from "../forms";
import { Choices, PageHead, Tile, btn, btnQuiet, when } from "../ui";

/** Felanmälningar from the red button next to the logo, with owner and history. */
export default async function ReportsPage({ searchParams }: PageProps<"/admin/felanmalningar">) {
  const { supabase, userId } = await requireAdmin("/admin/felanmalningar");
  const sp = (await searchParams) as { visa?: string; vem?: string };
  const done = sp.visa === "atgardade";
  const who = sp.vem === "mina" || sp.vem === "utan" ? sp.vem : "alla";
  const [{ data }, admins] = await Promise.all([
    supabase
      .from("error_reports")
      .select("id, created_at, reporter_id, reporter_name, club_id, club_name, page, message, screenshot_path, client_errors, user_agent, viewport, handled_at, assigned_to")
      .order("created_at", { ascending: false })
      .limit(300)
      .returns<ErrorReportRow[]>(),
    loadAdmins(),
  ]);
  const all = (data ?? []).filter((r) => (who === "mina" ? r.assigned_to === userId : who === "utan" ? !r.assigned_to : true));
  const shown = all.filter((r) => Boolean(r.handled_at) === done);
  const paths = shown.flatMap((r) => (r.screenshot_path ? [r.screenshot_path] : []));
  const [{ data: signed }, history, { data: talks }] = await Promise.all([
    paths.length ? supabase.storage.from(ERROR_REPORT_BUCKET).createSignedUrls(paths, 60 * 60) : Promise.resolve({ data: [] }),
    loadHistory(shown.map((r) => r.id)),
    // Conversations already started from a report (Meddelanden).
    shown.length
      ? supabase
          .from("support_conversations")
          .select("id, error_report_id")
          .in(
            "error_report_id",
            shown.map((r) => r.id),
          )
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as { id: string; error_report_id: string }[] }),
  ]);
  const talkByReport = new Map<string, string>();
  for (const c of talks ?? []) if (!talkByReport.has(c.error_report_id as string)) talkByReport.set(c.error_report_id as string, c.id as string);
  const urls = new Map((signed ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl] as const] : [])));
  const href = (d: boolean, w: string) =>
    `/admin/felanmalningar?${new URLSearchParams({ ...(d ? { visa: "atgardade" } : {}), ...(w === "alla" ? {} : { vem: w }) })}`;

  return (
    <>
      <PageHead
        title="Felanmälningar"
        info="Det som skickats med den röda knappen bredvid loggan. Bara Regias administratörer ser det. Skärmbilder kan visa spelare och klubbens uppgifter: radera en felanmälan när felet är åtgärdat. De raderas annars efter 12 månader."
      >
        <Choices
          items={[
            { href: href(done, "mina"), label: "Mina", on: who === "mina" },
            { href: href(done, "alla"), label: "Alla", on: who === "alla" },
            { href: href(done, "utan"), label: "Utan ansvarig", on: who === "utan" },
          ]}
        />
      </PageHead>
      <Choices
        items={[
          { href: href(false, who), on: !done, label: <>Nya <span className="num text-muted">{all.filter((r) => !r.handled_at).length}</span></> },
          { href: href(true, who), on: done, label: <>Åtgärdade <span className="num text-muted">{all.filter((r) => r.handled_at).length}</span></> },
        ]}
      />
      {shown.length ? (
        <ul className="grid gap-4 xl:grid-cols-2">
          {shown.map((r) => {
            const url = r.screenshot_path ? urls.get(r.screenshot_path) : undefined;
            return (
              <li key={r.id} className="card flex flex-col gap-3 p-5" data-testid="error-report">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <h2 className="font-semibold [overflow-wrap:anywhere]">
                    {r.reporter_name ?? "Okänd"}
                    {r.club_name && <span className="font-normal text-muted"> · {r.club_name}</span>}
                  </h2>
                  <span className="num text-sm text-muted">{when(r.created_at)}</span>
                </div>
                <Link href={r.page} className="w-fit font-mono text-xs text-primary-ink underline [overflow-wrap:anywhere]">
                  {r.page}
                </Link>
                {r.message && <p className="whitespace-pre-line [overflow-wrap:anywhere]">{r.message}</p>}
                {url && (
                  <a href={url} target="_blank" rel="noreferrer" className="block w-fit">
                    {/* eslint-disable-next-line @next/next/no-img-element -- a private file through a signed address */}
                    <img src={url} alt="Skärmbild" className="max-h-80 w-auto max-w-full rounded-lg border border-border" />
                  </a>
                )}
                {r.client_errors.length > 0 && (
                  <details className="rounded-lg bg-danger/5 px-3 py-2 text-sm">
                    <summary className="cursor-pointer font-medium text-danger">{r.client_errors.length} fel i webbläsaren</summary>
                    <ul className="mt-2 flex flex-col gap-1 font-mono text-xs text-muted">
                      {r.client_errors.map((e, i) => (
                        <li key={i} className="[overflow-wrap:anywhere]">
                          {e.message}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                {(r.user_agent || r.viewport) && (
                  <p className="text-xs text-muted [overflow-wrap:anywhere]">{[r.viewport, r.user_agent].filter(Boolean).join(" · ")}</p>
                )}
                <AssignSelect id={r.id} kind="report" current={r.assigned_to} admins={admins} me={userId} />
                {(history.get(r.id) ?? []).length > 0 && (
                  <ul className="flex flex-col text-sm">
                    {(history.get(r.id) ?? []).map((e) => (
                      <li key={e.id} className="flex gap-3 border-t border-surface-muted py-1.5 first:border-0">
                        <span className="num w-24 shrink-0 text-muted">{when(e.at)}</span>
                        <span>{logLine(e)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-auto flex flex-wrap gap-2 border-t border-surface-muted pt-3">
                  {talkByReport.has(r.id) ? (
                    <Link href={`/admin/meddelanden?id=${talkByReport.get(r.id)}`} className={btn}>
                      Öppna samtalet
                    </Link>
                  ) : (
                    r.reporter_id && (
                      <Link href={`/admin/meddelanden?ny=1&felanmalan=${r.id}`} className={btn} data-testid="report-write">
                        Skriv till {r.reporter_name ?? "personen"}
                      </Link>
                    )
                  )}
                  <form action={setReportHandled}>
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="handled" value={r.handled_at ? "0" : "1"} />
                    <button type="submit" className={btn}>
                      {r.handled_at ? "Markera som ny" : "Markera som åtgärdad"}
                    </button>
                  </form>
                  <form action={deleteReport} className="ml-auto">
                    <input type="hidden" name="id" value={r.id} />
                    <button type="submit" className={`${btnQuiet} text-danger`}>
                      Radera
                    </button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <Tile>
          <p className="text-muted">{done ? "Inga åtgärdade felanmälningar." : "Inga nya felanmälningar."}</p>
        </Tile>
      )}
    </>
  );
}
