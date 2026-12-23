import { expect, test } from "./test";

// "Kontakta oss" on the start page: a visitor describes their club and gets a thank-you.
test("a visitor sends a contact request from the start page", async ({ page }) => {
  await page.goto("/#kontakt");
  const form = page.getByTestId("contact-form");

  await form.getByRole("button", { name: "Skicka" }).click();
  await expect(form.getByText("Skriv ditt namn.")).toBeVisible();
  await expect(form.getByText("Skriv en giltig e-postadress.")).toBeVisible();

  await form.getByLabel("Namn").fill("Anna Andersson");
  await form.getByLabel("E-post").fill(`kontakt-${Date.now()}@example.com`);
  await form.getByLabel("Förening").fill("Exempel IF, herr A");
  await form.getByLabel("Vad vill ni använda Regia till?").fill("Vi är fem ledare i division 4.");
  // Forms sent within a few seconds of loading are taken for bots.
  await page.waitForTimeout(3200);
  await form.getByRole("button", { name: "Skicka" }).click();
  await expect(page.getByTestId("contact-sent")).toHaveText("Tack! Vi har fått ditt meddelande och hör av oss.");
});

test("the requests page is not there for ordinary accounts", async ({ page }) => {
  await page.goto("/forfragningar");
  // Signed out: to the login page.
  await expect(page).toHaveURL(/\/logga-in/);
});
