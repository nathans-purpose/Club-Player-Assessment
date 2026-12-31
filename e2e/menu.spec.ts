import { expect, test } from "./test";
import { goToClubPage, openClubMenu, signInHere, skipPlayingIdea, uniqueEmail } from "./helpers";


// The side menu follows the member's staff role. The creator of a club is
// admin and head coach: every page is in the menu. As Styrelse the
// menu shows the board's pages, and the rest moves to Fler sidor.
test("the menu follows the role and Notiser lists what is waiting", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.goto("/kom-igang");
  await signInHere(page, uniqueEmail("meny", testInfo.project.name));
  await page.getByLabel("Klubbens namn").fill(`Menyklubben ${testInfo.project.name} ${Date.now()}`);
  await page.getByLabel("Lagets namn").fill("Herr A");
  await page.getByRole("group", { name: "Är några spelare under 18 år?" }).getByText("Nej", { exact: true }).click();
  await page.getByRole("button", { name: "Skapa klubben" }).click();
  await skipPlayingIdea(page);
  const clubId = page.url().match(/\/kom-igang\/([0-9a-f-]+)\//)![1];
  await page.getByLabel("Spelarlista").fill("1 Test Målvaktsson MV\n9 Test Anfallsson anfall");
  await page.getByRole("button", { name: "Lägg till i listan" }).click();
  await page.getByRole("button", { name: "Spara 2 spelare" }).click();
  await expect(page).not.toHaveURL(/\/spelare$/);

  // The club's front door is Hem.
  await page.goto(`/klubb/${clubId}`);
  await expect(page).toHaveURL(/\/hem$/);
  await expect(page.getByRole("heading", { name: "Hem", level: 1 })).toBeVisible();
  // No to-dos on Hem (TJ, 2026-12-26): the red mark on Notiser in the menu shows them.
  await expect(page.getByRole("heading", { name: "Väntar på dig" })).toHaveCount(0);
  // The head coach's Hem prepares the next match (TJ, 2026-12-25): every player's availability, the next opponent, the tactics board.
  for (const card of ["Tillgänglighet", "Nästa motståndare", "Taktik"]) {
    await expect(page.getByRole("heading", { name: card, level: 2, exact: true })).toBeVisible();
  }
  // The calendar strip under the cards: two days back, today and the coming two weeks.
  const calendar = page.getByTestId("home-calendar");
  await expect(calendar).toBeVisible();
  await expect(calendar.locator('li[aria-current="date"]')).toContainText("Idag");
  await expect(calendar.locator("ol > li")).toHaveCount(16);
  if (testInfo.project.name === "mobile") {
    // On a phone Hem is small tiles that fit one screen, the calendar too; pressing a tile opens its details in a sheet.
    const lastTile = page.getByTestId("home-tile").last();
    expect((await lastTile.boundingBox())!.y + (await lastTile.boundingBox())!.height).toBeLessThan(812);
    expect((await calendar.boundingBox())!.y + (await calendar.boundingBox())!.height).toBeLessThanOrEqual(812);
    await page.getByRole("button", { name: "Nästa motståndare: visa mer" }).click();
    const sheet = page.getByRole("dialog", { name: "Nästa motståndare" });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole("link", { name: /^Motståndare/ })).toBeVisible();
    await sheet.getByRole("button", { name: "Stäng" }).click();
    await expect(sheet).toBeHidden();
  }

  // Each day in the strip opens that day in Kalender (TJ, 2026-12-26), where a match can be added by hand.
  await calendar.locator('li[aria-current="date"] a').click();
  await expect(page).toHaveURL(/\/kalender\?dag=\d{4}-\d{2}-\d{2}$/);
  const day = page.getByTestId("calendar-dialog");
  await expect(day.getByRole("heading", { name: "Den här dagen" })).toBeVisible();
  await day.getByRole("button", { name: /^Träningsmatch/ }).click();
  await day.getByLabel("Motståndare").fill("Testmotståndet IF");
  await day.getByLabel("Avspark").fill("18:00");
  await day.getByRole("button", { name: "Spara", exact: true }).click();
  await expect(day).toBeHidden();
  await page.locator('[role="gridcell"][aria-current="date"] > button').click();
  await day.getByRole("button", { name: /18:00\s*Testmotståndet IF/ }).click();
  // "Öppna sidan" leaves Kalender with its dialog open; the next page must still take clicks (TJ, 2026-12-27).
  await day.getByRole("link", { name: "Öppna sidan" }).click();
  await expect(page).toHaveURL(/\/matcher\/[0-9a-f-]+$/);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await openClubMenu(page);
  await page.getByRole("navigation", { name: "Klubbens sidor" }).getByRole("link", { name: /^Hem/ }).click();
  await expect(page).toHaveURL(/\/hem$/);

  await openClubMenu(page);
  const nav = page.getByRole("navigation", { name: "Klubbens sidor" });
  // The person's name and role sit at the bottom of the menu.
  await expect(nav.getByText("Huvudtränare", { exact: true })).toBeVisible();
  const links = nav.getByRole("link");
  await expect(links.first()).toHaveText("Hem");
  for (const name of ["Kalender", "Trupp", "Datahub", "Scouting", "Träning", "Match", "Identitet", "Säsong"]) {
    await expect(nav.getByRole("link", { name: new RegExp(`^${name}`) })).toBeVisible();
  }
  await expect(nav.getByText("Fler sidor")).toHaveCount(0);
  // Admin rights alone never open the board's page.
  await expect(nav.getByRole("link", { name: "Styrelse", exact: true })).toHaveCount(0);

  // Notiser and Meddelanden are icons in the top bar, not in the menu (TJ, 2026-12-28).
  await expect(nav.getByRole("link", { name: /^Notiser/ })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: /^Meddelanden/ })).toHaveCount(0);
  await page.goto(`/klubb/${clubId}/hem`);
  // Notiser opens as a layer over Hem; closing it goes back to Hem.
  await page.getByTestId("top-notices").click();
  const layer = page.getByTestId("page-overlay");
  await expect(layer.getByRole("heading", { name: "Notiser", level: 1 })).toBeVisible();
  await expect(page).toHaveURL(/\/notiser$/);
  await layer.getByTestId("overlay-close").click();
  await expect(layer).toHaveCount(0);
  await expect(page).toHaveURL(/\/hem$/);
  await page.getByTestId("top-notices").click();
  const assess = layer.getByText("Du har 2 spelare kvar att bedöma den här säsongen.");
  await expect(assess).toBeVisible();
  // A read notice can be removed (TJ, 2026-12-29) and brought back with Visa rensade.
  await layer.getByRole("button", { name: /^Ta bort: Du har 2 spelare kvar/ }).click();
  await expect(assess).toHaveCount(0);
  await layer.getByTestId("notices-restore").click();
  await expect(assess).toBeVisible();
  // A notice's link goes on to its page, and the layer closes.
  await layer.getByRole("link", { name: "Bedöm spelare" }).first().click();
  await expect(page).toHaveURL(/\/spelare$/);
  await expect(layer).toHaveCount(0);

  // Switch to Styrelse: Träning and Match leave the menu for Fler sidor.
  await page.goto(`/klubb/${clubId}/installningar/roller`);
  await page
    .getByRole("combobox", { name: /^Roll för/ })
    .first()
    .selectOption({ label: "Styrelse" });
  await page.reload();
  await openClubMenu(page);
  // The role under the person's name (the menu also has a link called Styrelse).
  await expect(nav.locator('span.text-xs:text-is("Styrelse")')).toBeVisible();
  await expect(nav.getByRole("link", { name: "Träning" })).toBeHidden();
  // The board gets its own page, Styrelse, high up in the menu.
  await expect(nav.getByRole("link", { name: "Styrelse", exact: true })).toBeVisible();
  await nav.getByText("Fler sidor").click();
  await expect(nav.getByRole("link", { name: "Träning" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Scouting" })).toBeVisible();
  await page.keyboard.press("Escape");
  await goToClubPage(page, "Hem");
  await expect(page.getByRole("heading", { name: "Hem", level: 1 })).toBeVisible();
  // Hem follows the role too: the board sees its own work (TJ, 2026-12-24), not the squad, the pitch, Matcher or Träning.
  for (const card of ["Möten", "Beslut", "Årshjul", "Ekonomi", "Närmaste"]) {
    await expect(page.getByRole("heading", { name: card, level: 2, exact: true })).toBeVisible();
  }
  await expect(page.getByRole("heading", { name: "Truppen", level: 2, exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Planen", level: 2, exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Matcher", level: 2, exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Träning och tillgänglighet", level: 2 })).toHaveCount(0);
  await expect(page.getByTestId("home-calendar")).toBeVisible();

  // Ekonomi is an item of its own for the board. Styrelse's pages open under
  // it in the menu, and each item's arrow shows its pages without leaving.
  await openClubMenu(page);
  await expect(nav.getByRole("link", { name: "Ekonomi", exact: true })).toBeVisible();
  // So is Personal, the club's staff in one list (TJ, 2026-12-24).
  await expect(nav.getByRole("link", { name: "Personal", exact: true })).toBeVisible();
  if (testInfo.project.name === "desktop") {
    await expect(nav.getByRole("link", { name: "Beslut", exact: true })).toHaveCount(0);
    await nav.getByRole("button", { name: "Visa sidorna under Styrelse" }).click();
    await nav.getByRole("link", { name: "Beslut", exact: true }).click();
    await expect(page).toHaveURL(/\/styrelse\/beslut$/);
    await openClubMenu(page);
    await expect(nav.getByRole("link", { name: "Beslut", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(nav.getByRole("link", { name: "Årshjul", exact: true })).toBeVisible();
    // One item open at a time: opening Datahub's pages closes Styrelse's.
    await nav.getByRole("button", { name: "Visa sidorna under Datahub" }).click();
    await expect(nav.getByRole("link", { name: "Data", exact: true })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Årshjul", exact: true })).toHaveCount(0);
  } else {
    // The phone's menu keeps to the tiles: no pages under them.
    await expect(nav.getByRole("link", { name: "Beslut", exact: true })).toHaveCount(0);
    // On a phone, Meny opens the whole menu at once. With "Smal meny först" on,
    // it first opens a narrow bar of symbols only; its arrow opens the whole menu.
    const quickFirst = page.getByRole("switch", { name: "Smal meny först" });
    await expect(quickFirst).toHaveAttribute("aria-checked", "false");
    await quickFirst.click();
    await expect(quickFirst).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /^Meny/ }).click();
    const quick = page.getByRole("navigation", { name: "Snabbmeny" });
    await expect(quick.getByRole("link", { name: "Ekonomi" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Inställningar" }).filter({ visible: true })).toHaveCount(0);
    await quick.getByRole("link", { name: "Ekonomi" }).click();
    await expect(page).toHaveURL(/\/ekonomi$/);
  }
});
