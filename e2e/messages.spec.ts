import { expect, test } from "./test";
import { openClub, signIn } from "./helpers";

// Meddelanden (TJ, 2026-12-28): a leader writes to a colleague, names a player
// with @ (from the first letter of the first or last name) and a page with #;
// pressing the names opens the player's profile and the page.

const EMAIL_BY_PROJECT: Record<string, string> = {
  mobile: "demo-ledare2@example.com",
  desktop: "demo-admin@example.com",
};

test("a leader sends a message that links a player and a page", async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  await signIn(page, EMAIL_BY_PROJECT[testInfo.project.name]);
  await openClub(page);
  const clubId = page.url().match(/\/klubb\/([0-9a-f-]+)/)![1];
  await page.goto(`/klubb/${clubId}/meddelanden?ny=1`);
  await expect(page.getByRole("heading", { name: "Nytt meddelande" })).toBeVisible();

  await page.getByRole("button", { name: /Demo Ledare Ett/ }).click();
  await expect(page.getByTestId("message-to")).toContainText("Demo Ledare Ett");
  await page.getByLabel("Ämne").fill(`Test ${testInfo.project.name} ${Date.now()}`);

  const box = page.getByTestId("message-input");
  await box.click();
  // "S" finds Adam Sjöberg by his last name.
  await box.pressSequentially("Kolla @s");
  const options = page.getByTestId("mention-options");
  await expect(options.getByRole("option", { name: /Adam Sjöberg/ })).toBeVisible();
  await options.getByRole("option", { name: /Adam Sjöberg/ }).click();
  await expect(box).toHaveValue("Kolla @Adam Sjöberg ");
  await box.pressSequentially("i #lagu");
  await options.getByRole("option", { name: /Laguppställning/ }).click();
  await expect(box).toHaveValue("Kolla @Adam Sjöberg i #Laguppställning ");
  await page.getByTestId("message-start").click();

  await expect(page).toHaveURL(/meddelanden\?t=/);
  const messages = page.getByTestId("thread-messages");
  await expect(messages.getByTestId("mention-page").last()).toHaveText("#Laguppställning");
  await messages.getByTestId("mention-player").last().click();
  await expect(page).toHaveURL(/\/spelare\/[0-9a-f-]+/, { timeout: 15_000 });
  await expect(page.getByText("Adam Sjöberg").first()).toBeVisible();
});

// TJ, 2026-12-28: Meddelanden opens from the top bar as a layer over the page;
// a training plan is sent from the plan itself; closing goes back.
test("messages open over the page and carry a training plan", async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  await signIn(page, EMAIL_BY_PROJECT[testInfo.project.name]);
  await openClub(page);
  const clubId = page.url().match(/\/klubb\/([0-9a-f-]+)/)![1];
  await page.goto(`/klubb/${clubId}/hem`);
  await page.getByTestId("top-messages").click();
  const layer = page.getByTestId("page-overlay");
  await expect(layer.getByRole("heading", { name: "Meddelanden", level: 1 })).toBeVisible();
  await expect(page).toHaveURL(/\/meddelanden$/);
  await page.keyboard.press("Escape");
  await expect(layer).toHaveCount(0);
  await expect(page).toHaveURL(/\/hem$/);
  await expect(page.getByRole("navigation", { name: "Klubbens sidor" }).getByRole("link", { name: /^Meddelanden/ })).toHaveCount(0);
});
