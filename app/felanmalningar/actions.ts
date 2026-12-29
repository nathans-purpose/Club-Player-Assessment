"use server";

import { revalidatePath } from "next/cache";
import { ERROR_REPORT_BUCKET } from "@/lib/error-report";
import { createClient } from "@/lib/supabase/server";

// Only platform admins get past RLS here; for anyone else these change nothing.

export async function setReportHandled(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const handled = formData.get("handled") === "1";
  const supabase = await createClient();
  await supabase
    .from("error_reports")
    .update({ handled_at: handled ? new Date().toISOString() : null })
    .eq("id", id);
  revalidatePath("/felanmalningar");
}

/** Removes the report and its screenshot. */
export async function deleteReport(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const supabase = await createClient();
  const { data } = await supabase.from("error_reports").select("screenshot_path").eq("id", id).maybeSingle();
  if (data?.screenshot_path) await supabase.storage.from(ERROR_REPORT_BUCKET).remove([data.screenshot_path]);
  await supabase.from("error_reports").delete().eq("id", id);
  revalidatePath("/felanmalningar");
}
