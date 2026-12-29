import { expect, test, type Page } from "./test";
import { signIn, signInHere, skipPlayingIdea, uniqueEmail, clickAccountLink, openAccountMenu, openAssessList } from "./helpers";

// Settings (step 6) on a club of its own, so the demo club the other tests
// read stays as seeded: categories, positions, display options, and what a
// leader may see.

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

/** Signs up a new admin and creates an 11-a-side club without players. */
async function createClub(page: Page, project: string): Promise<string> {
  await page.goto("/kom-igang");
  await signInHere(page, uniqueEmail("installningar", project));
  await expect(page).toHaveURL(/\/kom-igang\/klubb$/);
  await page.getByLabel("Klubbens namn").fill(`Inställningsklubben ${project} ${Date.now()}`);
  await page.getByLabel("Lagets namn").fill("Herr A");
  await page.getByRole("group", { name: "Är några spelare under 18 år?" }).getByText("Nej", { exact: true }).click();
  await page.getByRole("button", { name: "Skapa klubben" }).click();
  await skipPlayingIdea(page);
  await expect(page).toHaveURL(/\/kom-igang\/[0-9a-f-]+\/spelare$/);
  return page.url().match(/\/kom-igang\/([0-9a-f-]+)\//)![1];
}

test("an admin changes categories, positions and display options", async ({ page }, testInfo) => {
  // Many saves in one test; each save now also fetches the page again (lib/supabase/visited-pages.ts).
  test.setTimeout(60_000);
  const clubId = await createClub(page, testInfo.project.name);
  await page.goto(`/klubb/${clubId}/spelare`);
  await clickAccountLink(page, "Inställningar");
  await expect(page.getByRole("heading", { name: "Inställningar", level: 1 })).toBeVisible();
  await expectNoHorizontalScroll(page);

  // Bedömning: a new club without a requirement profile has chosen nothing yet and keeps its categories.
  await page.getByRole("link", { name: /^Bedömning/ }).click();
  await expect(page.getByRole("heading", { name: "Bedömning", level: 1 })).toBeVisible();
  const way = page.getByRole("group", { name: "Hur spelarna bedöms" });
  for (const name of ["Per position", "Alla punkter", "Egen lista"]) {
    await expect(way.getByRole("button", { name })).toHaveAttribute("aria-pressed", "false");
  }
  await expect(page.getByRole("heading", { name: "Nuvarande kategorier" })).toBeVisible();
  const list = page.getByRole("list", { name: "Kategorier" });
  await expect(list.getByRole("listitem")).toHaveCount(6);
  await expect(page.getByText("6 betyg per spelare")).toBeVisible();

  await list.getByLabel("Namn").first().fill("Bollteknik");
  await page.getByRole("button", { name: "Flytta ned Bollteknik" }).click();
  await expect(list.getByLabel("Namn").nth(1)).toHaveValue("Bollteknik");

  // Removing can be undone.
  await page.getByRole("button", { name: "Ta bort Utveckling" }).click();
  await expect(list.getByRole("listitem")).toHaveCount(5);
  await page.getByRole("status").getByRole("button", { name: "Ångra" }).click();
  await expect(list.getByRole("listitem")).toHaveCount(6);
  await page.getByRole("button", { name: "Ta bort Utveckling" }).click();

  // A new deepened category: three subcategories count as three ratings.
  await page.getByRole("button", { name: "+ Lägg till kategori" }).click();
  const added = list.getByRole("listitem").last();
  await added.getByLabel("Namn").fill("Målvaktsspel");
  await added.getByText("Fördjupa").click();
  await added.getByLabel("Underkategori 1", { exact: true }).fill("Utsparkar");
  await added.getByRole("button", { name: "+ Lägg till underkategori" }).click();
  await added.getByLabel("Underkategori 2", { exact: true }).fill("Räddningar");
  await added.getByRole("button", { name: "+ Lägg till underkategori" }).click();
  await added.getByLabel("Underkategori 3", { exact: true }).fill("Positionering");
  await expect(page.getByText("8 betyg per spelare")).toBeVisible();
  await expect(page.getByText("Osparade ändringar")).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.getByRole("button", { name: "Spara ändringar" }).click();
  await expect(page.getByText("Sparat", { exact: true })).toBeVisible();

  await page.reload();
  await expect(list.getByLabel("Namn").nth(1)).toHaveValue("Bollteknik");
  await expect(list.getByRole("listitem")).toHaveCount(6);
  await expect(list.getByLabel("Underkategori 3", { exact: true })).toHaveValue("Positionering");
  const removed = page.getByRole("region", { name: "Borttagna kategorier" });
  await expect(removed).toContainText("Utveckling");
  await page.screenshot({ path: testInfo.outputPath("categories.png"), fullPage: true });

  // Per position: a tile per position; a press opens the pop-up, Spara saves the tile.
  await way.getByRole("button", { name: "Per position" }).click();
  await expect(way.getByRole("button", { name: "Per position" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Anfallare, ändra" }).click();
  const dialog = page.getByRole("dialog", { name: "Anfallare" });
  await dialog.getByRole("button", { name: "Korta passningar", exact: true }).click();
  await dialog.getByRole("button", { name: "Korta passningar viktigt" }).click();
  await dialog.getByRole("button", { name: "Avslut", exact: true }).click();
  await expect(dialog.getByText("2 av högst 12")).toBeVisible();
  await expectNoHorizontalScroll(page);
  await dialog.getByRole("button", { name: "Spara" }).click();
  await expect(dialog).toBeHidden();
  const forwards = page.getByRole("button", { name: "Anfallare, ändra" });
  await expect(forwards).toContainText("Korta passningar");
  await page.reload();
  await expect(forwards).toContainText("Korta passningar");
  await expect(forwards).toContainText("2 av 24");
  await expect(page.getByRole("button", { name: "Målvakt, ändra" })).toContainText("0 av 30");
  await page.screenshot({ path: testInfo.outputPath("assessment-per-position.png"), fullPage: true });

  // Alla punkter: all 30, the goalkeeping ones for goalkeepers only.
  await way.getByRole("button", { name: "Alla punkter" }).click();
  await expect(page.getByText("24 betyg per utespelare, 30 per målvakt")).toBeVisible();

  // Egen lista starts from all and is cut down, a tile at a time, in or out only.
  await way.getByRole("button", { name: "Egen lista" }).click();
  await expect(way.getByRole("button", { name: "Egen lista" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("24 betyg per utespelare, 30 per målvakt")).toBeVisible();
  for (const [tile, name] of [
    ["Teknik", "Huvudspel"],
    ["Fysik", "Spänst"],
    ["Spelförståelse och mentalt", "Andrabollar"],
  ]) {
    await page.getByRole("button", { name: `${tile}, ändra` }).click();
    const pick = page.getByRole("dialog", { name: tile });
    await expect(pick.getByRole("button", { name: /viktigt$/ })).toHaveCount(0);
    await pick.getByRole("button", { name: `✓ ${name}`, exact: true }).click();
    await pick.getByRole("button", { name: "Spara" }).click();
    await expect(pick).toBeHidden();
  }
  await expect(page.getByText("21 betyg per utespelare, 27 per målvakt")).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.reload();
  await expect(page.getByText("21 betyg per utespelare, 27 per målvakt")).toBeVisible();
  await expect(page.getByRole("button", { name: "Teknik, ändra" })).toContainText("8 av 9");
  await page.screenshot({ path: testInfo.outputPath("assessment-own-list.png"), fullPage: true });

  // Positioner på planen: a new 11-a-side club starts with 4-4-2.
  await page.goto(`/klubb/${clubId}/installningar/positioner`);
  const presets = page.getByRole("region", { name: "Uppställningar" });
  await expect(presets.getByRole("button", { name: /^4-4-2/ })).toHaveAttribute("aria-pressed", "true");
  await presets.getByRole("button", { name: /^4-3-3/ }).click();
  await expect(presets.getByRole("button", { name: /^4-3-3/ })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("status").getByRole("button", { name: "Ångra" }).click();
  await expect(presets.getByRole("button", { name: /^4-4-2/ })).toHaveAttribute("aria-pressed", "true");

  await presets.getByRole("button", { name: /^4-3-3/ }).click();
  const pitch = page.getByRole("group", { name: "Planen" });
  await pitch.getByRole("button", { name: "Offensiv mittfältare, dold" }).click();
  await expect(page.getByText("12 spelare på planen")).toBeVisible();
  await expect(page.getByText(/Antalen blir 12, men laget spelar 11 mot 11/)).toBeVisible();
  await page.getByRole("button", { name: "Färre på Offensiv mittfältare" }).click();
  await expect(page.getByText("11 spelare på planen")).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.getByRole("button", { name: "Spara ändringar" }).click();
  await expect(page.getByText("Sparat", { exact: true })).toBeVisible();

  await page.reload();
  await expect(pitch.getByRole("button", { name: "Offensiv mittfältare, visas, 0 behövs" })).toBeVisible();
  await expect(pitch.getByRole("button", { name: "Defensiv mittfältare, visas, 1 behövs" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("positions.png"), fullPage: true });

  // Visning: the screen-friendly mode says "Lägst".
  await page.goto(`/klubb/${clubId}/installningar`);
  await page.getByLabel(/^Skärmvänligt läge/).check();
  await page.getByRole("form", { name: "Visning" }).getByRole("button", { name: "Spara", exact: true }).click();
  await expect(page.getByText("Sparat", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel(/^Skärmvänligt läge/)).toBeChecked();
  await expect(page.getByLabel(/^Anonym ledarvy/)).not.toBeChecked();
  await page.getByRole("link", { name: /^Så räknas det/ }).click();
  await expect(page.getByRole("heading", { name: "Lag, bäst och lägst" })).toBeVisible();
});

test("a leader reads Så räknas det but cannot open the admin settings", async ({ page }, testInfo) => {
  await signIn(page, testInfo.project.name === "mobile" ? "demo-ledare1@example.com" : "demo-ledare2@example.com");
  await openAssessList(page);

  await openAccountMenu(page);
  await expect(page.getByRole("link", { name: "Inställningar" })).toHaveCount(0);
  await clickAccountLink(page, "Så räknas det");
  await expect(page.getByRole("heading", { name: "Så räknas det", level: 1 })).toBeVisible();
  await expect(page.getByText(/Skiljer det 3 steg eller mer/)).toBeVisible();
  await expect(page.getByText(/Närvaron räknas från passen som registreras under Träning/)).toBeVisible();
  await expectNoHorizontalScroll(page);

  const base = page.url().replace(/\/sa-raknas-det$/, "");
  for (const path of ["/positioner", "/visuell-identitet"]) {
    // The page streams, so the 404 shows as the not-found page.
    await page.goto(`${base}${path}`);
    await expect(page.getByRole("heading", { name: "Sidan hittades inte" })).toBeVisible();
  }
  // The demo leaders are head coaches, who set how players are assessed.
  await page.goto(`${base}/kategorier`);
  await expect(page.getByRole("heading", { name: "Bedömning", level: 1 })).toBeVisible();
  // The settings hub sends leaders to the one page they have.
  await page.goto(base);
  await expect(page).toHaveURL(/\/installningar\/sa-raknas-det$/);
});

test("the start page shows one tile per club, and admins invite leaders from it or from Inställningar", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "one run is enough; the seeded admin is shared");
  await signIn(page, "demo-admin@example.com");
  const tile = page.getByTestId("club-tile").first();
  await expect(tile).toBeVisible();
  // Assessing and adding players live inside the club now.
  await expect(page.getByRole("link", { name: "Bedöm spelare" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Lägg till spelare" })).toHaveCount(0);

  await page.getByRole("link", { name: "Bjud in ledare" }).first().click();
  await expect(page).toHaveURL(/\/klubb\/[0-9a-f-]+\/installningar\/ledare$/);
  await expect(page.getByRole("heading", { name: "Bjud in ledare", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Med i klubben" })).toBeVisible();
  await expect(page.getByText("Kom igång", { exact: false })).toHaveCount(0);

  await page.goto(page.url().replace(/\/ledare$/, ""));
  await page.getByRole("link", { name: /^Bjud in ledare/ }).click();
  await expect(page).toHaveURL(/\/installningar\/ledare$/);
});
