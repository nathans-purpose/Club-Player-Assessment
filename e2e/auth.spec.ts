import { expect, test } from "./test";
import { signIn } from "./helpers";

test("signed-out visitors see the start page and reach the login page from it", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Regia" })).toBeVisible();
  // Clubs come in by invitation: no "Skapa klubb", a contact form instead.
  await expect(page.getByRole("link", { name: /Skapa (en )?klubb/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Kontakta oss" })).toHaveAttribute("href", "/#kontakt");
  await expect(page.getByRole("heading", { level: 2, name: "Kontakta oss" })).toBeAttached();

  // The menu waits for the visitor's first move (TJ, 2026-12-29), then stays at the top.
  await page.mouse.wheel(0, 300);
  await page.getByRole("link", { name: "Så fungerar det" }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/sa-fungerar-det$/);
  await expect(page.getByRole("heading", { level: 1, name: "En säsong i Regia" })).toBeVisible();

  await page.getByRole("link", { name: "Logga in" }).first().click();
  await expect(page).toHaveURL(/\/logga-in$/);
  await expect(page.getByRole("heading", { level: 1, name: "Logga in" })).toBeVisible();
  await expect(page.getByText("Endast via inbjudan")).toBeVisible();
  await expect(page.getByRole("button", { name: "Fortsätt med Google" })).toBeVisible();
  // No sign-in link button until a password is wrong; no "skapa konto".
  await expect(page.getByRole("button", { name: /Skicka inloggningslänk/ })).toHaveCount(0);
  await expect(page.getByText(/skapa konto/i)).toHaveCount(0);
});

test("the start page's moon button switches to dark mode and the choice stays", async ({ page }) => {
  await page.goto("/");
  await page.mouse.wheel(0, 300);
  const toggle = page.getByRole("switch", { name: "Mörkt läge" });
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await toggle.click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("an invalid email is rejected with a Swedish message", async ({ page }) => {
  await page.goto("/logga-in");
  await page.getByLabel("E-postadress").fill("inte-en-adress");
  await page.getByRole("button", { name: "Logga in", exact: true }).click();
  await expect(page.getByText("Skriv en giltig e-postadress.")).toHaveAttribute("role", "alert");
});

test("a seeded admin signs in with a magic link and sees their club", async ({ page }, testInfo) => {
  await signIn(page, "demo-admin@example.com");
  await expect(page.getByRole("heading", { name: "Hej Demo Admin!" })).toBeVisible();
  const club = page.getByRole("listitem").filter({ hasText: "Exempelklubben IF" });
  await expect(club).toContainText("Admin");
  await page.screenshot({ path: testInfo.outputPath("home.png"), fullPage: true });

  await page.getByRole("button", { name: "Logga ut" }).click();
  await expect(page).toHaveURL(/\/logga-in$/);
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Logga in" }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Hej Demo Admin!" })).toHaveCount(0);
});

test("a new user without a club sees how to join one", async ({ page }) => {
  await signIn(page, `ny-${Date.now()}@example.com`);
  await expect(page.getByRole("heading", { name: "Du är inte med i någon klubb än" })).toBeVisible();
});

test("a broken sign-in link shows an error", async ({ page }) => {
  await page.goto("/auth/callback?code=ogiltig");
  await expect(page).toHaveURL(/\/logga-in\?fel=lank$/);
  await expect(page.getByText("Länken är ogiltig")).toHaveAttribute("role", "alert");
});

test("a user sets a password under Mitt konto and then signs in with it", async ({ page }, testInfo) => {
  const email = `losenord-${testInfo.project.name}-${Date.now()}@example.com`;
  const password = "hemligt-lösen-42";
  await signIn(page, email);
  await page.getByRole("link", { name: "Mitt konto", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Mitt konto" })).toBeVisible();

  await page.getByLabel("Nytt lösenord").fill(password);
  await page.getByLabel("Skriv lösenordet igen").fill("något-annat");
  await page.getByRole("button", { name: "Spara lösenord" }).click();
  await expect(page.getByText("Lösenorden är inte likadana.")).toHaveAttribute("role", "alert");

  await page.getByLabel("Nytt lösenord").fill(password);
  await page.getByLabel("Skriv lösenordet igen").fill(password);
  await page.getByRole("button", { name: "Spara lösenord" }).click();
  await expect(page.getByText("Lösenordet är sparat.")).toBeVisible();

  await page.goto("/");
  await page.getByRole("button", { name: "Logga ut" }).click();
  await expect(page).toHaveURL(/\/logga-in$/);

  await page.getByLabel("E-postadress").fill(email);
  await page.getByLabel("Lösenord", { exact: true }).fill("fel-lösenord");
  await page.getByRole("button", { name: "Logga in", exact: true }).click();
  await expect(page.getByText("Fel e-postadress eller lösenord.")).toHaveAttribute("role", "alert");
  await expect(page.getByRole("button", { name: "Skicka inloggningslänk i stället" })).toBeVisible();

  await page.getByLabel("Lösenord", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Logga in", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "Du är inte med i någon klubb än" })).toBeVisible();
});

test("a wrong password offers a sign-in link instead", async ({ page }) => {
  await page.goto("/logga-in");
  await page.getByLabel("E-postadress").fill("demo-admin@example.com");
  await page.getByLabel("Lösenord", { exact: true }).fill("inte-rätt");
  await page.getByRole("button", { name: "Visa lösenord" }).click();
  await expect(page.getByLabel("Lösenord", { exact: true })).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Logga in", exact: true }).click();
  await expect(page.getByText("Fel e-postadress eller lösenord.")).toHaveAttribute("role", "alert");

  // Supabase allows one email per address per second; the projects share the address.
  await expect(async () => {
    await page.getByRole("button", { name: "Skicka inloggningslänk i stället" }).click();
    await expect(page.getByText("Kolla din e-post")).toBeVisible({ timeout: 2000 });
  }).toPass({ intervals: [1500], timeout: 10_000 });
  await expect(page.getByText("demo-admin@example.com")).toBeVisible();

  await page.getByRole("button", { name: "Använd en annan adress" }).click();
  await expect(page.getByLabel("E-postadress")).toBeVisible();
});
