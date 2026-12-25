import { expect, test, type Page } from "./test";
import { goToClubPage, signIn } from "./helpers";

// A leader opens Datahub on the demo club: KPIs, the pitch tooltip, radar,
// "Lag, bäst och svagast" with the quick view, and the sortable Data tab.

const EMAIL_BY_PROJECT: Record<string, string> = {
  mobile: "demo-ledare3@example.com",
  desktop: "demo-admin@example.com",
};

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test("a leader explores the squad overview", async ({ page }, testInfo) => {
  await signIn(page, EMAIL_BY_PROJECT[testInfo.project.name]);
  await page.getByRole("link", { name: "Hem" }).click();
  // Hem links to Datahub from its Truppen card. On a phone the card is a small
  // tile, and the link sits in the sheet that opens when it is pressed.
  if (testInfo.project.name === "mobile") {
    await page.getByRole("button", { name: "Truppen: visa mer" }).click();
    await page.getByRole("dialog", { name: "Truppen" }).getByRole("link", { name: "Datahub" }).click();
  } else {
    await page.getByRole("main").getByRole("link", { name: "Datahub" }).click();
  }

  await expect(page.getByRole("heading", { name: "Datahub", level: 1 })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Planen och laget" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Lagets snitt", { exact: true })).toBeVisible();
  await expect(page.getByText("Väntar på bedömningar")).toHaveCount(0);
  await expectNoHorizontalScroll(page);

  // Pitch: a tap pins the tooltip with the players who can play there.
  const striker = page.getByRole("button", { name: /^Anfallare: \d av 2$/ });
  await striker.click();
  await expect(striker).toHaveAttribute("aria-expanded", "true");
  const tooltip = page.locator(`#${await striker.getAttribute("aria-controls")}`);
  await expect(tooltip).toContainText("Melvin Strand");
  await tooltip.getByRole("button", { name: "Stäng" }).click();
  // Focus goes back to the position, and the tooltip stays closed.
  await expect(striker).toBeFocused();
  await expect(striker).toHaveAttribute("aria-expanded", "false");

  // Keyboard focus shows it too, and Esc closes it.
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(striker).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(striker).toHaveAttribute("aria-expanded", "false");

  // The filters sit in a pop-up behind the Filter button; Esc closes it.
  const filter = page.getByRole("button", { name: "Filter", exact: true });
  const openFilter = async () => {
    await filter.click();
    await expect(filter).toHaveAttribute("aria-expanded", "true");
  };
  const closeFilter = async () => {
    await page.keyboard.press("Escape");
    await expect(filter).toHaveAttribute("aria-expanded", "false");
  };

  // Level chips narrow the pitch to natural players; all three is the default.
  await openFilter();
  const levelChips = page.getByRole("group", { name: "Räkna med" });
  await expect(levelChips.getByRole("button", { name: "Alla som kan spela" })).toHaveAttribute("aria-pressed", "true");
  await levelChips.getByRole("button", { name: "Bara naturliga" }).click();
  await expect(levelChips.getByRole("button", { name: "Bara naturliga" })).toHaveAttribute("aria-pressed", "true");
  await closeFilter();
  await striker.click();
  await expect(tooltip).toContainText("Melvin Strand");
  await expect(tooltip).not.toContainText("Funkar bra");
  await expect(tooltip).not.toContainText("Kan spela");
  await striker.click();
  await openFilter();
  await levelChips.getByRole("button", { name: "Alla som kan spela" }).click();

  // Metric chips switch the pitch to an attribute.
  await page.getByRole("group", { name: "Visa på planen" }).getByRole("button", { name: "Teknik" }).click();
  await closeFilter();
  await expect(page.getByRole("button", { name: /^Anfallare: \d,\d$/ })).toBeVisible();

  // Radar: every squad group is drawn; pointing names the groups under the
  // pointer, and a tap shows all the numbers.
  await page.mouse.move(0, 0);
  const radar = page.getByRole("button", { name: "Visa siffrorna" });
  await expect(radar.locator("polygon[data-group]")).not.toHaveCount(0);
  await expect(page.getByRole("columnheader", { name: "Försvar" })).toBeHidden();
  const box = (await radar.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 2);
  await expect(page.getByTestId("radar-hover")).toBeVisible();
  await radar.click();
  await expect(page.getByRole("columnheader", { name: "Försvar" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("heading", { name: "Datahub", level: 1 }).click();

  // Bäst opens the quick view with the metric highlighted; Esc closes it.
  // The match stats sit behind "Visa alla".
  await page.getByRole("button", { name: /^Visa alla \d+$/ }).click();
  const goalsCard = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Mål per match" }) });
  await goalsCard.getByRole("button", { name: /^Bäst, Mål per match/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('[aria-current="true"]').first()).toContainText("Mål per match");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  // Lag opens the Data tab sorted by the metric.
  await goalsCard.getByRole("button", { name: /^Lag, Mål per match/ }).click();
  await expect(page.getByRole("tab", { name: "Data" })).toHaveAttribute("aria-selected", "true");
  await expect(page).toHaveURL(/flik=data/);
  const goalsHeader = page.getByRole("columnheader", { name: /Mål per match/ });
  await expect(goalsHeader).toHaveAttribute("aria-sort", "descending");
  await expectNoHorizontalScroll(page);

  // Sorting by a phase makes the attendance column follow it.
  await page.getByLabel("Sortera efter").selectOption({ label: "Närvaro: Försäsong" });
  await expect(page.getByRole("columnheader", { name: /Närvaro: Försäsong/ })).toHaveAttribute(
    "aria-sort",
    "descending",
  );

  // Squad-group filter and the quick view from a name.
  await page.getByLabel("Lagdel", { exact: true }).selectOption({ label: "Målvakt" });
  await expect(page.getByRole("tabpanel", { name: "Data" }).locator("tbody tr")).toHaveCount(2);
  await page.getByRole("button", { name: "Albin Ekström" }).click();
  await expect(page.getByRole("dialog", { name: "Albin Ekström" })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Stäng" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();

  // Arrow keys move between the tabs.
  await expect(async () => {
    await page.getByRole("tab", { name: "Data" }).focus();
    await page.keyboard.press("ArrowLeft");
    await expect(page.getByRole("tab", { name: "Planen och laget" })).toBeFocused({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await expect(page.getByRole("tab", { name: "Planen och laget" })).toHaveAttribute("aria-selected", "true");
});

test("Trupp opens on the squad list, with Bedöm spelare and Ålder och kontrakt beside it", async ({ page }, testInfo) => {
  await signIn(page, EMAIL_BY_PROJECT[testInfo.project.name]);
  await page.getByRole("link", { name: "Hem" }).click();
  await goToClubPage(page, "Trupp");
  await expect(page).toHaveURL(/\/trupp$/);
  const tabs = page.getByRole("navigation", { name: "Trupp" });
  await expect(tabs.getByRole("link")).toHaveText(["Truppen", "Bedöm spelare", "Fastställ truppen", "Ålder och kontrakt"]);

  // One list, goalkeepers at the top.
  const list = page.getByRole("table", { name: "Hela truppen, från målvakter till anfallare" });
  const rows = list.locator("tbody tr");
  await expect(rows.first()).toContainText("MV");
  await expect(list.getByRole("columnheader", { name: "Matcher" })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await list.getByRole("button", { name: "Namn" }).click();
  await expect(list.getByRole("columnheader", { name: /Namn/ })).toHaveAttribute("aria-sort", "ascending");

  // Filter: by line, then by age; the count says how many are left.
  await page.getByRole("button", { name: "Filtrera" }).click();
  const filter = page.getByRole("group", { name: "Filtrera truppen" });
  await filter.getByLabel("Position").selectOption({ label: "Målvakt" });
  await expect(rows).toHaveCount(2);
  await expect(page.getByText("2 av 17 spelare")).toBeVisible();
  await expect(page.getByRole("button", { name: "Filtrera (1)" })).toBeVisible();
  await filter.getByLabel("Ålder Från").fill("99");
  await expect(page.getByText("Ingen spelare matchar filtret.")).toBeVisible();
  await filter.getByRole("button", { name: "Rensa filter" }).click();
  await expect(rows).toHaveCount(17);
  await page.keyboard.press("Escape");
  await expect(filter).toBeHidden();

  // Assess straight from the list: the search box opens the player card.
  // The heading is for screen readers only; search and add are icons.
  await expect(page.getByRole("heading", { name: "Truppen", level: 1 })).toBeAttached();
  // Only admins add players (the desktop run signs in as one).
  await expect(page.getByRole("link", { name: "Lägg till spelare" })).toHaveCount(testInfo.project.name === "desktop" ? 1 : 0);
  await page.getByRole("button", { name: "Bedöm en spelare" }).click();
  const search = page.getByRole("combobox", { name: "Bedöm en spelare" });
  await expect(search).toBeFocused();
  await search.fill("melvin");
  await expect(page.getByRole("option", { name: /Melvin Strand/ })).toBeVisible();
  await search.press("Enter");
  await expect(page).toHaveURL(/\/spelare\/[0-9a-f-]{36}$/);

  await page.goBack();
  await tabs.getByRole("link", { name: "Ålder och kontrakt" }).click();
  await expect(page.getByRole("heading", { name: "Ålder och kontrakt", level: 1 })).toBeVisible();
  await expectNoHorizontalScroll(page);
  // The old address under Träning still leads here.
  await page.goto(page.url().replace(/\/alder$/, "/fys/alder"));
  await expect(page).toHaveURL(/\/alder$/);
  await expect(page).not.toHaveURL(/\/fys\//);
  // So does the old Lagbild address, now Datahub.
  await page.goto(page.url().replace(/\/alder$/, "/oversikt?flik=data"));
  await expect(page).toHaveURL(/\/datahub\?flik=data$/);
});
