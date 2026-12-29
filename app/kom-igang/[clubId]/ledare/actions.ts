"use server";

import { refresh } from "next/cache";
import { APP_NAME } from "@/lib/config";
import { isValidEmail, normalizeEmail } from "@/lib/email";
import { inviteOutcome, type InviteOutcome } from "@/lib/invite-outcome";
import { clubInviteIntro } from "@/lib/invites";
import { createClient } from "@/lib/supabase/server";

export type InviteRowError = { index: number; message: string };
export type CreateInvitesState = {
  status: "idle" | "error" | "done";
  message?: string;
  rowErrors?: InviteRowError[];
  created?: number;
  skipped?: string[];
  /** Sign-in details to send, shown once (temporary passwords, TJ 2026-12-29). */
  outcomes?: InviteOutcome[];
};

const MAX_INVITES = 50;

/**
 * Creates one single-use invite per email and makes sure each person can sign
 * in: a temporary password for new people, nothing new for people who already
 * have an account (they get the club the next time they open Regia).
 */
export async function createInvites(
  clubId: string,
  _prev: CreateInvitesState,
  formData: FormData,
): Promise<CreateInvitesState> {
  let input: unknown;
  try {
    input = JSON.parse(String(formData.get("rows") ?? "[]"));
  } catch {
    input = null;
  }
  if (!Array.isArray(input)) return { status: "error", message: "Listan kunde inte läsas. Försök igen." };

  const rows = input.map((r) => ({
    email: typeof r?.email === "string" ? r.email.trim() : "",
    role: r?.role === "admin" ? ("admin" as const) : ("leader" as const),
    staffRoleId: typeof r?.staffRoleId === "string" && /^[0-9a-f-]{36}$/i.test(r.staffRoleId) ? r.staffRoleId : null,
    // One team to work in; empty = every team. The database ignores teams outside the club.
    teamId: typeof r?.teamId === "string" && /^[0-9a-f-]{36}$/i.test(r.teamId) ? r.teamId : null,
  }));

  const rowErrors: InviteRowError[] = [];
  const seen = new Set<string>();
  rows.forEach((r, index) => {
    if (!r.email) return;
    if (!isValidEmail(r.email)) rowErrors.push({ index, message: "Skriv en giltig e-postadress." });
    else if (seen.has(normalizeEmail(r.email))) rowErrors.push({ index, message: "Adressen finns redan i listan." });
    seen.add(normalizeEmail(r.email));
  });
  if (rowErrors.length > 0) return { status: "error", rowErrors };

  const wanted = rows.filter((r) => r.email).map((r) => ({ ...r, email: normalizeEmail(r.email) }));
  if (wanted.length === 0) return { status: "error", message: "Skriv minst en e-postadress." };
  if (wanted.length > MAX_INVITES) return { status: "error", message: `Högst ${MAX_INVITES} inbjudningar åt gången.` };

  const supabase = await createClient();
  const emails = wanted.map((r) => r.email);
  const [{ data: pending }, { data: members }] = await Promise.all([
    supabase
      .from("invites")
      .select("email")
      .eq("club_id", clubId)
      .is("accepted_at", null)
      .gt("expires_at", new Date().toISOString())
      .in("email", emails),
    // Members' addresses are private; the database only says which of these
    // addresses already belong to someone in the club.
    supabase.rpc("club_member_emails", { p_club_id: clubId, p_emails: emails }),
  ]);

  const memberEmails = new Set(((members ?? []) as string[]).map(normalizeEmail));
  const pendingEmails = new Set((pending ?? []).map((p) => p.email));
  const skipped = emails.filter((e) => memberEmails.has(e) || pendingEmails.has(e));
  const toCreate = wanted.filter((r) => !skipped.includes(r.email));

  if (toCreate.length > 0) {
    const { error } = await supabase
      .from("invites")
      .insert(
        toCreate.map((r) => ({
          club_id: clubId,
          email: r.email,
          role: r.role,
          staff_role_id: r.staffRoleId,
          team_ids: r.role === "admin" || !r.teamId ? null : [r.teamId],
        })),
      );
    if (error) return { status: "error", message: "Det gick inte att skapa inbjudningarna. Försök igen." };
  }

  // Only after RLS has accepted the invitations: the accounts behind them.
  const clubName = await clubNameOf(supabase, clubId);
  const inviterId = await signedInId(supabase);
  const outcomes: InviteOutcome[] = [];
  for (const r of toCreate) {
    outcomes.push(
      await inviteOutcome(r.email, inviterId, `Inbjudan till ${clubName} i ${APP_NAME}`, clubInviteIntro(clubName, APP_NAME, r.role)),
    );
  }

  refresh();
  return { status: "done", created: toCreate.length, skipped, outcomes };
}

async function signedInId(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data } = await supabase.auth.getClaims();
  return String(data?.claims?.sub ?? "");
}

async function clubNameOf(supabase: Awaited<ReturnType<typeof createClient>>, clubId: string) {
  const { data } = await supabase.from("clubs").select("name").eq("id", clubId).maybeSingle();
  return (data?.name as string | undefined) ?? "klubben";
}

export type RenewLoginState = { status: "idle" | "error" | "done"; outcome?: InviteOutcome };

/** "Nytt lösenord" on a waiting invitation: a new temporary password (the old one stops working). */
export async function renewInviteLogin(clubId: string, inviteId: string): Promise<RenewLoginState> {
  const supabase = await createClient();
  // RLS: only the club's admins see its invitations.
  const { data: invite } = await supabase
    .from("invites")
    .select("email, role")
    .eq("id", inviteId)
    .eq("club_id", clubId)
    .is("accepted_at", null)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (!invite?.email) return { status: "error" };
  const clubName = await clubNameOf(supabase, clubId);
  const outcome = await inviteOutcome(
    invite.email,
    await signedInId(supabase),
    `Inbjudan till ${clubName} i ${APP_NAME}`,
    clubInviteIntro(clubName, APP_NAME, invite.role === "admin" ? "admin" : "leader"),
  );
  return { status: "done", outcome };
}
