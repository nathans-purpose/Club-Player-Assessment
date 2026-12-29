import { Client } from "pg";
import { openClub, signIn, uniqueEmail } from "./helpers";
import { expect, test, type Page } from "./test";

// Meddelanden från Regia (TJ, 2026-12-29): an administrator answers a fault
// report inside Regia, the person answers in Meddelanden, and once the case
// is closed they can only read it and are pointed to Felanmälan.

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

/** Pictures for TJ when SUPPORT_SHOTS names a folder; after the page's fade-in. */
async function snap(page: Page, name: string) {
  const folder = process.env.SUPPORT_SHOTS;
  if (!folder) return;
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${folder}/${name}.png` });
}

if (process.env.SUPPORT_SHOTS) test.use({ deviceScaleFactor: 2 });

const RECIPIENT: Record<string, string> = {
  mobile: "demo-ledare2@example.com",
  desktop: "demo-ledare3@example.com",
};

test("an administrator writes to a person, who answers until the case is closed", async ({ page, browser }, testInfo) => {
  test.setTimeout(120_000);
  const project = testInfo.project.name;
  const recipient = RECIPIENT[project];
  const note = `Knappen Spara gör inget (${project} ${Date.now()})`;
  const [person] = await sql("select id from auth.users where email = $1", [recipient]);
  await sql(
    "insert into public.error_reports (reporter_id, reporter_name, page, message) values ($1, (select full_name from public.profiles where id = $1), '/', $2)",
    [person.id, note],
  );

  // The administrator answers the report.
  const admin = uniqueEmail("regia-stod", project);
  await signIn(page, admin);
  await sql("insert into public.platform_admins (user_id, role) select id, 'admin' from auth.users where email = $1", [admin]);
  await page.goto("/admin/felanmalningar");
  await page.getByTestId("error-report").filter({ hasText: note }).getByTestId("report-write").click();
  await expect(page.getByTestId("support-to")).toBeVisible();
  await expect(page.getByLabel("Ämne")).toHaveValue("Om din felanmälan");
  await page.getByRole("textbox", { name: "Meddelande" }).fill("Hej! Tack för felanmälan. Vi har rättat Spara-knappen. Fungerar det nu?");
  await page.getByRole("button", { name: "Skicka", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/meddelanden\?id=/);
  await expect(page.getByTestId("support-messages")).toContainText("Vi har rättat Spara-knappen");
  const conversationUrl = page.url();

  // The person reads it in Meddelanden, marked as Regia, and answers.
  const context = await browser.newContext({
    viewport: page.viewportSize() ?? undefined,
    ...(process.env.SUPPORT_SHOTS ? { deviceScaleFactor: 2 } : {}),
  });
  const user = await context.newPage();
  await signIn(user, recipient);
  await openClub(user);
  const clubId = user.url().match(/\/klubb\/([0-9a-f-]+)/)![1];
  await user.goto(`/klubb/${clubId}/meddelanden`);
  const list = user.getByTestId("regia-list");
  await list.getByRole("link", { name: /Om din felanmälan/ }).first().click();
  await expect(user.getByTestId("regia-messages")).toContainText("Vi har rättat Spara-knappen");
  // Typed before the page has woken up, the text is lost: type until Skicka can be pressed.
  const send = user.getByRole("button", { name: "Skicka", exact: true });
  await expect(async () => {
    await user.getByTestId("regia-reply").fill("Ja, nu fungerar det. Tack!");
    await expect(send).toBeEnabled({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await send.click();
  await expect(user.getByTestId("regia-messages")).toContainText("Ja, nu fungerar det", { timeout: 15_000 });
  await snap(user, `${project}-2-anvandare-svarar`);

  // The administrator sees the answer and closes the case.
  await page.goto(conversationUrl);
  await expect(page.getByTestId("support-messages")).toContainText("Ja, nu fungerar det");
  await snap(page, `${project}-1-admin-samtal`);
  await page.getByTestId("support-close").click();
  await expect(page.getByTestId("support-close")).toHaveText("Öppna igen");
  await snap(page, `${project}-3-admin-stangt`);

  // Closed: readable, no answer box, Felanmälan instead.
  await user.reload();
  await expect(user.getByTestId("regia-closed")).toBeVisible();
  await expect(user.getByTestId("regia-reply")).toHaveCount(0);
  await snap(user, `${project}-4-anvandare-stangt`);
  await user.getByRole("button", { name: "Gör en felanmälan" }).click();
  await expect(user.getByRole("dialog")).toBeVisible();
  await context.close();
});

test("an administrator finds anyone by club and writes a new message", async ({ page }, testInfo) => {
  const admin = uniqueEmail("regia-stod-ny", testInfo.project.name);
  await signIn(page, admin);
  await sql("insert into public.platform_admins (user_id, role) select id, 'admin' from auth.users where email = $1", [admin]);
  await page.goto("/admin/meddelanden?ny=1");
  await page.getByTestId("support-search").fill("Exempel");
  await page.getByRole("option", { name: /Demo Ledare Ett/ }).click();
  await expect(page.getByTestId("support-to")).toContainText("Exempelklubben IF");
  await snap(page, `${testInfo.project.name}-0-admin-nytt`);
});
