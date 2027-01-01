import { expect, test, type Page } from "./test";
import { signInHere, skipPlayingIdea, uniqueEmail } from "./helpers";

// Matcher, Fys and Scouting on a club of its own. The creator is admin, so
// every tab is open: log a match, evaluate it, register training and
// availability, set birth years, scout a player and plan coming seasons.

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

const visible = (page: Page, text: string | RegExp) => page.getByText(text).filter({ visible: true }).first();

test("staff evaluate a match, track fitness and scout players", async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  const year = new Date().getFullYear();

  // A new club with three players.
  await page.goto("/kom-igang");
  await signInHere(page, uniqueEmail("stab", testInfo.project.name));
  await expect(page).toHaveURL(/\/kom-igang\/klubb$/);
  await page.getByLabel("Klubbens namn").fill(`Stabsklubben ${testInfo.project.name} ${Date.now()}`);
  await page.getByLabel("Lagets namn").fill("Herr A");
  await page.getByRole("group", { name: "Är några spelare under 18 år?" }).getByText("Nej", { exact: true }).click();
  await page.getByRole("button", { name: "Skapa klubben" }).click();
  await skipPlayingIdea(page);
  await expect(page).toHaveURL(/\/kom-igang\/[0-9a-f-]+\/spelare$/);
  const clubId = page.url().match(/\/kom-igang\/([0-9a-f-]+)\//)![1];
  await page.getByLabel("Spelarlista").fill("1 Test Målvaktsson MV\n4 Test Backsson försvar\n9 Test Anfallsson anfall");
  await page.getByRole("button", { name: "Lägg till i listan" }).click();
  await page.getByRole("button", { name: "Spara 3 spelare" }).click();
  await expect(page).not.toHaveURL(/\/spelare$/);

  // A match in Säsong › Resultat.
  await page.goto(`/klubb/${clubId}/matcher`);
  await expect(page.getByRole("heading", { name: "Matcher", level: 1 })).toBeVisible();
  await expect(visible(page, "Det finns inga matcher den här säsongen än.")).toBeVisible();
  await page.getByRole("link", { name: "Lägg in matcherna under Säsong › Resultat" }).click();
  await page.getByRole("button", { name: "+ Lägg till match" }).click();
  const match = page.getByRole("list", { name: "Matcher" }).getByRole("listitem").first();
  await match.getByLabel("Motståndare").fill("Långbollarna");
  await match.getByLabel("Plats").selectOption({ label: "Hemma" });
  await match.getByLabel("Gjorda").fill("1");
  await match.getByLabel("Insläppta").fill("2");
  await match.getByRole("button", { name: "Spara" }).click();
  await expect(match.getByText("Sparat")).toBeVisible();

  // Matcher: evaluate it.
  await page.goto(`/klubb/${clubId}/matcher`);
  await expect(visible(page, "0 av 1 utvärderade")).toBeVisible();
  await page.getByRole("link", { name: "Utvärdera" }).click();
  // Our side is the club, not the team ("Herr A"); a short name replaces it once set.
  await expect(page.getByRole("heading", { name: /Stabsklubben .* – Långbollarna/, level: 1 })).toBeVisible();
  const matchUrl = page.url();
  await page.goto(`/klubb/${clubId}/installningar`);
  await page.getByLabel("Förkortning (valfri)").fill("stb");
  await page.getByRole("form", { name: "Klubbens namn" }).getByRole("button", { name: "Spara", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Sparat" })).toBeVisible();
  await page.goto(matchUrl);
  await expect(page.getByRole("heading", { name: /STB – Långbollarna/, level: 1 })).toBeVisible();
  await page.getByRole("group", { name: "Långa bollar eller Kort passningsspel" }).getByRole("button", { name: "1", exact: true }).click();
  await page.getByRole("group", { name: "Uppspel", exact: true }).getByRole("button", { name: "3", exact: true }).click();
  await page.getByRole("group", { name: "Test Backsson: spelade" }).getByRole("button", { name: "Startade" }).click();
  await page.getByRole("group", { name: "Test Backsson: matchbetyg" }).getByRole("button", { name: "6", exact: true }).click();
  await page.getByRole("button", { name: "Spara utvärderingen" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Sparat" })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.goto(`/klubb/${clubId}/matcher`);
  await expect(visible(page, "1 av 1 utvärderade")).toBeVisible();
  await expect(visible(page, "Långbollslag")).toBeVisible();
  await page.goto(`/klubb/${clubId}/matcher/monster`);
  await expect(visible(page, /Mönstren syns när minst två matcher är utvärderade/)).toBeVisible();

  // Fys: availability, attendance, birth year, ratings, and the overview.
  await page.goto(`/klubb/${clubId}/fys/tillganglighet`);
  await page.getByRole("group", { name: "Test Anfallsson: status" }).getByRole("button", { name: "Ej spelbar" }).click();
  await expect(page.getByRole("group", { name: "Test Anfallsson: status" }).getByRole("button", { name: "Ej spelbar" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  // The press opens the absence card for that player on the right (TJ, 2026-12-26).
  await expect(page.getByRole("heading", { name: "Frånvaro · Test Anfallsson", level: 2 })).toBeVisible();
  await page.getByRole("button", { name: "Test Målvaktsson", exact: true }).click();
  const absence = page.getByRole("region", { name: "Frånvaro · Test Målvaktsson" });
  await absence.getByRole("button", { name: "Plugg" }).click();
  await absence.getByRole("button", { name: "Lägg till frånvaro" }).click();
  await expect(absence.getByRole("list", { name: "Inlagd frånvaro" })).toContainText("Plugg");
  await absence.getByRole("button", { name: "Ta bort frånvaro för Test Målvaktsson" }).click();
  await expect(absence.getByText("Ingen frånvaro inlagd.")).toBeVisible();
  // One page with two ways in (TJ, 2026-12-27): Trupp › Tillgänglighet is the same page; the old Frånvaro link lands there.
  await page.goto(`/klubb/${clubId}/trupp/franvaro`);
  await expect(page).toHaveURL(/\/trupp\/tillganglighet$/);
  await expect(page.getByRole("group", { name: "Test Anfallsson: status" }).getByRole("button", { name: "Ej spelbar" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.goto(`/klubb/${clubId}/fys/narvaro`);
  // The unavailable player starts as absent.
  await expect(visible(page, "2 av 3 närvarande")).toBeVisible();
  await page.getByRole("button", { name: /Test Målvaktsson/ }).click();
  await page.getByRole("button", { name: "Spara passet" }).click();
  await expect(visible(page, "Passet är sparat")).toBeVisible();
  await expect(visible(page, /1 av 3 närvarande/)).toBeVisible();
  // Or start with nobody present and tick who came. Switching keeps taps, and
  // the choice is remembered for the next session.
  const start = page.getByRole("group", { name: "Börja med" }).filter({ visible: true });
  await start.getByRole("button", { name: "Ingen närvarande" }).click();
  await expect(page.getByText("0 av 3 närvarande", { exact: true }).filter({ visible: true })).toBeVisible();
  await page.getByRole("button", { name: /Test Målvaktsson/ }).click();
  await start.getByRole("button", { name: "Alla närvarande" }).click();
  await expect(page.getByText("2 av 3 närvarande", { exact: true }).filter({ visible: true })).toBeVisible();
  await start.getByRole("button", { name: "Ingen närvarande" }).click();
  await expect(page.getByText("1 av 3 närvarande", { exact: true }).filter({ visible: true })).toBeVisible();
  await page.reload();
  await expect(start.getByRole("button", { name: "Ingen närvarande" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("0 av 3 närvarande", { exact: true }).filter({ visible: true })).toBeVisible();

  await page.goto(`/klubb/${clubId}/alder`);
  // By role, not by label: Next.js can keep a hidden copy of a page it has
  // just rendered (for instant back and forward), and a label search counts
  // hidden fields too. People only ever see the one list.
  await page.getByRole("textbox", { name: "Test Backsson: födelseår" }).fill("1990");
  await page.getByRole("button", { name: /^Spara/ }).click();
  await expect(visible(page, "Sparat")).toBeVisible();

  await page.goto(`/klubb/${clubId}/fys/fystest`);
  await page.getByRole("link", { name: /Test Backsson/ }).click();
  await page.getByRole("group", { name: "Snabbhet" }).getByRole("button", { name: "7", exact: true }).click();
  await page.getByLabel("Snabbhet: testresultat").fill("30 m: 4,30 s");
  await page.getByRole("button", { name: "Spara och nästa spelare" }).click();
  await expect(page).toHaveURL(/spelare=/);

  // Träning › Översikt (TJ, 2026-12-28): the squad as tiles coloured by
  // availability beside the coming training plan; each half opens its tab.
  await page.goto(`/klubb/${clubId}/fys`);
  const squadTiles = page.getByRole("list", { name: "Truppen" });
  await expect(squadTiles.getByRole("listitem").filter({ hasText: "Test Anfallsson" })).toContainText("Borta");
  await expect(squadTiles.getByRole("listitem").filter({ hasText: "Test Backsson" })).toContainText("Spelbar");
  await expect(page.getByRole("region", { name: "Träningsplan" })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.getByRole("link", { name: "Öppna Tillgänglighet" }).click();
  await expect(page).toHaveURL(/\/fys\/tillganglighet$/);

  // Frånvarohistorik (TJ, 2027-01-01): the squad first, then each player. The
  // player marked Ej spelbar missed today's session and is listed first.
  await page.goto(`/klubb/${clubId}/trupp/franvarohistorik`);
  await expect(page.getByRole("heading", { name: "Frånvarohistorik", level: 1 })).toBeVisible();
  const mostAway = page.getByRole("region", { name: "Mest borta" });
  await expect(mostAway.getByRole("link").first()).toContainText("Test Anfallsson");
  await expectNoHorizontalScroll(page);
  await mostAway.getByRole("link").first().click();
  await expect(page.getByRole("heading", { name: /Test Anfallsson/, level: 1 })).toBeVisible();
  // An admin sees that it is an injury or illness, never the cause.
  await expect(visible(page, "I dag: Skada eller sjukdom")).toBeVisible();

  // Scouting: a new player, a report and a target season.
  await page.goto(`/klubb/${clubId}/scouting`);
  await page.getByRole("button", { name: "+ Ny spelare" }).click();
  await page.getByLabel("Namn").fill("Påhittad Mittback");
  await page.getByLabel("Födelseår").fill(String(year - 17));
  await page.getByLabel("Nuvarande klubb").fill("Exempel BK");
  await page.getByRole("combobox", { name: /^Position/ }).selectOption({ label: "Mittback" });
  await page.getByRole("button", { name: "Lägg till" }).click();
  await expect(page.getByRole("heading", { name: /Påhittad Mittback/, level: 1 })).toBeVisible();
  await expect(visible(page, /Spelaren är under 18/)).toBeVisible();
  await page.getByLabel("Match", { exact: true }).fill("Exempel BK – Testlaget");
  await page.getByRole("group", { name: "Huvudspel" }).getByRole("button", { name: "8", exact: true }).click();
  await page.getByLabel("Kort omdöme").fill("Stark i luften.");
  await page.getByRole("button", { name: "Spara rapporten" }).click();
  // Saving closes the player and goes back to the board, with the comment on the card.
  await expect(page.getByTestId("scouting-saved")).toContainText("Påhittad Mittback");
  await expect(page.getByRole("link", { name: /Påhittad Mittback/ })).toContainText("”Stark i luften.”");
  // The new-player form starts empty again, also after Avbryt.
  const newForm = page.getByRole("form", { name: "Ny spelare" });
  await page.getByRole("button", { name: "+ Ny spelare" }).click();
  await expect(newForm.getByLabel("Namn")).toHaveValue("");
  await newForm.getByLabel("Namn").fill("Ska försvinna");
  await newForm.getByRole("button", { name: "Avbryt" }).click();
  await page.getByRole("button", { name: "+ Ny spelare" }).click();
  await expect(newForm.getByLabel("Namn")).toHaveValue("");
  await newForm.getByRole("button", { name: "Avbryt" }).click();

  // Opening the card shows a read-only summary; Ändra opens your report in the form.
  await page.getByRole("link", { name: /Påhittad Mittback/ }).click();
  const summary = page.getByTestId("scouted-summary");
  await expect(summary.getByRole("row", { name: /Huvudspel/ })).toContainText("8");
  await expect(summary).toContainText("”Stark i luften.”");
  await expect(summary.getByRole("region", { name: "Passar identiteten" })).toContainText("%");
  await expectNoHorizontalScroll(page);
  await summary.getByRole("link", { name: "Ändra" }).click();
  await expect(page.getByRole("heading", { name: "Din rapport" })).toBeVisible();
  await expect(page.getByLabel("Kort omdöme")).toHaveValue("Stark i luften.");
  await expect(page.getByRole("group", { name: "Huvudspel" }).getByRole("button", { name: "8", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Kort omdöme").fill("Stark i luften, bra passningar.");
  await page.getByRole("button", { name: "Spara ändringen" }).click();
  await expect(page.getByRole("link", { name: /Påhittad Mittback/ })).toContainText("bra passningar");

  await page.getByRole("link", { name: /Påhittad Mittback/ }).click();
  await page.getByTestId("scouted-summary").getByRole("link", { name: "Ändra" }).click();
  await expect(page.getByRole("region", { name: "Passar identiteten" })).toContainText("%");
  await page.getByRole("group", { name: "Status" }).getByRole("button", { name: "Aktuell för värvning" }).click();
  await page.getByLabel("Aktuell inför säsong").selectOption(String(year + 1));
  await page.getByRole("button", { name: "Spara", exact: true }).click();
  await expect(page.getByTestId("scouting-saved")).toBeVisible();
  await expectNoHorizontalScroll(page);

  await expect(page.getByRole("region", { name: /Aktuell för värvning/ })).toContainText("Påhittad Mittback");
  await expect(page.getByRole("region", { name: /Aktuell för värvning/ })).toContainText("U18");

  // Coming seasons: the candidate shows under Mittback, and a need can be changed.
  await page.goto(`/klubb/${clubId}/scouting/planering`);
  await expect(page.getByRole("row", { name: /Mittback/ })).toContainText("Påhittad Mittback");
  const need = page.getByLabel(`Mittback ${year + 1}: antal ni vill ha`);
  await need.fill("2");
  await need.press("Enter");
  await expect(page.getByRole("row", { name: /Mittback/ }).getByText("1 kvar").first()).toBeVisible();

  // Uppdrag: the admin sends a priority list and a player type to the
  // recruitment team, and both show on the page.
  await page.goto(`/klubb/${clubId}/scouting/uppdrag`);
  await expect(page.getByRole("heading", { name: "Uppdrag", level: 1 })).toBeVisible();
  await expect(page.getByTestId("no-head-scout")).toBeVisible();
  await page.getByRole("button", { name: "+ Nytt uppdrag" }).click();
  const dialog = page.getByRole("dialog", { name: "Nytt uppdrag till rekryteringsteamet" });
  await dialog.getByText("Prioritering", { exact: true }).click();
  await dialog.getByLabel("Dina ord till teamet (valfritt)").fill("Mittbacken först.");
  await dialog.getByRole("button", { name: "Skicka uppdraget" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId("priorities")).toContainText("Mittbacken först.");

  await page.getByRole("button", { name: "+ Nytt uppdrag" }).click();
  await dialog.locator("select").first().selectOption("FB");
  await dialog.getByLabel("Högsta ålder").fill("24");
  await dialog.getByText("Hela rekryteringsteamet").click();
  await dialog.getByRole("button", { name: "Skicka uppdraget" }).click();
  await expect(dialog).toBeHidden();
  const assignment = page.getByTestId("assignment").filter({ hasText: "Ytterback, upp till 24 år" });
  await expect(assignment).toContainText("Ledigt att ta");
  await assignment.getByRole("button", { name: "Avsluta" }).click();
  await expect(assignment).toContainText("Klar");
  await expectNoHorizontalScroll(page);
});
