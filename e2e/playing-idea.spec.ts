import { expect, test, type Page } from "./test";
import { signInHere, uniqueEmail } from "./helpers";

// Identitet on a club of its own: a playing style as the first step of Kom
// igång, details that follow the basic answer, roles on the pitch, the
// requirement profile, and a board line that the head coach never sees.

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

/** The only member is the admin, so there is one role picker. */
async function setMyRole(page: Page, clubId: string, roleName: string) {
  await page.goto(`/klubb/${clubId}/installningar/roller`);
  const picker = page.getByLabel(/^Roll för /).first();
  const value = await picker.locator("option", { hasText: new RegExp(`^${roleName}$`) }).getAttribute("value");
  await picker.selectOption(value!);
  // The picker follows the saved value once the server has answered.
  await expect(picker).toHaveValue(value!);
  await expect(picker).toBeEnabled();
}

const pressed = (page: Page, group: string, option: string) =>
  expect(page.getByRole("group", { name: group, exact: true }).getByRole("button", { name: option, exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

test("a club describes its playing idea and writes a board-only line", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.goto("/kom-igang");
  await signInHere(page, uniqueEmail("spelide", testInfo.project.name));
  await page.getByLabel("Klubbens namn").fill(`Identitetsklubben ${testInfo.project.name} ${Date.now()}`);
  await page.getByLabel("Lagets namn").fill("Herr A");
  await page.getByRole("group", { name: "Är några spelare under 18 år?" }).getByText("Nej", { exact: true }).click();
  await page.getByRole("button", { name: "Skapa klubben" }).click();

  // Kom igång 3: which parts the club uses, decided later here.
  await expect(page).toHaveURL(/\/kom-igang\/[0-9a-f-]+\/funktioner$/);
  await page.getByRole("link", { name: "Bestäm senare →" }).click();
  await page.getByRole("link", { name: "Fyll i senare →" }).click();

  // Kom igång 5: the playing idea comes first; a ready-made style fills it in.
  await expect(page).toHaveURL(/\/kom-igang\/[0-9a-f-]+\/spelide$/);
  const clubId = page.url().match(/kom-igang\/([0-9a-f-]+)\//)![1];
  await expect(page.getByRole("heading", { name: "Börja med er identitet" })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.getByRole("button", { name: "Välj spelstil" }).click();
  await page.getByRole("button", { name: /^Direkt spel/ }).click();

  // One thread through the playing idea: Spelet, then formation and roles, then
  // the requirement profile, and on to the players, each with Spara och fortsätt.
  await expect(page).toHaveURL(/\/spelide\/spelet\?next=/);
  const trail = page.getByRole("navigation", { name: "Din del steg för steg" });
  await expect(trail.getByRole("link", { name: /Spelet/ })).toHaveAttribute("aria-current", "step");
  await page.getByRole("button", { name: "Spara och fortsätt: Formation och roller →" }).click();
  await expect(page).toHaveURL(/\/spelide\/planen\?next=/);
  await expect(page.getByRole("heading", { name: "Formation och roller" })).toBeVisible();
  await page.getByRole("button", { name: "Spara och fortsätt: Kravprofil →" }).click();
  await expect(page).toHaveURL(/\/spelide\/kravprofil\?next=/);
  await expect(page.getByText("Förslag från identiteten, inte sparat ännu.")).toBeVisible();
  await page.getByRole("button", { name: "Spara och fortsätt med spelarna →" }).click();
  await expect(page).toHaveURL(/\/kom-igang\/[0-9a-f-]+\/spelare$/);
  await page.getByRole("button", { name: "+ Lägg till spelare" }).click();
  await page.getByLabel("Nr, Spelare 1").fill("4");
  await page.getByLabel("Namn, Spelare 1").fill("Test Backsson");
  await page.getByLabel("Lagdel, Spelare 1").selectOption("FÖ");
  await page.getByRole("button", { name: /^Spara \d+ spelare$/ }).click();
  await expect(page).toHaveURL(/\/kom-igang\/[0-9a-f-]+\/ledare$/);

  // Spelet: the ready-made style answered the basic question and its details.
  // The overview shows what has been chosen; Din del holds only the head coach's
  // parts, even for an admin while nobody holds the board's role (TJ, 2026-12-26).
  await page.goto(`/klubb/${clubId}/spelide`);
  await expect(page.getByRole("heading", { name: "Spelet", exact: true })).toBeVisible();
  await expect(page.getByText("4-4-2").first()).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.getByRole("navigation", { name: "Identitetens vyer" }).getByRole("link", { name: "Din del" }).click();
  await expect(page.getByText(/Du fyller i som/)).toContainText("Huvudtränare");
  await expect(page.getByRole("heading", { name: "Om du vill: delar där ingen har rollen ännu" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Fylls i av andra" })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.getByRole("link", { name: /^Spelet Med och utan boll/ }).click();
  await pressed(page, "Hur tar ni er framåt?", "Långt mot en target");
  // The details were answered too, so they are open from the start.
  await expect(page.getByRole("button", { name: /^Dölj fördjupningen \(12 detaljer, 12 besvarade\)/ }).first()).toBeVisible();
  await pressed(page, "Målvaktens utspark", "Långt");
  await page.getByRole("group", { name: "Dribblingar", exact: true }).getByRole("button", { name: "Fler än vanligt" }).click();
  await pressed(page, "Dribblingar", "Fler än vanligt");
  // Taking an answer away leaves the question not chosen: nothing is preselected.
  await page.getByRole("button", { name: "Ta bort svaret på Dribblingar" }).click();
  await expect(page.getByRole("group", { name: "Dribblingar", exact: true }).getByRole("button", { pressed: true })).toHaveCount(0);
  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: testInfo.outputPath("spelet.png"), fullPage: true });

  // Roles on the pitch.
  await page.getByRole("button", { name: "Spara och fortsätt: Formation och roller →" }).click();
  await pressed(page, "Med boll", "4-4-2");
  await page.getByRole("button", { name: /^Vänster mittback:/ }).click();
  await expect(page.getByRole("radio", { name: /Rensande mittback/ })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("radio", { name: /Bollskicklig mittback/ }).click();
  await expect(page.getByRole("button", { name: "Vänster mittback: Bollskicklig mittback" })).toBeVisible();
  await expectNoHorizontalScroll(page);
  // A different shape without the ball shows that shape on its own, with the same
  // eleven players; Sammanlagt blends the two and Båda puts them side by side.
  await page.getByRole("group", { name: "Utan boll", exact: true }).getByRole("button", { name: "4-3-3", exact: true }).click();
  await expect(page.getByRole("group", { name: /^Utan boll:/ }).getByRole("button")).toHaveCount(11);
  const view = page.getByRole("group", { name: "Visa planen" });
  await view.getByRole("button", { name: "Sammanlagt" }).click();
  await expect(page.getByRole("group", { name: /^Sammanlagt:/ }).getByRole("button")).toHaveCount(11);
  await expect(page.getByRole("button", { name: /^Vänstermittfältare med boll, vänsterytter utan boll/ })).toBeVisible();
  await view.getByRole("button", { name: "Båda" }).click();
  await expect(page.getByRole("group", { name: /^Med boll:/ }).getByRole("button")).toHaveCount(11);
  await expect(page.getByRole("group", { name: /^Utan boll:/ }).getByRole("button")).toHaveCount(11);
  await expectNoHorizontalScroll(page);
  await view.getByRole("button", { name: "Med boll" }).click();

  // The requirement profile, saved on the way through Kom igång: a long-ball team
  // needs heading in its centre-backs. Spara och stäng leads back to Identitet.
  await page.getByRole("button", { name: "Spara och fortsätt: Kravprofil →" }).click();
  await expect(page.getByText(/Sparad kravprofil/)).toBeVisible();
  const centreBacks = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: /^Mittback/ }) });
  // The chosen attributes each have a Viktigt/Bra group named after the attribute.
  await expect(centreBacks.getByRole("group", { name: "Huvudspel" })).toBeVisible();
  await expect(centreBacks.getByRole("group", { name: "Dribbling" })).toHaveCount(0);
  await expectNoHorizontalScroll(page);
  // Changes stay on the page until saved, in one go.
  await centreBacks.getByRole("group", { name: "Huvudspel" }).getByRole("button", { name: "Bra" }).click();
  await expect(page.getByText("Ändringar som inte är sparade ännu.")).toBeVisible();
  await page.getByRole("button", { name: "Spara ändringar" }).click();
  await expect(page.getByText("Kravprofilen är sparad.").first()).toBeVisible();
  await page.reload();
  await expect(centreBacks.getByRole("group", { name: "Huvudspel" }).getByRole("button", { name: "Bra" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: "Spara och stäng" }).click();
  await expect(page).toHaveURL(new RegExp(`/klubb/${clubId}/spelide$`));

  // The player card asks what the playing idea needs at the player's position,
  // instead of the shared categories: a defender is rated as a centre-back.
  await page.goto(`/klubb/${clubId}/spelare`);
  await page.getByRole("link", { name: /Test Backsson/ }).first().click();
  await expect(page.getByRole("heading", { name: /^Huvudspel/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Teknik", exact: true })).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Dribbling" })).toHaveCount(0);
  await page.getByRole("group", { name: "Huvudspel" }).getByText("8", { exact: true }).click();
  await expect(page.getByText(/^Passar identiteten: 8/)).toBeVisible();
  await expect(page.getByText("Sparat")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("group", { name: "Huvudspel" }).getByRole("radio", { name: "8" })).toBeChecked();
  await expectNoHorizontalScroll(page);

  // The admin becomes the board for a moment and writes a board-only line.
  await setMyRole(page, clubId, "Styrelse");
  await page.goto(`/klubb/${clubId}/spelide/klubbens-linje`);
  await expect(page.getByText(/Du fyller i som/)).toContainText("Styrelse");
  await page.getByLabel("Något mer klubben står för?").fill("Byta tränare om vi inte är topp 5 i juli");
  await page.getByLabel("Vem ser raden").selectOption("1");
  await page.getByRole("button", { name: "Lägg till" }).click();
  await expect(page.getByText("Byta tränare om vi inte är topp 5 i juli", { exact: true })).toBeVisible();
  await page.getByLabel("Något mer klubben står för?").fill("Ungt lag");
  await page.getByRole("button", { name: "Lägg till" }).click();
  await expect(page.getByText("Ungt lag", { exact: true })).toBeVisible();

  // Back as head coach. The author always keeps seeing their own lines; that other
  // head coaches do not see a board-only line is covered in tests/db/playing-idea.test.ts.
  await setMyRole(page, clubId, "Huvudtränare");
  await page.goto(`/klubb/${clubId}/spelide/klubbens-linje`);
  // An admin who is head coach fills in only the head coach's part (TJ, 2026-12-26),
  // also while nobody holds the board's role: the page says so and is read-only.
  await expect(page.getByText("Styrelsen fyller i den här delen. Du kan läsa den.")).toBeVisible();
  await expect(page.getByText("Ingen i klubben har rollen ännu.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Lägg till" })).toHaveCount(0);
  await expect(page.getByText("Ungt lag", { exact: true })).toBeVisible();
  await expect(page.getByText("Byta tränare om vi inte är topp 5 i juli", { exact: true })).toBeVisible();

  // The budget is kept on the Ekonomi page, not in Identitet: old links lead there.
  // Who else reads or writes which part is covered in tests/db/playing-idea.test.ts.
  await page.goto(`/klubb/${clubId}/spelide/ekonomi`);
  await expect(page).toHaveURL(new RegExp(`/klubb/${clubId}/ekonomi$`));
});
