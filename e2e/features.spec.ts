import { expect, test } from "@playwright/test";
import { goToClubPage, openClubMenu, signInHere, uniqueEmail } from "./helpers";

// Kom igång 3: the club picks which parts it uses, with a picture of Hem that
// follows the ticks. A part that is off leaves the menu, Hem and its pages;
// it can be turned on again under Inställningar › Funktioner.
test("the club chooses its parts when it is created and can change them later", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.goto("/kom-igang");
  await signInHere(page, uniqueEmail("funktioner", testInfo.project.name));
  await page.getByLabel("Klubbens namn").fill(`Funktionsklubben ${testInfo.project.name} ${Date.now()}`);
  await page.getByLabel("Lagets namn").fill("Herr A");
  await page.getByRole("group", { name: "Är några spelare under 18 år?" }).getByText("Nej", { exact: true }).click();
  await page.getByRole("button", { name: "Skapa klubben" }).click();

  await expect(page).toHaveURL(/\/kom-igang\/[0-9a-f-]+\/funktioner$/);
  const clubId = page.url().match(/\/kom-igang\/([0-9a-f-]+)\//)![1];
  await expect(page.getByRole("heading", { name: "Vad vill ni använda?" })).toBeVisible();
  const preview = page.getByRole("img", { name: /^Så kan er Hem se ut/ });
  // Every part is on until the club chooses.
  await expect(preview).toHaveAccessibleName(/Taktik, Scouting, Träning, Match, Spelidé, Säsong$/);
  await page.screenshot({ path: testInfo.outputPath("alla.png"), fullPage: true });

  await page.getByRole("checkbox", { name: /^Scouting/ }).uncheck();
  await page.getByRole("checkbox", { name: /^Matcher/ }).uncheck();
  await expect(preview).toHaveAccessibleName("Så kan er Hem se ut: Hem, Notiser, Trupp, Taktik, Träning, Spelidé, Säsong");
  await page.screenshot({ path: testInfo.outputPath("utan-scouting-och-matcher.png"), fullPage: true });
  await page.getByRole("button", { name: "Spara och fortsätt" }).click();

  await expect(page).toHaveURL(/\/kom-igang\/[0-9a-f-]+\/sasong$/);
  await page.getByRole("link", { name: "Fyll i senare →" }).click();
  await expect(page).toHaveURL(/\/kom-igang\/[0-9a-f-]+\/spelide$/);
  await page.getByRole("link", { name: "Gör det senare och fortsätt med spelarna →" }).click();
  await page.getByLabel("Spelarlista").fill("1 Test Målvaktsson MV\n9 Test Anfallsson anfall");
  await page.getByRole("button", { name: "Lägg till i listan" }).click();
  await page.getByRole("button", { name: "Spara 2 spelare" }).click();
  await expect(page).not.toHaveURL(/\/spelare$/);

  await page.goto(`/klubb/${clubId}/hem`);
  await expect(page.getByRole("heading", { name: "Träning och tillgänglighet", level: 2 })).toBeVisible();
  for (const card of ["Matcher", "Scouting"]) {
    await expect(page.getByRole("heading", { name: card, level: 2, exact: true })).toHaveCount(0);
  }
  await openClubMenu(page);
  const nav = page.getByRole("navigation", { name: "Klubbens sidor" });
  await expect(nav.getByRole("link", { name: "Träning" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Scouting" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Match" })).toHaveCount(0);

  // An old link to a part that is off explains it and points to the settings.
  await page.goto(`/klubb/${clubId}/scouting`);
  await expect(page.getByRole("heading", { name: "Scouting är avstängt" })).toBeVisible();
  await page.getByRole("link", { name: "Välj funktioner" }).click();

  await expect(page).toHaveURL(/\/installningar\/funktioner$/);
  await page.getByRole("checkbox", { name: /^Scouting/ }).check();
  await page.getByRole("button", { name: "Spara", exact: true }).click();
  await expect(page.getByText("Sparat. Menyn och Hem visar nu det ni har valt.")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("installningar.png"), fullPage: true });
  await goToClubPage(page, "Scouting");
  await expect(page).toHaveURL(/\/scouting$/);
  await expect(page.getByRole("heading", { name: "Scouting är avstängt" })).toHaveCount(0);
});
