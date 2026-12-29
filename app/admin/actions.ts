"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { APP_NAME } from "@/lib/config";
import { ERROR_REPORT_BUCKET } from "@/lib/error-report";
import { inviteOutcome, type InviteOutcome } from "@/lib/invite-outcome";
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
    .from(kind === "report" ? "error_reports" : kind === "conversation" ? "support_conversations" : "contact_requests")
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

export type InviteFormState = { status: "idle" | "error" | "done"; message?: string; outcome?: InviteOutcome };

const clubInviteSubject = (club: string) => `Inbjudan att starta ${club} i ${APP_NAME}`;
const clubInviteIntro = (club: string) =>
  `Du är inbjuden att starta ${club} i ${APP_NAME}. Du blir föreningens admin och bjuder sedan in era ledare.`;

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
  // A temporary password instead of a link (TJ, 2026-12-29), shown once here.
  const outcome = await inviteOutcome(email, String(claims?.claims?.sub ?? ""), clubInviteSubject(club), clubInviteIntro(club));
  refresh();
  return { status: "done", outcome };
}

export type RenewClubLoginState = { status: "idle" | "error" | "done"; outcome?: InviteOutcome };

/** "Nytt lösenord" on a waiting club invitation. */
export async function renewClubInviteLogin(id: string): Promise<RenewClubLoginState> {
  if (!UUID.test(id)) return { status: "error" };
  const supabase = await createClient();
  // RLS: only Regia's administrators see these.
  const { data: invite } = await supabase
    .from("platform_club_invites")
    .select("email, club_name, accepted_by, club_id, revoked_at, expires_at")
    .eq("id", id)
    .maybeSingle();
  if (!invite || invite.accepted_by || invite.club_id || invite.revoked_at || new Date(invite.expires_at) < new Date()) {
    return { status: "error" };
  }
  const { data: claims } = await supabase.auth.getClaims();
  const outcome = await inviteOutcome(
    invite.email,
    String(claims?.claims?.sub ?? ""),
    clubInviteSubject(invite.club_name),
    clubInviteIntro(invite.club_name),
  );
  return { status: "done", outcome };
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

export type AdminFormState = { status: "idle" | "error" | "done"; message?: string; outcome?: InviteOutcome };

export async function addAdmin(_: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const email = str(formData, "email").toLowerCase();
  const role = str(formData, "role") === "superadmin" ? "superadmin" : "admin";
  const supabase = await createClient();
  let { error } = await supabase.rpc("add_platform_admin", { p_email: email, p_role: role });
  let outcome: InviteOutcome | undefined;
  if (error && /no_account/.test(error.message) && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    // No account yet: one with a temporary password (TJ, 2026-12-29). Only a
    // superadmin gets here, since add_platform_admin checked that first.
    const { data: claims } = await supabase.auth.getClaims();
    outcome = await inviteOutcome(
      email,
      String(claims?.claims?.sub ?? ""),
      `Du är administratör i ${APP_NAME}`,
      `Du är tillagd som administratör i ${APP_NAME}.`,
    );
    if (outcome.kind === "temporary") {
      ({ error } = await supabase.rpc("add_platform_admin", { p_email: email, p_role: role }));
    }
  }
  if (error) {
    return {
      status: "error",
      message: /no_account/.test(error.message)
        ? "Det gick inte att skapa ett konto för adressen just nu. Försök igen."
        : "Det gick inte att lägga till administratören.",
    };
  }
  refresh();
  return { status: "done", message: "Administratören är tillagd.", outcome };
}

export async function removeAdmin(formData: FormData) {
  const id = str(formData, "id");
  if (!UUID.test(id)) return;
  const supabase = await createClient();
  await supabase.rpc("remove_platform_admin", { p_user_id: id });
  refresh();
}

// ---------------------------------------------------------------------------
// Meddelanden från Regia (TJ, 2026-12-29): write to any person with an account.
// ---------------------------------------------------------------------------

export type PersonHit = { userId: string; name: string; clubs: string[] };

/** People by name or club for "Till": names and clubs only, never addresses. */
export async function findPeople(query: string): Promise<PersonHit[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("platform_people", { p_query: query.trim().slice(0, 80) });
  return ((data ?? []) as { user_id: string; full_name: string; clubs: string[] | null }[]).map((r) => ({
    userId: r.user_id,
    name: r.full_name,
    clubs: r.clubs ?? [],
  }));
}

export type SupportFormState = { status: "idle" | "error"; message?: string };

export async function startConversation(_: SupportFormState, formData: FormData): Promise<SupportFormState> {
  const to = str(formData, "to");
  const subject = str(formData, "subject").slice(0, 120);
  const body = str(formData, "body").slice(0, 4000);
  const report = str(formData, "report");
  const request = str(formData, "request");
  if (!UUID.test(to)) return { status: "error", message: "Välj vem meddelandet ska till." };
  if (!subject || !body) return { status: "error", message: "Skriv ett ämne och ett meddelande." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("start_support_conversation", {
    p_user_id: to,
    p_subject: subject,
    p_body: body,
    p_error_report_id: UUID.test(report) ? report : null,
    p_contact_request_id: UUID.test(request) ? request : null,
  });
  if (error || !data) return { status: "error", message: "Det gick inte att skicka. Försök igen." };
  refresh();
  redirect(`/admin/meddelanden?id=${data as string}`);
}

export async function sendSupportReply(_: SupportFormState, formData: FormData): Promise<SupportFormState> {
  const id = str(formData, "id");
  const body = str(formData, "body").slice(0, 4000);
  if (!UUID.test(id) || !body) return { status: "error", message: "Skriv något först." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("send_support_message", { p_conversation_id: id, p_body: body });
  if (error) {
    return {
      status: "error",
      message: /closed/.test(error.message) ? "Ärendet är stängt. Öppna det igen för att skriva." : "Det gick inte att skicka. Försök igen.",
    };
  }
  refresh();
  return { status: "idle" };
}

/** Stänger ärendet (the person can then only read it), or opens it again. */
export async function setConversationClosed(formData: FormData) {
  const id = str(formData, "id");
  if (!UUID.test(id)) return;
  const supabase = await createClient();
  await supabase.rpc("set_support_conversation_closed", { p_conversation_id: id, p_closed: formData.get("closed") === "1" });
  refresh();
}

export async function markConversationRead(id: string) {
  if (!UUID.test(id)) return;
  const supabase = await createClient();
  await supabase.rpc("mark_support_conversation_read", { p_conversation_id: id });
  revalidatePath("/admin", "layout");
}
