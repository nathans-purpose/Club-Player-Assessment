import { expect, test, type Page } from "@playwright/test";
import { Client } from "pg";
import { signIn } from "./helpers";

// A demo leader assesses a player end to end: list → form with autosave →
// submit → thank-you → combined view, then resubmits.
// Each Playwright project uses its own leader and player; the test clears that
// assessment first so it can run again.

const DATABASE_URL = process.env.E2E_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:54322/postgres";
// Leader and a player the seed leaves unassessed for that leader, per project.
const SETUP_BY_PROJECT: Record<string, { email: string; player: string }> = {
  mobile: { email: "demo-ledare1@example.com", player: "Theo Wikström" },
  desktop: { email: "demo-ledare2@example.com", player: "Gustav Falk" },
};

async function clearAssessment(email: string, playerName: string) {
  const db = new Client({ connectionString: DATABASE_URL });
  await db.connect();
  try {
    await db.query(
      `delete from assessments a using players p, auth.users u
       where p.id = a.player_id and u.id = a.leader_id and p.full_name = $1 and u.email = $2`,
      [playerName, email],
    );
  } finally {
    await db.end();
  }
}

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

function progressCount(text: string | null) {
  return Number(text?.match(/(\d+) av \d+ spelare bedömda/)?.[1]);
}

