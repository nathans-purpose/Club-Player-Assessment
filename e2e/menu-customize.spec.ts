import { expect, test } from "./test";
import { openAccountMenu, openClubMenu, signInHere, skipPlayingIdea, uniqueEmail } from "./helpers";

// Anpassa menyn (TJ, 2026-12-26): everyone may order the side menu, put its
// pages under headings of their own, or have them all together.
test("a member orders their own menu with their own headings and can go back", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.goto("/kom-igang");
  await signInHere(page, uniqueEmail("meny", testInfo.project.name));
  await page.getByLabel("Klubbens namn").fill(`Menyklubben ${testInfo.project.name} ${Date.now()}`);
  await page.getByLabel("Lagets namn").fill("Herr A");
  await page.getByRole("group", { name: "Är några spelare under 18 år?" }).getByText("Nej", { exact: true }).click();
  await page.getByRole("button", { name: "Skapa klubben" }).click();
  await skipPlayingIdea(page);
  const clubId = page.url().match(/\/kom-igang\/([0-9a-f-]+)\//)![1];

  await page.goto(`/klubb/${clubId}/hem`);
  await openAccountMenu(page);
  await page.getByRole("link", { name: "Inställningar" }).click();
  await page.getByRole("link", { name: /Anpassa menyn/ }).click();
  await expect(page.getByRole("heading", { name: "Anpassa menyn", level: 1 })).toBeVisible();
  const editor = page.getByTestId("menu-editor");
  const status = page.getByTestId("menu-editor-status");

  // The standard menu: the daily pages, then Klubben with Identitet.
  await expect(editor.getByTestId("menu-section-1").getByRole("textbox")).toHaveValue("Klubben");
  await expect(editor.getByTestId("menu-section-1").getByTestId("menu-item-playingIdea")).toBeVisible();

  // Match one step up, past Taktik and the rest.
  const order = () =>
    editor
      .getByTestId("menu-section-0")
      .locator("[data-testid^=menu-item-]")
      .evaluateAll((rows) => rows.map((r) => r.getAttribute("data-testid")));
  const before = await order();
  await editor.getByRole("button", { name: "Flytta Match uppåt" }).click();
  await expect(status).toHaveText(/Sparat/);
  const after = await order();
  expect(after.indexOf("menu-item-match")).toBe(before.indexOf("menu-item-match") - 1);

  // A heading of one's own, with Taktik under it.
  await page.getByRole("button", { name: "+ Ny rubrik" }).click();
  await expect(status).toHaveText(/Sparat/);
  const own = editor.getByTestId("menu-section-2");
  await own.getByRole("textbox").fill("Matchdag");
  await own.getByRole("textbox").press("Enter");
  await expect(status).toHaveText(/Sparat/);
  await editor.getByRole("combobox", { name: "Flytta Taktik till" }).selectOption({ label: "Matchdag" });
  await expect(own.getByTestId("menu-item-tactics")).toBeVisible();
  await expect(status).toHaveText(/Sparat/);

  // The side menu follows: Matchdag is a heading, with Taktik under it.
  await page.reload();
  await openClubMenu(page);
  const menu = page.getByRole("navigation", { name: "Klubbens sidor" });
  await expect(menu.getByText("Matchdag", { exact: true })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Taktik", exact: true })).toBeVisible();

  // Hide Kalender: gone from the menu, still listed here to show again.
  await page.goto(`/klubb/${clubId}/installningar/meny`);
  await editor.getByRole("button", { name: "Göm Kalender i menyn" }).click();
  await expect(status).toHaveText(/Sparat/);
  await expect(editor.getByTestId("menu-item-calendar")).toHaveAttribute("data-hidden", "");
  await page.reload();
  await openClubMenu(page);
  await expect(menu.getByRole("link", { name: "Kalender", exact: true })).toHaveCount(0);
  await expect(menu.getByRole("link", { name: "Hem", exact: true })).toBeVisible();

  // Everything together: no headings at all.
  await page.goto(`/klubb/${clubId}/installningar/meny`);
  await page.getByRole("button", { name: "Allt tillsammans, utan rubriker" }).click();
  await expect(status).toHaveText(/Sparat/);
  await expect(editor.locator("[data-testid^=menu-section-]")).toHaveCount(1);

  // Återställ: the standard menu again.
  await page.getByRole("button", { name: /Återställ menyn/ }).click();
  await expect(status).toHaveText(/igen/);
  await page.reload();
  await expect(editor.getByTestId("menu-section-1").getByRole("textbox")).toHaveValue("Klubben");
  await expect(editor.getByTestId("menu-item-calendar")).not.toHaveAttribute("data-hidden");
});
