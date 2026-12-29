/** Path of the page where an old link invite is accepted (links are no longer made, TJ 2026-12-29). */
export function invitePath(token: string): string {
  return `/inbjudan/${token}`;
}

const dateFormat = new Intl.DateTimeFormat("sv-SE", { day: "numeric", month: "long", timeZone: "Europe/Stockholm" });

/** "17 oktober" */
export function formatInviteExpiry(expiresAt: string): string {
  return dateFormat.format(new Date(expiresAt));
}

/** The text an inviter sends: where to sign in, the address and the temporary password. */
export function loginMessage({
  intro,
  loginUrl,
  email,
  password,
  expires,
}: {
  intro: string;
  loginUrl: string;
  email: string;
  password: string;
  expires: string;
}): string {
  return [
    "Hej!",
    "",
    intro,
    "",
    `Logga in på ${loginUrl}`,
    `E-post: ${email}`,
    `Tillfälligt lösenord: ${password}`,
    "",
    `Du väljer ett eget lösenord direkt när du har loggat in. Det tillfälliga lösenordet fungerar en gång och gäller till ${expires}.`,
  ].join("\n");
}

/** The same text for someone who already has an account: they only need to sign in. */
export function accessMessage({ intro, loginUrl }: { intro: string; loginUrl: string }): string {
  return ["Hej!", "", intro, "", `Logga in som vanligt på ${loginUrl}, så finns den där.`].join("\n");
}

/** A ready-to-send email the inviter opens in their own mail program. */
export function mailtoHref(email: string, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** "Du är inbjuden som admin i Solna FC i Regia." */
export function clubInviteIntro(clubName: string, appName: string, role: "admin" | "leader"): string {
  return `Du är inbjuden som ${role === "admin" ? "admin" : "ledare"} i ${clubName} i ${appName}.`;
}
