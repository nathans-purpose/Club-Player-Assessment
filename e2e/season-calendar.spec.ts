import { expect, test } from "@playwright/test";
import { goToClubPage, signInHere, uniqueEmail } from "./helpers";

// Kom igång 4: how the season looks (a month is enough), the training days
// per part of the year, and the squad confirmed before the league starts.
test("a club describes its season and confirms the squad before the league starts", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.goto("/kom-igang");
  await signInHere(page, uniqueEmail("sasong", testInfo.project.name));
  await page.getByLabel("Klubbens namn").fill(`Säsongsklubben ${testInfo.project.name} ${Date.now()}`);
  await page.getByLabel("Lagets namn").fill("Herr A");
  await page.getByRole("group", { name: "Är några spelare under 18 år?" }).getByText("Nej", { exact: true }).click();
  await page.getByRole("button", { name: "Skapa klubben" }).click();
  await page.getByRole("link", { name: "Bestäm senare →" }).click();

  await expect(page).toHaveURL(/\/kom-igang\/[0-9a-f-]+\/sasong$/);
  const clubId = page.url().match(/kom-igang\/([0-9a-f-]+)\//)![1];
  await expect(page.getByRole("heading", { name: "Hur ser säsongen ut?" })).toBeVisible();

  // Preseason began last month (only the month is known); the league starts in ten days, so the squad is due now.
  const month = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  const now = new Date();
  const lastMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const league = new Date(now.getTime() + 10 * 86_400_000);
  await page.getByLabel("Försäsongen börjar", { exact: true }).selectOption(month(lastMonth));
  await page.getByRole("radio", { name: "Ja" }).click();
  await page.getByRole("button", { name: "+ Lägg till cupmatch" }).click();
  await page.getByLabel("Cupmatch 1", { exact: true }).selectOption(month(lastMonth));
  await page.getByLabel("Cupmatch 1, dag (valfritt)").fill("14");
  await page.getByLabel("Serien börjar", { exact: true }).selectOption(month(league));
  await page.getByLabel("Serien börjar, dag (valfritt)").fill(String(league.getUTCDate()));

  // Four sessions in preseason, two in the season.
  await page.getByRole("radio", { name: "Olika under året" }).click();
  await expect(page.getByRole("group", { name: "Träningsdagar, Säsong" })).toBeVisible();
  await expect(page.getByText("4 gånger i veckan")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("kom-igang-sasong.png"), fullPage: true });
  await page.getByRole("button", { name: "Spara och fortsätt" }).click();
  await expect(page).toHaveURL(/\/kom-igang\/[0-9a-f-]+\/spelide$/);
  await page.getByRole("link", { name: "Gör det senare och fortsätt med spelarna →" }).click();
  await page.getByLabel("Spelarlista").fill("1 Test Målvaktsson MV\n9 Test Anfallsson anfall\n5 Test Backsson försvar");
  await page.getByRole("button", { name: "Lägg till i listan" }).click();
  await page.getByRole("button", { name: "Spara 3 spelare" }).click();
  await expect(page).not.toHaveURL(/\/spelare$/);

  // Hem tells where in the season the club is; the admin (head coach) is asked to confirm the squad.
  await page.goto(`/klubb/${clubId}/hem`);
  await expect(page.getByTestId("season-line")).toContainText("Försäsong");
  await page.goto(`/klubb/${clubId}/notiser`);
  await expect(page.getByText(/Markera vilka spelare som är kvar i truppen: 3 av 3 återstår/).first()).toBeVisible();

  // Trupp › Fastställ truppen.
  await page.goto(`/klubb/${clubId}/faststall`);
  await expect(page.getByRole("heading", { name: "Fastställ truppen", level: 1 })).toBeVisible();
  await page.getByRole("group", { name: "Test Målvaktsson" }).getByRole("button", { name: "Kvar", exact: true }).click();
  await page.getByRole("group", { name: "Test Anfallsson" }).getByRole("button", { name: "Kvar", exact: true }).click();
  await page.getByRole("group", { name: "Test Backsson" }).getByRole("button", { name: "Inte kvar" }).click();
  await expect(page.getByText("Truppen är fastställd: 2 spelare är kvar.")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: /^Sparat$/ })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("faststall.png"), fullPage: true });
  // Marks save at once and are still there after a reload.
  await page.reload();
  await expect(page.getByRole("group", { name: "Test Backsson" }).getByRole("button", { name: "Inte kvar" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  // The player who is not staying leaves the squad but is not deleted, and comes back when the mark is undone.
  await page.goto(`/klubb/${clubId}/spelare`);
  await expect(page.getByText("Test Backsson")).toHaveCount(0);
  await page.goto(`/klubb/${clubId}/faststall`);
  await page.getByRole("group", { name: "Test Backsson" }).getByRole("button", { name: "Inte kvar" }).click();
  await expect(page.getByRole("group", { name: "Test Backsson" }).getByRole("button", { name: "Inte kvar" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(page.getByRole("status").filter({ hasText: /^Sparat$/ })).toBeVisible();
  await page.goto(`/klubb/${clubId}/spelare`);
  await expect(page.getByText("Test Backsson").first()).toBeVisible();

  // The same form lives under Inställningar, with the dates kept.
  await goToClubPage(page, "Hem");
  await page.goto(`/klubb/${clubId}/installningar/sasong`);
  await expect(page.getByRole("heading", { name: "Säsong och träning", level: 1 })).toBeVisible();
  await expect(page.getByLabel("Serien börjar", { exact: true })).toHaveValue(month(league));
  await expect(page.getByRole("radio", { name: "Olika under året" })).toHaveAttribute("aria-checked", "true");

  // The admin chooses who may confirm the squad.
  await page.goto(`/klubb/${clubId}/installningar/roller`);
  await expect(page.getByRole("checkbox", { name: "Huvudtränare får fastställa truppen" })).toBeChecked();
  // Controlled by the saved setting, so it ticks once the server has answered.
  await page.getByRole("checkbox", { name: "Assisterande tränare får fastställa truppen" }).click();
  await expect(page.getByRole("checkbox", { name: "Assisterande tränare får fastställa truppen" })).toBeChecked();
});
