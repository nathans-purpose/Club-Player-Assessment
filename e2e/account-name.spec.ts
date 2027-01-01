import { expect, test } from "./test";
import { nameFor, signIn } from "./helpers";

// Others see the name a person chose; the email address is shown only to them.
test("a new user chooses a name, is greeted by it and can change it", async ({ page }, testInfo) => {
  const email = `namn-${testInfo.project.name}-${Date.now()}@example.com`;
  // signIn answers "Vad ska du kallas?" with a name made from the address.
  await signIn(page, email);
  await expect(page.getByRole("heading", { name: `Hej ${nameFor(email)}!` })).toBeVisible();

  await page.getByRole("link", { name: "Mitt konto", exact: true }).click();
  await expect(page.getByText(email, { exact: true })).toBeVisible();
  await expect(page.getByText("Bara du ser din e-postadress.")).toBeVisible();

  await page.getByLabel("Namn", { exact: true }).fill(email);
  await page.getByRole("button", { name: "Spara namn" }).click();
  await expect(page.getByText("Skriv ett namn, inte en e-postadress.")).toHaveAttribute("role", "alert");

  await page.getByLabel("Namn", { exact: true }).fill("Nina Namnsson");
  await page.getByRole("button", { name: "Spara namn" }).click();
  await expect(page.getByText("Namnet är sparat.")).toBeVisible();

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Hej Nina Namnsson!" })).toBeVisible();
});
