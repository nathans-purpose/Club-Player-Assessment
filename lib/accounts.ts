import "server-only";
import { normalizeEmail } from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  TEMP_PASSWORD_BY_KEY,
  TEMP_PASSWORD_KEY,
  generateTemporaryPassword,
  generateUnknownPassword,
  tempPasswordExpiry,
} from "@/lib/temp-password";

// Accounts for invited people (TJ, 2026-12-29). Callers must first have
// proven, with the signed-in user's own client, that the user may invite this
// address (the invite row was inserted or is visible through RLS).

export type AccountState = "none" | "pending" | "active";

export type LoginDetails = { email: string; password: string; expiresAt: string };

export type EnsureResult =
  | { kind: "existing" }
  | { kind: "temporary"; login: LoginDetails }
  | { kind: "unavailable" };

/** Which of these addresses have an account, and whether it still waits for its first own password. */
export async function accountStates(emails: string[]): Promise<Map<string, AccountState> | null> {
  const admin = createAdminClient();
  if (!admin) return null;
  const wanted = [...new Set(emails.map(normalizeEmail))];
  const states = new Map<string, AccountState>(wanted.map((e) => [e, "none"]));
  if (wanted.length === 0) return states;
  const { data, error } = await admin.rpc("account_states", { p_emails: wanted });
  if (error) return null;
  for (const row of (data ?? []) as { email: string; state: "pending" | "active" }[]) states.set(row.email, row.state);
  return states;
}

async function findAccount(email: string) {
  const admin = createAdminClient();
  if (!admin) return null;
  const { data } = await admin.rpc("account_states", { p_emails: [email] });
  return ((data ?? []) as { user_id: string; state: "pending" | "active"; invited_by: string | null }[])[0] ?? null;
}

/**
 * Makes sure the invited address can sign in. Someone with an account of
 * their own keeps it untouched. Otherwise the account is created, or its
 * temporary password replaced, and the new temporary password is returned
 * once, to be shown to the inviter.
 */
export async function ensureInvitedAccount(rawEmail: string, inviterId: string): Promise<EnsureResult> {
  const admin = createAdminClient();
  if (!admin) return { kind: "unavailable" };
  const email = normalizeEmail(rawEmail);
  const password = generateTemporaryPassword();
  const expiresAt = tempPasswordExpiry();
  const app_metadata = { [TEMP_PASSWORD_KEY]: expiresAt, [TEMP_PASSWORD_BY_KEY]: inviterId };

  const existing = await findAccount(email);
  if (existing?.state === "active") return { kind: "existing" };
  // Only the person who made the temporary password can make a new one, so
  // nobody can take over an account someone else is about to start using.
  // Other invitations to the address are still taken at the first sign-in.
  if (existing && existing.invited_by !== inviterId) return { kind: "existing" };
  if (existing) {
    const { error } = await admin.auth.admin.updateUserById(existing.user_id, { password, app_metadata });
    return error ? { kind: "unavailable" } : { kind: "temporary", login: { email, password, expiresAt } };
  }

  const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, app_metadata });
  if (error) {
    // Created at the same moment by someone else: treat it as theirs.
    if (error.code === "email_exists") return { kind: "existing" };
    return { kind: "unavailable" };
  }
  return { kind: "temporary", login: { email, password, expiresAt } };
}

/**
 * The temporary password works once: as soon as it has signed someone in, it
 * is swapped for one nobody knows. The session stays, and the person goes on
 * to choose their own password.
 */
export async function spendTemporaryPassword(userId: string): Promise<boolean> {
  const admin = createAdminClient();
  if (!admin) return false;
  const { error } = await admin.auth.admin.updateUserById(userId, { password: generateUnknownPassword() });
  return !error;
}

/** Sets the person's own password and lifts the temporary-password lock. */
export async function finishTemporaryPassword(userId: string, password: string) {
  const admin = createAdminClient();
  if (!admin) return { error: "unavailable" as const };
  const { error } = await admin.auth.admin.updateUserById(userId, {
    password,
    app_metadata: { [TEMP_PASSWORD_KEY]: null, [TEMP_PASSWORD_BY_KEY]: null },
  });
  if (!error) return { error: null };
  return { error: error.code === "weak_password" ? ("weak" as const) : ("failed" as const) };
}

/**
 * Deletes the person's account for good (TJ, 2027-01-01). Callers must first
 * have read the signed-in user's id from their own session and checked
 * account_deletion_blockers(). Their screenshots in Felanmälan go first (the
 * files are kept under <user_id>/); the database trigger
 * forget_deleted_account removes the copies of their name and address, and
 * the foreign keys remove or clear everything else that points at them.
 */
export async function deleteOwnAccount(userId: string): Promise<boolean> {
  const admin = createAdminClient();
  if (!admin) return false;
  const bucket = admin.storage.from("error-reports");
  const { data: files } = await bucket.list(userId, { limit: 1000 });
  const paths = (files ?? []).filter((f) => f.id).map((f) => `${userId}/${f.name}`);
  if (paths.length > 0) {
    const { error } = await bucket.remove(paths);
    if (error) return false;
  }
  const { error } = await admin.auth.admin.deleteUser(userId);
  return !error;
}
