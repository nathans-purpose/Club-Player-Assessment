import { expect, type Page } from "@playwright/test";

// Local Supabase sends magic links to Mailpit.
const MAILPIT_URL = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

type MailSummary = { ID: string };

async function messageIds(email: string): Promise<Set<string>> {
  const res = await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`);
  const { messages } = (await res.json()) as { messages: MailSummary[] };
  return new Set(messages.map((m) => m.ID));
}

async function newMagicLink(email: string, seen: Set<string>): Promise<string> {
  for (let attempt = 0; attempt < 30; attempt++) {
    const fresh = [...(await messageIds(email))].find((id) => !seen.has(id));
    if (fresh) {
      const message = (await (await fetch(`${MAILPIT_URL}/api/v1/message/${fresh}`)).json()) as { Text: string };
      const link = message.Text.match(/https?:\/\/\S+\/auth\/v1\/verify\S+/)?.[0];
      if (link) return link.replace(/[)\]]+$/, "");
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`No magic link email for ${email}`);
}

/** Requests a magic link on the current page's login form and opens it. */
export async function signInHere(page: Page, email: string) {
  const seen = await messageIds(email);
  await page.getByLabel("E-postadress").fill(email);
  // Supabase allows one email per address per second; the mobile and desktop
  // runs share the seeded accounts, so retry once after a rate-limit message.
  await expect(async () => {
    // With the password left empty, "Logga in" emails a sign-in link.
    await page.getByRole("button", { name: "Logga in", exact: true }).click();
    await expect(page.getByText("Kolla din e-post")).toBeVisible({ timeout: 2000 });
  }).toPass({ intervals: [1500], timeout: 10_000 });
  await page.goto(await newMagicLink(email, seen));
  // New accounts first choose the name others see ("Vad ska du kallas?").
  if (/\/konto\/namn/.test(page.url())) await chooseName(page, nameFor(email));
}

/**
 * First sign-in of an invited person: the temporary password from the
 * invitation, then their own password and their name. Ends on "/".
 */
export async function signInWithTemporaryPassword(page: Page, email: string, temporary: string, own = "eget-losenord-123") {
  await page.goto("/logga-in");
  await page.getByLabel("E-postadress").fill(email);
  await page.getByRole("textbox", { name: "Lösenord" }).fill(temporary);
  await page.getByRole("button", { name: "Logga in", exact: true }).click();
  await expect(page).toHaveURL(/\/byt-losenord$/);
  await page.getByLabel("Nytt lösenord").fill(own);
  await page.getByLabel("Upprepa lösenordet").fill(own);
  await page.getByRole("button", { name: "Spara och fortsätt" }).click();
  // New accounts then choose the name others see.
  await chooseName(page, nameFor(email));
}

/** The temporary password shown to the inviter for one address. */
export async function temporaryPasswordFor(page: Page, email: string) {
  const outcome = page.getByTestId("invite-outcome").filter({ hasText: email });
  return (await outcome.getByTestId("temp-password").innerText()).trim();
}

/** A readable name for a test address, e.g. "meny-desktop-123@example.com" → "Meny Desktop". */
export function nameFor(email: string) {
  return email
    .split("@")[0]
    .split(/[-_.]/)
    .filter((part) => part && !/^\d+$/.test(part))
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(" ");
}

/** Answers "Vad ska du kallas?" and goes on to where the person was going. */
export async function chooseName(page: Page, name: string) {
  await expect(page.getByRole("heading", { name: "Vad ska du kallas?" })).toBeVisible();
  await page.getByLabel("Namn", { exact: true }).fill(name);
  await page.getByRole("button", { name: "Fortsätt" }).click();
  await expect(page).not.toHaveURL(/\/konto\/namn/);
}

export async function signIn(page: Page, email: string) {
  await page.goto("/logga-in");
  await signInHere(page, email);
}

/** A unique address per test run and Playwright project. */
export function uniqueEmail(prefix: string, project: string) {
  return `${prefix}-${project}-${Date.now()}@example.com`;
}

/** Kom igång 3 (Funktioner), 4 (Säsong) and 5 (Identitet) come right after the club is created; most tests skip them. */
export async function skipPlayingIdea(page: Page) {
  await expect(page).toHaveURL(/\/kom-igang\/[0-9a-f-]+\/funktioner(\?|$)/);
  await page.getByRole("link", { name: "Bestäm senare →" }).click();
  await expect(page).toHaveURL(/\/kom-igang\/[0-9a-f-]+\/sasong(\?|$)/);
  await page.getByRole("link", { name: "Fyll i senare →" }).click();
  await expect(page).toHaveURL(/\/kom-igang\/[0-9a-f-]+\/spelide(\?|$)/);
  await page.getByRole("link", { name: "Gör det senare och fortsätt med spelarna →" }).click();
}

/** On small screens the club's menu sits behind the Meny button; on large screens it is always open. */
export async function openClubMenu(page: Page) {
  // Tailwind's lg breakpoint: from 1024 px the menu is a row of icons on the
  // left that opens while the mouse is on it.
  if ((page.viewportSize()?.width ?? 0) >= 1024) {
    await page.getByRole("navigation", { name: "Klubbens sidor" }).hover();
    await page.locator(".club-rail-panel[data-open]").waitFor();
    return;
  }
  const button = page.getByRole("button", { name: /^Meny/ });
  if ((await button.getAttribute("aria-expanded")) === "true") return;
  await button.click();
  // The button opens the whole menu, unless "Smal meny först" is chosen on this device.
  await page.locator("#club-menu").waitFor();
  const more = page.getByRole("button", { name: "Visa hela menyn" });
  if (await more.isVisible()) await more.click();
}

/** Follows a link in the side menu (Hem, Notiser, Trupp, …), opening the menu first on small screens. */
export async function goToClubPage(page: Page, name: string) {
  await openClubMenu(page);
  await page.getByRole("navigation", { name: "Klubbens sidor" }).getByRole("link", { name, exact: true }).click();
  await leaveClubMenu(page);
}

/** Moves the mouse off the side menu on a computer, so it folds back to icons and stops covering the page. */
export async function leaveClubMenu(page: Page) {
  const size = page.viewportSize();
  if ((size?.width ?? 0) < 1024) return;
  await page.mouse.move(size!.width - 20, size!.height - 20);
  await page.locator(".club-rail-panel:not([data-open])").waitFor();
}

/**
 * Opens the gear menu in the top bar (Redigera texter, Inställningar, Mitt konto, Logga ut).
 * On a phone the club pages have no top bar: the same items sit at the bottom of the menu drawer.
 */
export async function openAccountMenu(page: Page) {
  const button = page.getByRole("button", { name: "Konto och inställningar" });
  if (!(await button.isVisible()) && (page.viewportSize()?.width ?? 0) < 640) {
    await openClubMenu(page);
    return;
  }
  if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
}

/** Inställningar, Så räknas det and Mitt konto: in the gear menu in the top bar. */
export async function clickAccountLink(page: Page, name: string) {
  await openAccountMenu(page);
  await page.getByRole("link", { name, exact: true }).click();
}

/** From the start page after signing in: the club's tile opens its Hem (the seeded people are in one club). */
export async function openClub(page: Page) {
  await page.getByTestId("club-tile").first().click();
  await expect(page).toHaveURL(/\/klubb\/[0-9a-f-]+\/hem$/);
}

/** From the start page: the club's Bedöm spelare list. */
export async function openAssessList(page: Page) {
  await openClub(page);
  await page.goto(page.url().replace(/\/hem$/, "/spelare"));
}
