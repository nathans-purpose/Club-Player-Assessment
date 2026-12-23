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
    await provide(page);
  },
});
