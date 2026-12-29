import "server-only";
import { ensureInvitedAccount } from "@/lib/accounts";
import { accessMessage, formatInviteExpiry, loginMessage } from "@/lib/invites";
import { siteOrigin } from "@/lib/site-url";

/** What the inviter sees once for each invited person, with the text to send. */
export type InviteOutcome = {
  email: string;
  /** temporary: a new account or a new temporary password; existing: has an own account already. */
  kind: "temporary" | "existing" | "unavailable";
  password?: string;
  expires?: string;
  subject: string;
  message: string;
};

/**
 * Makes sure the person can sign in, and writes what to send them. Call only
 * after the inviter's own client (RLS) has created or shown the invitation.
 */
export async function inviteOutcome(
  email: string,
  inviterId: string,
  subject: string,
  intro: string,
): Promise<InviteOutcome> {
  const loginUrl = `${await siteOrigin()}/logga-in`;
  const result = await ensureInvitedAccount(email, inviterId);
  if (result.kind === "temporary") {
    const expires = formatInviteExpiry(result.login.expiresAt);
    return {
      email: result.login.email,
      kind: "temporary",
      password: result.login.password,
      expires,
      subject,
      message: loginMessage({ intro, loginUrl, email: result.login.email, password: result.login.password, expires }),
    };
  }
  return { email, kind: result.kind, subject, message: accessMessage({ intro, loginUrl }) };
}
