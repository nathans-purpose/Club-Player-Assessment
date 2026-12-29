import { Client } from "pg";
import { signIn, signInWithTemporaryPassword, temporaryPasswordFor, uniqueEmail } from "./helpers";
import { expect, test, type Page } from "./test";

// The admin page for the people who run Regia (TJ, 2026-12-29): requests,
// invitations, clubs and a visit to help a club, plus the superadmin pages.

const DATABASE_URL = process.env.E2E_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:54322/postgres";

async function sql(text: string, values: unknown[] = []) {
  const db = new Client({ connectionString: DATABASE_URL });
  await db.connect();
  try {
    return (await db.query(text, values)).rows;
  } finally {
    await db.end();
  }
}

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test("a superadmin turns a request into an invitation and helps a club", async ({ page, browser }, testInfo) => {
  const email = uniqueEmail("regia-admin", testInfo.project.name);
  await signIn(page, email);
  await sql(
    "insert into public.platform_admins (user_id, role) select id, 'superadmin' from auth.users where email = $1",
    [email],
  );
  const club = `Testklubb ${testInfo.project.name} ${Date.now()}`;
  const contactEmail = `kontakt-${testInfo.project.name}-${Date.now()}@example.com`;
  await sql("insert into public.contact_requests (name, email, club, message) values ($1, $2, $3, $4)", [
    "Anna Andersson",
    contactEmail,
    club,
    "Vi vill prova.",
  ]);

  for (const [path, title] of [
    ["/admin", "Översikt"],
    ["/admin/foreningar", "Föreningar"],
    ["/admin/felanmalningar", "Felanmälningar"],
    ["/admin/besokare", "Besökare"],
    ["/admin/anvandning", "Användning"],
    ["/admin/administratorer", "Administratörer"],
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expectNoHorizontalScroll(page);
  }

  // Request → invitation, with the details filled in.
  await page.goto("/admin/forfragningar");
  const request = page.getByTestId("contact-request").filter({ hasText: club });
  await request.getByRole("link", { name: "Gör till inbjudan" }).click();
  await expect(page.getByLabel("Föreningens namn")).toHaveValue(club);
  await page.getByRole("button", { name: "Skapa inbjudan" }).click();
  await expect(page.getByText("Inbjudan är klar.")).toBeVisible();
  const temporary = await temporaryPasswordFor(page, contactEmail);

  // The contact person signs in with it, chooses a password and lands on creating the club.
  const contactContext = await browser.newContext({ viewport: page.viewportSize() });
  const contact = await contactContext.newPage();
  await signInWithTemporaryPassword(contact, contactEmail, temporary);
  await expect(contact).toHaveURL(/\/kom-igang\/klubb$/);
  await contactContext.close();
  await page.goto("/admin/forfragningar");
  await expect(page.getByTestId("contact-request").filter({ hasText: club })).toHaveCount(0);

  // Step into the demo club; the club's admins see the visit.
  await page.goto("/admin/foreningar");
  await page.getByRole("link", { name: "Exempelklubben IF" }).first().click();
  await page.getByRole("button", { name: /Gå in och hjälp till|Fortsätt hjälpa till/ }).click();
  const banner = page.getByTestId("support-banner");
  await expect(banner).toContainText("som Regia");
  await banner.getByRole("button", { name: "Lämna föreningen" }).click();
  await banner.getByPlaceholder("Vad gjorde du? (valfritt)").fill("Testade adminsidan");
  await banner.getByRole("button", { name: "Lämna", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/foreningar/);
  await expect(page.getByText("Testade adminsidan").first()).toBeVisible();
});

test("ordinary leaders have no admin page", async ({ page }) => {
  await signIn(page, "demo-ledare3@example.com");
  // The not-found page streams in place of the admin page, so skip the fixture's wait for streamed parts.
  await page.mainFrame().goto("/admin");
  await expect(page.getByRole("heading", { name: "Sidan hittades inte" })).toBeVisible();
});