test("a leader assesses a player, sees the combined view and resubmits", async ({ page }, testInfo) => {
  const { email, player: playerName } = SETUP_BY_PROJECT[testInfo.project.name];
  await clearAssessment(email, playerName);

  await signIn(page, email);
  await page.getByRole("link", { name: "Bedöm spelare" }).click();

  // Player list with status and search
  await expect(page.getByRole("heading", { name: "Bedöm spelare" })).toBeVisible();
  const before = progressCount(await page.getByText(/spelare bedömda/).first().textContent());
  await page.getByLabel("Sök spelare").fill(playerName.split(" ")[0].toLowerCase());
  const row = page.getByRole("link", { name: new RegExp(playerName) });
  await expect(row).toContainText("Ej påbörjad");
  await expect(page.getByRole("listitem")).toHaveCount(1);
  await expectNoHorizontalScroll(page);
  const playerHref = await row.getAttribute("href");

  // The combined view stays closed until the leader has submitted.
  await page.goto(`${playerHref}/samlad`);
  await expect(page).toHaveURL(new RegExp(`${playerHref}$`));

  // Submitting an empty form points at the first missing item instead.
  await expect(page.getByRole("heading", { name: playerName })).toBeVisible();
  await page.getByRole("button", { name: "Skicka in" }).click();
  await expect(page.getByText("Det här saknas").first()).toBeVisible();
  await expect(page.locator("#item-positions")).toContainText("Det här saknas");
  await expect(page).toHaveURL(new RegExp(`${playerHref}$`));

  // Positions: tap a spot and choose a level
  await page.getByRole("button", { name: "Central mittfältare: inte vald" }).click();
  const popover = page.getByRole("dialog", { name: "Central mittfältare" });
  await popover.getByRole("button", { name: "Naturlig" }).click();
  await expect(page.getByRole("button", { name: "Central mittfältare: Naturlig" })).toBeVisible();
  await page.getByRole("button", { name: "Anfallare: inte vald" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Kan spela" }).click();

  // Ratings: 7 everywhere (two rows of five on mobile)
  const sevens = page.locator("label").filter({ hasText: /^7$/ });
  const count = await sevens.count();
  expect(count).toBeGreaterThanOrEqual(6);
  for (let i = 0; i < count; i++) await sevens.nth(i).click();
  await page.locator("label").filter({ hasText: /^Ofta$/ }).first().click();
  await page.getByLabel("Kommentar").fill("Läser spelet bra.");
  await expect(page.getByRole("status").filter({ hasText: "Sparat" })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: testInfo.outputPath("card.png"), fullPage: true });

  // The draft survives a reload and shows as Utkast in the list.
  await page.reload();
  await expect(page.getByRole("button", { name: "Central mittfältare: Naturlig" })).toBeVisible();
  await expect(page.getByLabel("Kommentar")).toHaveValue("Läser spelet bra.");
  await page.getByRole("link", { name: "← Alla spelare" }).click();
  await page.getByLabel("Sök spelare").fill(playerName);
  await expect(page.getByRole("link", { name: new RegExp(playerName) })).toContainText("Utkast");
  await page.getByRole("link", { name: new RegExp(playerName) }).click();

  // Submit → thank-you
  await page.getByRole("button", { name: "Skicka in" }).click();
  await expect(page.getByRole("heading", { name: "Tack!" })).toBeVisible();
  const after = progressCount(await page.getByText(/spelare bedömda/).first().textContent());
  expect(after).toBe(before + 1);
  await expect(page.getByRole("link", { name: /Nästa spelare →/ })).toBeVisible();
  await expectNoHorizontalScroll(page);

  // Combined view
  await page.getByRole("link", { name: "Se samlad bedömning först" }).click();
  await expect(page.getByRole("heading", { name: playerName })).toBeVisible();
  await expect(page.getByText("Samlad bedömning", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Du: 7").first()).toBeVisible();
  // The card page stays in the DOM (hidden) after navigating, so match the comment paragraph.
  await expect(page.locator("p", { hasText: "Läser spelet bra." })).toBeVisible();
  await expect(page.getByText("Central mittfältare", { exact: true })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: testInfo.outputPath("combined.png"), fullPage: true });

  // Resubmitting changes the answers but not the progress count.
  await page.getByRole("link", { name: "Din bedömning" }).click();
  await expect(page.getByText("Ändringar sparas när du skickar in igen.")).toBeVisible();
  await page.locator("label").filter({ hasText: /^8$/ }).first().click();
  await expect(page.getByText("Ändringar ej inskickade")).toBeVisible();
  await page.getByRole("button", { name: "Skicka in igen" }).click();
  await expect(page.getByRole("heading", { name: "Tack!" })).toBeVisible();
  expect(progressCount(await page.getByText(/spelare bedömda/).first().textContent())).toBe(after);
});

test("a leader skips a player they can't assess, then assesses them anyway", async ({ page }, testInfo) => {
  const { email, player: assessedName } = SETUP_BY_PROJECT[testInfo.project.name];
  // A player this leader has neither submitted nor drafted in the seed.
  const db = new Client({ connectionString: DATABASE_URL });
  await db.connect();
  let playerName: string;
  try {
    await db.query(
      "delete from assessments a using auth.users u where u.id = a.leader_id and u.email = $1 and a.status = 'skipped'",
      [email],
    );
    playerName = (
      await db.query<{ full_name: string }>(
        `select p.full_name from players p
         where p.is_active and p.full_name <> $2
           and not exists (
             select 1 from assessments a join auth.users u on u.id = a.leader_id
             where a.player_id = p.id and u.email = $1
           )
         order by p.full_name limit 1`,
        [email, assessedName],
      )
    ).rows[0].full_name;
  } finally {
    await db.end();
  }

  await signIn(page, email);
  await page.getByRole("link", { name: "Bedöm spelare" }).click();
  await page.getByLabel("Sök spelare").fill(playerName.split(" ")[0].toLowerCase());
  const row = page.getByRole("link", { name: new RegExp(playerName) });
  const playerHref = (await row.getAttribute("href"))!;
  await row.click();
  await expect(page.getByRole("heading", { name: playerName })).toBeVisible();

  // Hoppa över moves on to another player.
  await page.getByRole("button", { name: "Hoppa över" }).click();
  await expect(page).not.toHaveURL(new RegExp(`${playerHref}$`));

  // The list marks the player as skipped and counts them apart.
  await page.goto(playerHref.replace(/\/[^/]+$/, ""));
  await expect(page.getByText(/spelare bedömda \(1 överhoppad\)/).first()).toBeVisible();
  await page.getByLabel("Sök spelare").fill(playerName.split(" ")[0].toLowerCase());
  await expect(page.getByRole("link", { name: new RegExp(playerName) })).toContainText("Överhoppad");
  await expectNoHorizontalScroll(page);

  // Undoing the skip brings the form back.
  await page.goto(playerHref);
  await expect(page.getByRole("heading", { name: "Du har hoppat över spelaren" })).toBeVisible();
  await page.getByRole("button", { name: "Bedöm ändå" }).click();
  await expect(page.getByRole("button", { name: "Skicka in" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Hoppa över" })).toBeVisible();
  await clearAssessment(email, playerName);
});

// Snabbtabell: a leader assesses the squad on one page. Phones go one question
// at a time; wide screens fill in a table. Each project uses its own leader and
// a player that leader has not assessed (the test clears it first). It lives in
// this file so it never signs in as the same leader at the same time as the
// tests above.

const QUICK_SETUP: Record<string, { email: string; player: string }> = {
  mobile: { email: "demo-ledare1@example.com", player: "Isak Lund" },
  desktop: { email: "demo-ledare2@example.com", player: "Adam Sjöberg" },
};
const RATINGS = [
  "Teknik – Passningar",
  "Teknik – Första touch",
  "Teknik – Avslut",
  "Spelförståelse",
  "Fysik",
  "Inställning",
  "Lagspel",
  "Utveckling",
];

async function withDb<T>(run: (db: Client) => Promise<T>): Promise<T> {
  const db = new Client({ connectionString: DATABASE_URL });
  await db.connect();
  try {
    return await run(db);
  } finally {
    await db.end();
  }
}

/** Clears the test player's assessment and returns the leader's seeded drafts. */
async function prepare(email: string, playerName: string): Promise<string[]> {
  return withDb(async (db) => {
    await db.query(
      `delete from assessments a using players p, auth.users u
       where p.id = a.player_id and u.id = a.leader_id and p.full_name = $1 and u.email = $2`,
      [playerName, email],
    );
    const { rows } = await db.query<{ id: string }>(
      `select a.id from assessments a join auth.users u on u.id = a.leader_id
       where u.email = $1 and a.status = 'draft'`,
      [email],
    );
    return rows.map((r) => r.id);
  });
}

/** "Skicka in" also submits the leader's complete seeded drafts; put them back. */
async function restoreDrafts(ids: string[]) {
  if (ids.length === 0) return;
  await withDb((db) =>
    db.query(`update assessments set status = 'draft', submitted_at = null where id = any($1)`, [ids]),
  );
}

async function savedStatus(email: string, playerName: string) {
  return withDb(async (db) => {
    const { rows } = await db.query<{ status: string; scores: number; positions: number; comment: string | null }>(
      `select a.status, a.comment,
         (select count(*)::int from assessment_scores s where s.assessment_id = a.id) as scores,
         (select count(*)::int from assessment_positions ap where ap.assessment_id = a.id) as positions
       from assessments a join players p on p.id = a.player_id join auth.users u on u.id = a.leader_id
       where p.full_name = $1 and u.email = $2`,
      [playerName, email],
    );
    return rows[0] ?? null;
  });
}

async function openQuickTable(page: Page, email: string) {
  await signIn(page, email);
  await page.getByRole("link", { name: "Bedöm spelare" }).click();
  await page.getByRole("link", { name: /Snabbtabell/ }).click();
  await expect(page.getByRole("heading", { name: "Snabbtabell" })).toBeVisible();
}

test("a leader fills in the quick table and submits", async ({ page }, testInfo) => {
  const { email, player } = QUICK_SETUP[testInfo.project.name];
  const drafts = await prepare(email, player);
  try {
    await openQuickTable(page, email);

    if (testInfo.project.name === "mobile") {
      // Phones: one question at a time for every player.
      await expect(page.getByRole("button", { name: "En fråga i taget" })).toHaveAttribute("aria-pressed", "true");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);

      for (const rating of RATINGS) {
        await expect(page.getByRole("heading", { name: rating, exact: true })).toBeVisible();
        await page
          .getByRole("group", { name: `${rating} för ${player}, 1–10` })
          .getByText("7", { exact: true })
          .click();
        await page.getByRole("button", { name: "Nästa →" }).first().click();
      }
      await expect(page.getByRole("heading", { name: "Positioner", exact: true })).toBeVisible();
      await page
        .getByRole("group", { name: `Positioner, ${player}` })
        .getByRole("button", { name: "Defensiv mittfältare: inte vald" })
        .click();
    } else {
      // Wide screens: a row per player, a column per rating.
      await expect(page.getByRole("button", { name: "Tabell" })).toHaveAttribute("aria-pressed", "true");
      const first = page.getByLabel(`${RATINGS[0]} för ${player}, 1–10`);
      await first.click();
      await first.pressSequentially("8");
      // Typing a bad value keeps the old one; Tab moves on.
      for (let i = 1; i < RATINGS.length; i++) {
        await page.keyboard.press("Tab");
        await page.keyboard.type("7");
      }
      await expect(page.getByLabel(`${RATINGS[7]} för ${player}, 1–10`)).toHaveValue("7");
      await page.getByLabel(`${RATINGS[0]} för ${player}, 1–10`).fill("11");
      await expect(page.getByLabel(`${RATINGS[0]} för ${player}, 1–10`)).toHaveValue("8");

      await page.getByRole("button", { name: `Positioner, närvaro och kommentar för ${player}` }).click();
      const dialog = page.getByRole("dialog", { name: player });
      await dialog.getByRole("button", { name: "Vänstermittfältare: inte vald" }).click();
      await expect(dialog.getByRole("button", { name: "Vänstermittfältare: Naturlig" })).toBeVisible();
      await dialog.getByLabel("Kommentar").fill("Snabb och spelvass.");
      await dialog.getByRole("button", { name: "Klar" }).click();
      await expect(dialog).toBeHidden();
    }

    // Autosave keeps a draft until the leader submits.
    await expect(page.getByText("Sparat")).toBeVisible();
    await expect.poll(async () => (await savedStatus(email, player))?.status).toBe("draft");

    await expect(page.getByText(/\d+ klara att skicka in/)).toBeVisible();
    await page.getByRole("button", { name: /^Skicka in \d+$/ }).click();
    await expect(page.getByText(/\d+ skickades in\./)).toBeVisible();

    const saved = await savedStatus(email, player);
    expect(saved).toMatchObject({ status: "submitted", scores: 8, positions: 1 });
    if (testInfo.project.name === "desktop") expect(saved?.comment).toBe("Snabb och spelvass.");

    // The player list shows the player as submitted.
    await page.getByRole("link", { name: "← Alla spelare" }).click();
    await expect(page.getByRole("link", { name: new RegExp(player) }).first()).toContainText("Inskickad");
  } finally {
    await restoreDrafts(drafts);
  }
});
