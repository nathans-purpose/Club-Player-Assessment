import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { InfoTip } from "@/components/info-tip";
import { APP_NAME } from "@/lib/config";
import { ERROR_REPORT_BUCKET, type ClientError } from "@/lib/error-report";
import { t } from "@/lib/i18n";
import { isPlatformAdmin } from "@/lib/platform";
import { createClient } from "@/lib/supabase/server";
import { deleteReport, setReportHandled } from "./actions";

export const metadata: Metadata = { title: `Felanmälningar – ${APP_NAME}` };

type ErrorReport = {
  id: string;
  created_at: string;
  reporter_name: string | null;
  club_id: string | null;
  club_name: string | null;
  page: string;
  message: string;
  screenshot_path: string | null;
  client_errors: ClientError[];
  user_agent: string | null;
  viewport: string | null;
  handled_at: string | null;
};

const button =
  "inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink";

/**
 * Felanmälningar from the red button next to the logo, for the people who run
 * Regia (public.platform_admins). Everyone else gets "not found".
 */
export default function ErrorReportsPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-12">
      <div>
        <Link href="/konto" className="text-sm font-medium text-muted underline underline-offset-2">
          {t("reports.back", "Till Mitt konto")}
        </Link>
        <div className="mt-2 flex items-center gap-2">
          <h1 className="text-2xl font-bold">{t("reports.title", "Felanmälningar")}</h1>
          <InfoTip label={t("reports.about", "Om felanmälningar")}>
            {t(
              "reports.intro",
              "Det som skickats med den röda knappen bredvid loggan. Bara Regias administratörer ser det. Skärmbilder kan visa spelare och klubbens uppgifter: radera en felanmälan när felet är åtgärdat. De raderas annars efter 12 månader.",
            )}
          </InfoTip>
        </div>
      </div>
      <Suspense fallback={<div className="min-h-80" />}>
        <Reports />
      </Suspense>
    </main>
  );
}

async function Reports() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) redirect("/logga-in?next=/felanmalningar");
  if (!(await isPlatformAdmin(supabase))) notFound();

  const { data } = await supabase
    .from("error_reports")
    .select("id, created_at, reporter_name, club_id, club_name, page, message, screenshot_path, client_errors, user_agent, viewport, handled_at")
    .order("created_at", { ascending: false })
    .limit(200)
    .returns<ErrorReport[]>();
  const reports = data ?? [];
  const paths = reports.flatMap((r) => (r.screenshot_path ? [r.screenshot_path] : []));
  const { data: signed } = paths.length
    ? await supabase.storage.from(ERROR_REPORT_BUCKET).createSignedUrls(paths, 60 * 60)
    : { data: [] };
  const urls = new Map((signed ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl] as const] : [])));
  const open = reports.filter((r) => !r.handled_at);
  const handled = reports.filter((r) => r.handled_at);
  const date = new Intl.DateTimeFormat("sv-SE", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Stockholm",
  });

  const item = (r: ErrorReport) => {
    const url = r.screenshot_path ? urls.get(r.screenshot_path) : undefined;
    return (
      <li key={r.id} className="card flex flex-col gap-3 p-5" data-testid="error-report">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h3 className="font-semibold [overflow-wrap:anywhere]">
            {r.reporter_name ?? t("reports.unknown", "Okänd")}
            {r.club_name && <span className="font-normal text-muted"> · {r.club_name}</span>}
          </h3>
          <span className="num text-sm text-muted">{date.format(new Date(r.created_at))}</span>
        </div>
        <Link href={r.page} className="w-fit font-mono text-xs text-primary-ink underline [overflow-wrap:anywhere]">
          {r.page}
        </Link>
        {r.message && <p className="whitespace-pre-line [overflow-wrap:anywhere]">{r.message}</p>}
        {url && (
          <a href={url} target="_blank" rel="noreferrer" className="block w-fit">
            {/* eslint-disable-next-line @next/next/no-img-element -- a private file through a signed address */}
            <img src={url} alt={t("reports.shot", "Skärmbild")} className="max-h-96 w-auto max-w-full rounded-lg border border-border" />
          </a>
        )}
        {r.client_errors.length > 0 && (
          <details className="rounded-lg bg-danger/5 px-3 py-2 text-sm">
            <summary className="cursor-pointer font-medium text-danger">
              {t("reports.errors", "{count} fel i webbläsaren").replace("{count}", String(r.client_errors.length))}
            </summary>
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
          <p className="text-xs text-muted [overflow-wrap:anywhere]">
            {[r.viewport, r.user_agent].filter(Boolean).join(" · ")}
          </p>
        )}
        <div className="flex flex-wrap gap-1 border-t border-border pt-2">
          <form action={setReportHandled}>
            <input type="hidden" name="id" value={r.id} />
            <input type="hidden" name="handled" value={r.handled_at ? "0" : "1"} />
            <button type="submit" className={button}>
              {r.handled_at ? t("reports.reopen", "Markera som ny") : t("reports.handled", "Markera som åtgärdad")}
            </button>
          </form>
          <form action={deleteReport}>
            <input type="hidden" name="id" value={r.id} />
            <button type="submit" className={`${button} text-danger`}>
              {t("reports.delete", "Radera")}
            </button>
          </form>
        </div>
      </li>
    );
  };

  return (
    <div className="flex flex-col gap-10">
      <section aria-labelledby="new-heading" className="flex flex-col gap-3">
        <h2 id="new-heading" className="text-lg font-semibold">
          {t("reports.new", "Nya")} <span className="num text-muted">({open.length})</span>
        </h2>
        {open.length > 0 ? (
          <ul className="flex flex-col gap-3">{open.map(item)}</ul>
        ) : (
          <p className="text-muted">{t("reports.empty", "Inga nya felanmälningar.")}</p>
        )}
      </section>
      {handled.length > 0 && (
        <section aria-labelledby="handled-heading" className="flex flex-col gap-3">
          <h2 id="handled-heading" className="text-lg font-semibold">
            {t("reports.done", "Åtgärdade")} <span className="num text-muted">({handled.length})</span>
          </h2>
          <ul className="flex flex-col gap-3 opacity-80">{handled.map(item)}</ul>
        </section>
      )}
    </div>
  );
}
