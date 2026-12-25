import { expect, test } from "./test";
import { signInHere, skipPlayingIdea, uniqueEmail } from "./helpers";

// Marknadsföring (TJ, 2026-12-25): a post made on the computer, seen in a
// phone, published in test mode (nothing reaches Instagram), then answered
// in Kommentarer and found in Planerat.
test("a carousel is published in test mode and its comments answered", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.goto("/kom-igang");
  await signInHere(page, uniqueEmail("instagram", testInfo.project.name));
  await page.getByLabel("Klubbens namn").fill(`Reklamklubben ${testInfo.project.name} ${Date.now()}`);
  await page.getByLabel("Lagets namn").fill("Herr A");
  await page.getByRole("group", { name: "Är några spelare under 18 år?" }).getByText("Nej", { exact: true }).click();
  await page.getByRole("button", { name: "Skapa klubben" }).click();
  await skipPlayingIdea(page);
  const clubId = page.url().match(/\/kom-igang\/([0-9a-f-]+)\//)![1];

  await page.goto(`/klubb/${clubId}/marknadsforing`);
  await page.getByRole("textbox", { name: "Klubbens Instagram" }).fill("@reklamklubben");
  await page.getByRole("button", { name: "Spara", exact: true }).click();
  await expect(page.getByText("Testläge: inget publiceras på riktigt")).toBeVisible();

  // Two pictures make a carousel by themselves; the phone shows the first of two.
  await page.locator('input[type="file"]').setInputFiles(["e2e/fixtures/brand.png", "e2e/fixtures/crest.png"]);
  await expect(page.getByRole("img", { name: "Bild 2" })).toBeVisible();
  await expect(page.getByRole("radio", { name: /Karusell/ })).toBeChecked();
  await page.getByRole("textbox", { name: "Bildtext" }).fill("Matchdag! Vi tar emot Norrby BK kl. 15:00. #vimotnorrby");
  await expect(page.getByRole("img", { name: "Förhandsvisning i en telefon" })).toContainText("1/2");
  await expect(page.getByRole("img", { name: "Förhandsvisning i en telefon" })).toContainText("#vimotnorrby");
  await page.getByRole("button", { name: "Publicera (test)" }).click();

  // Kommentarer: the post, the note that it was a test, and example comments to answer.
  await expect(page).toHaveURL(/\/marknadsforing\/kommentarer\?inlagg=/);
  await expect(page.getByText("Publicerat i testläge.")).toBeVisible();
  await page.getByRole("button", { name: "Svara" }).first().click();
  await page.getByRole("textbox", { name: /^Svar till/ }).fill("Välkommen! Kiosken öppnar 14:00.");
  await page.getByRole("button", { name: "Svara (test)" }).click();
  await expect(page.getByText("Välkommen! Kiosken öppnar 14:00.")).toBeVisible();

  // Back on Nytt inlägg the form is empty, so the post cannot be sent twice by mistake.
  await page.getByRole("link", { name: "Nytt inlägg", exact: true }).filter({ visible: true }).first().click();
  await expect(page.getByRole("textbox", { name: "Bildtext" })).toHaveValue("");
  await expect(page.getByRole("img", { name: "Bild 1" })).toHaveCount(0);

  // Statistik: the post with test numbers, clearly marked.
  await page.goto(`/klubb/${clubId}/marknadsforing/statistik`);
  await expect(page.getByText("Testsiffror: påhittade tills Instagram är kopplat")).toBeVisible();
  await expect(page.getByRole("rowheader", { name: /Matchdag! Vi tar emot Norrby BK/ })).toBeVisible();

  // Planerat: the week shows it as published in test mode.
  await page.goto(`/klubb/${clubId}/marknadsforing/planerat`);
  await expect(page.getByRole("link", { name: /Publicerat \(test\)/ })).toBeVisible();
});
