import { expect, test } from "./test";
import { signInHere, skipPlayingIdea, uniqueEmail } from "./helpers";

// Styrelsens verksamhetsår (TJ, 2026-12-24): every board year has its own
// decisions and year wheel. From a month before a new year the board goes
// through what follows along; otherwise the year starts by itself.
test("the board goes through a new year and can look back at the old one", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.goto("/kom-igang");
  await signInHere(page, uniqueEmail("styrelsear", testInfo.project.name));
  await page.getByLabel("Klubbens namn").fill(`Årsklubben ${testInfo.project.name} ${Date.now()}`);
  await page.getByLabel("Lagets namn").fill("Herr A");
  await page.getByRole("group", { name: "Är några spelare under 18 år?" }).getByText("Nej", { exact: true }).click();
  await page.getByRole("button", { name: "Skapa klubben" }).click();
  await skipPlayingIdea(page);
  const clubId = page.url().match(/\/kom-igang\/([0-9a-f-]+)\//)![1];
  await page.goto(`/klubb/${clubId}/installningar/roller`);
  await page.getByRole("combobox", { name: /^Roll för/ }).first().selectOption({ label: "Styrelse / ägare" });
  await page.waitForLoadState("networkidle");

  // A decision and a year wheel for the current year.
  await page.goto(`/klubb/${clubId}/styrelse/beslut?nytt=1`);
  await page.getByRole("textbox", { name: "Beslut" }).fill("Söka kommunens anläggningsbidrag");
  await page.getByRole("button", { name: "Spara" }).click();
  await expect(page.getByRole("cell", { name: /^Söka kommunens anläggningsbidrag/ })).toBeVisible();
  await page.goto(`/klubb/${clubId}/styrelse/arshjul`);
  await page.getByRole("button", { name: "Använd mallen" }).click();
  await expect(page.getByText("Årsmöte").first()).toBeVisible();
  await expect(page.getByLabel("Styrelsens år börjar i")).toHaveValue("1");

  await page.goto(`/klubb/${clubId}/styrelse/aret`);
  await expect(page.getByRole("heading", { name: /^Året i korthet/ })).toBeVisible();

  // The review opens in December; the rest of the year it says when.
  await page.goto(`/klubb/${clubId}/styrelse/nytt-ar`);
  const next = new Date().getUTCFullYear() + 1;
  if (new Date().getUTCMonth() !== 11) {
    await expect(page.getByText(new RegExp(`Genomgången inför ${next} öppnar`))).toBeVisible();
    return;
  }
  await expect(page.getByRole("heading", { name: `Starta styrelseåret ${next}` })).toBeVisible();
  await page.getByRole("radio", { name: "Läggs ner" }).click();
  await page.getByRole("button", { name: /^Nästa: Årshjul och möten/ }).click();
  await page.getByRole("radio", { name: "Ta bort" }).first().click();
  await page.getByLabel(`Ny punkt för ${next}`).fill("Jubileumsfest");
  await page.getByRole("button", { name: "+ Lägg till" }).click();
  await expect(page.getByText("Jubileumsfest")).toBeVisible();
  await page.getByRole("button", { name: /^Nästa: Mål och budget/ }).click();
  await page.getByRole("button", { name: /^Nästa: Klart/ }).click();
  await expect(page.getByText("1 läggs ner")).toBeVisible();
  await page.getByRole("button", { name: `Starta styrelseåret ${next}` }).click();
  await expect(page).toHaveURL(/\/styrelse\/beslut/);

  // The new year is current; the old one opens for reading with its dropped decision.
  await page.getByText(String(next), { exact: true }).first().click();
  await page.getByRole("button", { name: new RegExp(`^${next - 1}`) }).click();
  await expect(page.getByRole("status")).toContainText(`Du tittar på ${next - 1}`);
  await expect(page.getByText("lades ner vid årsskiftet")).toBeVisible();
  await page.getByRole("button", { name: `Till ${next}` }).click();
  await expect(page.getByRole("status")).toHaveCount(0);
});
