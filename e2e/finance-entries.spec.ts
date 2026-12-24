import { expect, test } from "./test";
import { signInHere, skipPlayingIdea, uniqueEmail } from "./helpers";

// Ekonomi during the year (TJ, 2026-12-24): a new sponsor or a purchase is
// added as an entry, with a photo or PDF of the receipt, without opening the
// whole budget. The row's outcome is what was typed in by hand plus its entries.
test("an entry with a receipt adds to the row's outcome", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const year = new Date().getFullYear();
  await page.goto("/kom-igang");
  await signInHere(page, uniqueEmail("kvitto", testInfo.project.name));
  await page.getByLabel("Klubbens namn").fill(`Kvittoklubben ${testInfo.project.name} ${Date.now()}`);
  await page.getByLabel("Lagets namn").fill("Herr A");
  await page.getByRole("group", { name: "Är några spelare under 18 år?" }).getByText("Nej", { exact: true }).click();
  await page.getByRole("button", { name: "Skapa klubben" }).click();
  await skipPlayingIdea(page);
  const clubId = page.url().match(/\/kom-igang\/([0-9a-f-]+)\//)![1];
  await page.goto(`/klubb/${clubId}/installningar/roller`);
  await page
    .getByRole("combobox", { name: /^Roll för/ })
    .first()
    .selectOption({ label: "Styrelse / ägare" });
  await page.waitForLoadState("networkidle");

  // A budget with sponsors already partly in, typed by hand.
  await page.goto(`/klubb/${clubId}/ekonomi?ar=${year}`);
  await page.getByRole("button", { name: "Lägg upp budgeten" }).click();
  const sponsors = page.getByRole("textbox", { name: "Sponsorer, budget" });
  await sponsors.fill("100000");
  await page.getByRole("textbox", { name: "Sponsorer, utfall" }).fill("20000");
  await page.getByRole("button", { name: "Spara" }).click();
  await expect(page.getByRole("button", { name: "Ny post" })).toBeVisible();

  // A new sponsor pays: a row of its own, made in the same step, with the agreement as a picture.
  await page.getByRole("button", { name: "Ny post" }).click();
  const dialog = page.getByRole("dialog", { name: `Ny post ${year}` });
  await dialog.getByText("Intäkt (in)").click();
  await dialog.getByLabel("Rad i budgeten").selectOption({ label: "Sponsorer" });
  await dialog.getByLabel("Belopp, kr").fill("15 000");
  await dialog.getByLabel("Vad gäller det?").fill("Byggfirman, första delen");
  await dialog.locator('input[type="file"]:not([capture])').setInputFiles("e2e/fixtures/brand.png");
  await dialog.getByRole("button", { name: "Spara posten" }).click();
  await expect(dialog).toBeHidden();

  // 20 000 by hand + 15 000 as an entry.
  const row = page.getByRole("row", { name: /Sponsorer/ }).first();
  await expect(row).toContainText("35");
  await expect(row).toContainText("1 post");

  // Costs can get a row of their own too.
  await page.getByRole("button", { name: "Ny post" }).click();
  await dialog.getByText("Kostnad (ut)").click();
  await dialog.getByLabel("Rad i budgeten").selectOption({ label: "+ Ny rad …" });
  await dialog.getByLabel("Namn på den nya raden").fill("Matchställ");
  await dialog.getByLabel("Belopp, kr").fill("8400");
  await dialog.getByLabel("Vad gäller det?").fill("Matchställ 20 st");
  await dialog.getByRole("button", { name: "Spara posten" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("row", { name: /Matchställ/ })).toContainText("8");

  // The entries, with the receipt behind its link.
  await page.getByRole("link", { name: "Poster (2)" }).click();
  await expect(page.getByText("Byggfirman, första delen", { exact: true }).filter({ visible: true })).toBeVisible();
  const receipt = page.getByRole("link", { name: "Öppna kvittot: Byggfirman, första delen" });
  const response = await page.request.get((await receipt.getAttribute("href"))!);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("image/jpeg");

  // Removing it takes the outcome back.
  await page.getByRole("button", { name: "Ta bort Byggfirman, första delen" }).click();
  await page.getByRole("dialog", { name: "Ta bort posten?" }).getByRole("button", { name: "Ta bort" }).click();
  await expect(page.getByRole("link", { name: "Poster (1)" })).toBeVisible();
});
