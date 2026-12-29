import { errorReportCopy } from "@/lib/error-report/copy";
import { isPlatformAdmin } from "@/lib/platform";
import { createClient } from "@/lib/supabase/server";
import { ReportButton } from "./report-button";

/**
 * Felanmälan's button for signed-in pages. Reads the session, so render it
 * inside <Suspense>. Regia's administrators also get a link to the reports.
 */
export async function ErrorReport({ clubId = null, className, listen }: { clubId?: string | null; className?: string; listen?: boolean }) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return null;
  const admin = await isPlatformAdmin(supabase);
  return <ReportButton clubId={clubId} adminHref={admin ? "/admin/felanmalningar" : undefined} copy={errorReportCopy()} className={className} listen={listen} />;
}
