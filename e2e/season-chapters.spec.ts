import { expect, test } from "./test";
import { goToClubPage, openClubMenu, signInHere, uniqueEmail } from "./helpers";

// Every season is its own chapter: an autumn-to-spring club starts its next
// season, and the closed one can still be opened, read-only.
test("a club starts the next season and looks back at the closed one", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.goto("/kom-igang");
  await signInHere(page, uniqueEmail("kapitel", testInfo.project.name));
  await page.getByLabel("Klubbens namn").fill(`Kapitelklubben ${testInfo.project.name} ${Date.now()}`);
  await page.getByLabel("Lagets namn").fill("Herr A");
  await page.getByRole("group", { name: "Hur går er säsong?" }).getByText("Höst till vår").click();
  await page.getByLabel("Ny säsong börjar i").selectOption("7");
  await page.getByRole("group", { name: "Är några spelare under 18 år?" }).getByText("Nej", { exact: true }).click();
  await page.getByRole("button", { name: "Skapa klubben" }).click();
  await expect(page).toHaveURL(/\/kom-igang\/[0-9a-f-]+\/funktioner/);
  const clubId = page.url().match(/kom-igang\/([0-9a-f-]+)\//)![1];

  // An autumn-to-spring season is named over two years.
  await page.goto(`/klubb/${clubId}/installningar/sasong`);
  const chip = page.getByTestId("season-chip");
  await expect(chip).toHaveText(/Säsong \d{4}\/\d{2}/);
  const first = (await chip.textContent())!.replace("Säsong ", "").trim();

  await page.getByRole("link", { name: "Starta nästa säsong" }).click();
  await expect(page.getByRole("heading", { name: /Starta säsong \d{4}\/\d{2}/ })).toBeVisible();
  await expect(page.getByText("Börjar om i")).toBeVisible();
  await page.getByRole("button", { name: "Nästa ›" }).click();
  await expect(page.getByRole("heading", { name: /Vem följer med till/ })).toBeVisible();
  await page.getByRole("button", { name: "Nästa ›" }).click();
  await page.getByRole("button", { name: /Starta säsong/ }).click();
  await expect(page).toHaveURL(/\/hem$/);
  await expect(page.getByTestId("season-chip")).not.toHaveText(new RegExp(first.replace("/", "\\/")));

  // The closed season opens read-only, and the way back is one press.
  // On a phone the season picker sits at the top of the menu drawer.
  await openClubMenu(page);
  await page.getByTestId("season-chip").locator("visible=true").click();
  await page.getByRole("button", { name: new RegExp(`^${first.replace("/", "\\/")}`) }).click();
  // No line across the page: the year chip (amber) shows the closed season,
  // and on a phone the Meny button carries the year.
  const phone = (page.viewportSize()?.width ?? 0) < 640;
  const pastMark = phone
    ? page.getByTestId("menu-past-season")
    : page.locator('[data-testid="season-chip"][data-past="true"]').locator("visible=true");
  await expect(pastMark).toContainText(first);

  // Saving something that belongs to no season (here a scouted player) keeps
  // the chosen year, on the page and on Hem afterwards.
  const chosen = new RegExp(first.replace("/", "\\/"));
  await page.goto(`/klubb/${clubId}/scouting`);
  await page.getByRole("button", { name: "+ Ny spelare" }).click();
  await page.getByLabel("Namn").fill("Påhittad Mittback");
  await page.getByRole("combobox", { name: /^Position/ }).selectOption({ label: "Mittback" });
  await page.getByRole("button", { name: "Lägg till" }).click();
  await expect(page.getByRole("heading", { name: /Påhittad Mittback/, level: 1 })).toBeVisible();
  await expect(page.getByTestId("season-chip").first()).toHaveText(chosen);
  await goToClubPage(page, "Hem");
  await expect(page).toHaveURL(/\/hem$/);
  await expect(page.getByTestId("season-chip").first()).toHaveText(chosen);
  await expect(pastMark).toContainText(first);

  // The way back: the year chip (in the menu on a phone), then the running season.
  await openClubMenu(page);
  await page.getByTestId("season-chip").locator("visible=true").click();
  await page.getByRole("button", { name: /pågår$/ }).locator("visible=true").click();
  await expect(page.locator('[data-testid="season-chip"][data-past="true"]')).toHaveCount(0);
  await expect(page.getByTestId("menu-past-season")).toHaveCount(0);
});
