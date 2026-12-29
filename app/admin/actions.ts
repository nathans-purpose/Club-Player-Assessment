"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ERROR_REPORT_BUCKET } from "@/lib/error-report";
import { createClient } from "@/lib/supabase/server";

// The admin page's changes. The database decides who may do what (platform
// admins, superadmins for administrators) and writes every change to the log.

const str = (f: FormData, key: string) => String(f.get(key) ?? "").trim();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function refresh() {
  revalidatePath("/admin", "layout");
}

/** Gives a request or a fault report to an administrator, or to nobody. */
export async function assignCase(formData: FormData) {
  const id = str(formData, "id");
  const kind = str(formData, "kind");
  const to = str(formData, "to");
  if (!UUID.test(id) || (to && !UUID.test(to))) return;
  const supabase = await createClient();
  await supabase
    .from(kind === "report" ? "error_reports" : "contact_requests")
    .update({ assigned_to: to || null })
    .eq("id", id);
  refresh();
}

export async function setRequestStatus(formData: FormData) {
  const id = str(formData, "id");
  const status = str(formData, "status");
  if (!UUID.test(id) || !["new", "contacted", "invited", "declined"].includes(status)) return;
  const supabase = await createClient();
  await supabase.from("contact_requests").update({ status }).eq("id", id);
  refresh();
}

export async function deleteRequest(formData: FormData) {
  const id = str(formData, "id");
  if (!UUID.test(id)) return;
  const supabase = await createClient();
  await supabase.from("contact_requests").delete().eq("id", id);
  refresh();
}

export async function setClubSignupOpen(formData: FormData) {
  const open = formData.get("open") === "1";
  const supabase = await createClient();
  await supabase.from("platform_settings").update({ club_signup_open: open }).eq("id", true);
  refresh();
}

export async function setReportHandled(formData: FormData) {
  const id = str(formData, "id");
  if (!UUID.test(id)) return;
  const handled = formData.get("handled") === "1";
  const supabase = await createClient();
  await supabase
    .from("error_reports")
    .update({ handled_at: handled ? new Date().toISOString() : null })
    .eq("id", id);
  refresh();
}

/** Removes the report and its screenshot. */
export async function deleteReport(formData: FormData) {
  const id = str(formData, "id");
  if (!UUID.test(id)) return;
  const supabase = await createClient();
  const { data } = await supabase.from("error_reports").select("screenshot_path").eq("id", id).maybeSingle();
  if (data?.screenshot_path) await supabase.storage.from(ERROR_REPORT_BUCKET).remove([data.screenshot_path]);
  await supabase.from("error_reports").delete().eq("id", id);
  refresh();
}

export type InviteFormState = { status: "idle" | "error"; message?: string };

export async function createClubInvite(_: InviteFormState, formData: FormData): Promise<InviteFormState> {
  const club = str(formData, "club");
  const contact = str(formData, "contact");
  const email = str(formData, "email").toLowerCase();
  const days = Math.min(60, Math.max(1, Number(str(formData, "days")) || 14));
  const requestId = str(formData, "request");
  if (!club || !contact || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return { status: "error", message: "Fyll i föreningens namn, kontaktpersonen och en riktig e-postadress." };
  }
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const { data, error } = await supabase
    .from("platform_club_invites")
    .insert({
      club_name: club.slice(0, 120),
      contact_name: contact.slice(0, 80),
      email,
      expires_at: new Date(Date.now() + days * 86_400_000).toISOString(),
      request_id: UUID.test(requestId) ? requestId : null,
      created_by: claims?.claims?.sub,
    })
    .select("id")
    .single();
  if (error || !data) return { status: "error", message: "Det gick inte att skapa inbjudan. Försök igen." };
  refresh();
  redirect(`/admin/inbjudningar?ny=${data.id}`);
}

export async function renewInvite(formData: FormData) {
  const id = str(formData, "id");
  if (!UUID.test(id)) return;
  const supabase = await createClient();
  await supabase
    .from("platform_club_invites")
    .update({ expires_at: new Date(Date.now() + 14 * 86_400_000).toISOString(), revoked_at: null })
    .eq("id", id);
  refresh();
}

export async function revokeInvite(formData: FormData) {
  const id = str(formData, "id");
  if (!UUID.test(id)) return;
  const supabase = await createClient();
  await supabase.from("platform_club_invites").update({ revoked_at: new Date().toISOString() }).eq("id", id);
  refresh();
}

/** Steps into a club as a temporary admin and opens its Hem. */
export async function startVisit(formData: FormData) {
  const clubId = str(formData, "club");
  if (!UUID.test(clubId)) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("start_support_visit", { p_club_id: clubId });
  if (error && !/already_member/.test(error.message)) redirect(`/admin/foreningar?klubb=${clubId}&fel=1`);
  redirect(`/klubb/${clubId}/hem`);
}

/** Leaves the club, with a short note of what was done, and goes back to the admin page. */
export async function endVisit(formData: FormData) {
  const clubId = str(formData, "club");
  if (!UUID.test(clubId)) return;
  const supabase = await createClient();
  await supabase.rpc("end_support_visit", { p_club_id: clubId, p_note: str(formData, "note") || null });
  refresh();
  redirect(`/admin/foreningar?klubb=${clubId}`);
}

export type AdminFormState = { status: "idle" | "error" | "done"; message?: string };

export async function addAdmin(_: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const email = str(formData, "email");
  const role = str(formData, "role") === "superadmin" ? "superadmin" : "admin";
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_platform_admin", { p_email: email, p_role: role });
  if (error) {
    return {
      status: "error",
      message: /no_account/.test(error.message)
        ? "Det finns inget konto med den adressen. Personen behöver först logga in i Regia en gång."
        : "Det gick inte att lägga till administratören.",
    };
  }
  refresh();
  return { status: "done", message: "Administratören är tillagd." };
}

export async function removeAdmin(formData: FormData) {
  const id = str(formData, "id");
  if (!UUID.test(id)) return;
  const supabase = await createClient();
  await supabase.rpc("remove_platform_admin", { p_user_id: id });
  refresh();
}
