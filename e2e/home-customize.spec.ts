import { expect, test } from "./test";
import { openAccountMenu, signInHere, skipPlayingIdea, uniqueEmail } from "./helpers";

// Anpassa Hem (TJ, 2026-12-26): everyone may arrange their own Hem under
// Inställningar. The role's Hem is the start, and Återställ brings it back.
test("a member arranges their own Hem and can go back to the role's", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.goto("/kom-igang");
  await signInHere(page, uniqueEmail("anpassa", testInfo.project.name));
  await page.getByLabel("Klubbens namn").fill(`Anpassaklubben ${testInfo.project.name} ${Date.now()}`);
  await page.getByLabel("Lagets namn").fill("Herr A");
  await page.getByRole("group", { name: "Är några spelare under 18 år?" }).getByText("Nej", { exact: true }).click();
  await page.getByRole("button", { name: "Skapa klubben" }).click();
  await skipPlayingIdea(page);
  const clubId = page.url().match(/\/kom-igang\/([0-9a-f-]+)\//)![1];

  // Hem itself has no Anpassa button: it starts clean, as the role's Hem.
  await page.goto(`/klubb/${clubId}/hem`);
  await expect(page.getByRole("heading", { name: "Tillgänglighet", level: 2, exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Anpassa Hem" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Matcher", level: 2, exact: true })).toHaveCount(0);

  // Inställningar › Anpassa Hem.
  await openAccountMenu(page);
  await page.getByRole("link", { name: "Inställningar" }).click();
  await page.getByRole("link", { name: /Anpassa Hem/ }).click();
  await expect(page.getByRole("heading", { name: "Anpassa Hem", level: 1 })).toBeVisible();
  const grid = page.getByTestId("home-editor-grid");
  await expect(grid.getByTestId("editor-tile-away")).toBeVisible();

  if ((page.viewportSize()?.width ?? 0) < 640) {
    // A phone (TJ, 2026-12-31): Hem as it looks there, tap a tile to move or
    // remove it, and Lägg till opens a sheet with one row per card.
    await grid.getByRole("button", { name: "Ta bort Tillgänglighet" }).click();
    await expect(grid.getByTestId("editor-tile-away")).toHaveCount(0);
    await expect(page.getByTestId("home-editor-status")).toHaveText(/borttagen/);
    await page.getByRole("button", { name: "Lägg till", exact: true }).click();
    const sheet = page.getByRole("dialog", { name: "Lägg till rutor" });
    await expect(sheet.getByTestId("catalog-tactics")).toContainText("på Hem");
    await expect(sheet.getByTestId("catalog-cash")).toHaveCount(0);
    await sheet.getByRole("button", { name: "Lägg till Matcher" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(grid.getByTestId("editor-tile-match")).toBeVisible();
    await expect(page.getByTestId("home-editor-status")).toHaveText(/tillagd/);
    // The new tile is chosen: it moves one step back, before Taktik.
    await page.getByRole("button", { name: "Flytta Matcher bakåt" }).click();
    await expect(page.getByTestId("home-editor-status")).toHaveText(/Sparat/);
    await expect(grid.locator("li").nth(1)).toHaveAttribute("data-testid", "editor-tile-match");
    // Nothing sticks out sideways (TJ: only up and down).
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
    await page.getByRole("button", { name: "Klar med rutan" }).click();
  } else {
    // The list only holds the pages the member sees: a head coach has no Ekonomi.
    const list = page.getByRole("complementary", { name: "Lägg till rutor" });
    await expect(list.getByTestId("catalog-tactics")).toContainText("på Hem");
    await expect(list.getByTestId("catalog-cash")).toHaveCount(0);

    // Take Tillgänglighet away, and put Matcher in its place.
    await grid.getByRole("button", { name: "Ta bort Tillgänglighet" }).click();
    await expect(grid.getByTestId("editor-tile-away")).toHaveCount(0);
    await expect(page.getByTestId("home-editor-status")).toHaveText(/Sparat/);
    await list.getByRole("button", { name: "Lägg till Matcher, 1 ruta" }).click();
    await expect(grid.getByTestId("editor-tile-match")).toHaveAttribute("data-size", "small");
    await expect(page.getByTestId("home-editor-status")).toHaveText(/Sparat/);

    // Two places don't fit any more: the button says so by being off.
    await expect(list.getByRole("button", { name: /Lägg till Träning och tillgänglighet, 2 rutor/ })).toBeDisabled();
  }

  await page.getByRole("link", { name: "Klar" }).click();
  await expect(page).toHaveURL(/\/hem/);
  await expect(page.getByRole("heading", { name: "Matcher", level: 2, exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tillgänglighet", level: 2, exact: true })).toHaveCount(0);

  // Återställ: the head coach's Hem again.
  await page.goto(`/klubb/${clubId}/installningar/hem`);
  await page.getByRole("button", { name: /Återställ/ }).click();
  await expect(page.getByTestId("home-editor-status")).toHaveText(/igen/);
  await page.goto(`/klubb/${clubId}/hem`);
  await expect(page.getByRole("heading", { name: "Tillgänglighet", level: 2, exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Matcher", level: 2, exact: true })).toHaveCount(0);
});
