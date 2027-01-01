import { test as base, type Page } from "@playwright/test";

export { expect, type Page } from "@playwright/test";

// On a full page load, React streams each Suspense boundary into a hidden
// <div id="S:…"> and moves it into place a moment later (React throttles these
// reveals by a few hundred milliseconds). Until then the same text exists twice,
// and a strict locator matches both. After goto and reload, wait for the page to
// be in place before the test reads it.
async function settled(page: Page) {
  await page.waitForFunction(() => !document.querySelector('div[hidden][id^="S:"]'));
}

export const test = base.extend({
  page: async ({ page }, provide) => {
    const goto = page.goto.bind(page);
    const reload = page.reload.bind(page);
    page.goto = async (...args: Parameters<Page["goto"]>) => {
      const response = await goto(...args);
      await settled(page);
      return response;
    };
    page.reload = async (...args: Parameters<Page["reload"]>) => {
      const response = await reload(...args);
      await settled(page);
      return response;
    };
    // Dynamiskt Hem (TJ, 2027-01-01) asks every leader once, on Hem, whether
    // Hem should follow the situation. Tests answer "Nej" so Hem stays the
    // role's own; the dynamic Hem has its own test that answers "Ja".
    await page.addLocatorHandler(page.getByTestId("dynamic-prompt"), async (prompt) => {
      await prompt.getByRole("button", { name: "Nej, behåll som nu" }).click();
      await prompt.waitFor({ state: "detached" });
    });
    await provide(page);
  },
});
