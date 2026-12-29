import { Client } from "pg";
import { expect, test } from "./test";
import { openClub, signIn } from "./helpers";

// Meddelanden, round 1 (TJ, 2026-12-29): a message becomes a förfrågan (who,
// what, by when, Klar), a match goes along, and the writer is told before
// sending when a recipient can't open it. The one asked marks it Klar.

const DATABASE_URL = process.env.E2E_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:54322/postgres";
const WRITER: Record<string, string> = { mobile: "demo-ledare2@example.com", desktop: "demo-admin@example.com" };
const CLUB = "00000000-0000-4000-a000-000000000001";

let db: Client;
let matchId: string;
// The one asked is a board member made for this run only. Changing a seeded
// leader's role here changed their menu for the tests running beside this file.
let ASKED: string;
let NAME: string;

test.beforeAll(async ({}, testInfo) => {
  db = new Client({ connectionString: DATABASE_URL });
  await db.connect();
  const project = testInfo.project.name;
  ASKED = `styrelse-meddelande-${project}-${Date.now()}@example.com`;
  NAME = `Styrelse ${project === "mobile" ? "Mobil" : "Dator"}`;
  // Sits on the board: no Match in the menu, so a match can't be opened.
  await db.query(
    `with u as (
       insert into auth.users (
         instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
         raw_app_meta_data, raw_user_meta_data, confirmation_token, recovery_token,
         email_change_token_new, email_change, created_at, updated_at
       ) values (
         '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
         $1, '', now(), '{"provider": "email", "providers": ["email"]}', jsonb_build_object('full_name', $2::text),
         '', '', '', '', now(), now()
       ) returning id
     ), i as (
       insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
       select id::text, id, jsonb_build_object('sub', id::text, 'email', $1::text), 'email', now(), now(), now() from u
     )
     insert into club_members (club_id, user_id, role, staff_role_id)
     select $3, u.id, 'leader', (select r.id from staff_roles r where r.club_id = $3 and r.key = 'board') from u`,
    [ASKED, NAME, CLUB],
  );
  matchId = (
    await db.query<{ id: string }>(
      `insert into season_matches (season_id, round, played_on, opponent, venue)
       select s.id, 30, current_date + 5, 'Testlaget IF', 'home' from seasons s where s.is_active limit 1 returning id`,
    )
  ).rows[0].id;
});

test.afterAll(async () => {
  await db.query("delete from club_members where club_id = $1 and user_id = (select id from auth.users where email = $2)", [CLUB, ASKED]);
  await db.query("delete from season_matches where id = $1", [matchId]);
  await db.end();
});

test("a leader sends a match as a förfrågan, and the one asked marks it Klar", async ({ page, browser }, testInfo) => {
  test.setTimeout(120_000);
  await signIn(page, WRITER[testInfo.project.name]);
  await openClub(page);
  const clubId = page.url().match(/\/klubb\/([0-9a-f-]+)/)![1];
  await page.goto(`/klubb/${clubId}/meddelanden?ny=1`);
  await page.getByRole("button", { name: new RegExp(NAME) }).click();

  // The match, from the paper clip.
  await page.getByTestId("attach-button").click();
  const picker = page.getByTestId("attach-picker");
  await picker.getByRole("button", { name: /Testlaget IF/ }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("attached")).toContainText("Testlaget IF");
  await expect(page.getByTestId("reach-warning")).toContainText(`${NAME} kan inte öppna match`);

  // The förfrågan.
  const task = `Kolla motståndaren ${testInfo.project.name} ${Date.now()}`;
  await page.getByTestId("request-button").click();
  await page.getByTestId("request-task").fill(task);
  const due = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  await page.getByTestId("request-due").fill(due);
  await page.getByTestId("message-start").click();

  await expect(page).toHaveURL(/meddelanden\?t=/);
  const messages = page.getByTestId("thread-messages");
  const card = messages.getByTestId("message-request").last();
  await expect(card).toContainText(task);
  await expect(card).toContainText(`Förfrågan till ${NAME}`);
  await expect(card).toContainText("Senast");
  await expect(messages.getByTestId("message-attachment").last()).toContainText("Testlaget IF");
  await expect(page.getByTestId("open-requests").first()).toContainText(task);

  // The board member sees it to do, can't open the match, and marks it Klar.
  const other = await browser.newContext({ viewport: page.viewportSize() ?? undefined });
  const asked = await other.newPage();
  await signIn(asked, ASKED);
  await asked.goto(`/klubb/${clubId}/meddelanden`);
  const todo = asked.getByTestId("open-requests");
  await expect(todo).toContainText("Att göra");
  await todo.getByRole("link", { name: new RegExp(task) }).click();
  const theirs = asked.getByTestId("thread-messages");
  await expect(theirs.getByTestId("message-attachment")).toHaveCount(0);
  await expect(theirs).toContainText("Din roll kan inte öppna det här");
  const request = theirs.getByTestId("message-request").filter({ hasText: task });
  await request.getByTestId("request-done").click();
  await expect(request).toHaveAttribute("data-done", "true");
  await expect(request).toContainText("Klar · du");
  await other.close();

  await page.reload();
  await expect(page.getByTestId("thread-messages").getByTestId("message-request").filter({ hasText: task })).toContainText(`Klar · ${NAME}`);
});

// TJ, 2026-12-29: "Skicka som bild" lets someone who can't open the match see
// just that match, read-only, and nothing else.
test("a match sent as a picture opens read-only for someone who can't open matches", async ({ page, browser }, testInfo) => {
  test.setTimeout(120_000);
  await signIn(page, WRITER[testInfo.project.name]);
  await openClub(page);
  const clubId = page.url().match(/\/klubb\/([0-9a-f-]+)/)![1];
  await page.goto(`/klubb/${clubId}/meddelanden?ny=1`);
  await page.getByRole("button", { name: new RegExp(NAME) }).click();
  await page.getByTestId("attach-button").click();
  await page.getByTestId("attach-picker").getByRole("button", { name: /Testlaget IF/ }).click();
  await page.keyboard.press("Escape");
  await page.getByTestId("send-as-image").check();
  const note = `Som bild ${testInfo.project.name} ${Date.now()}`;
  await page.getByTestId("message-input").fill(note);
  await page.getByTestId("message-start").click();
  await expect(page).toHaveURL(/meddelanden\?t=/);
  const threadUrl = page.url().replace(/^https?:\/\/[^/]+/, "");

  const other = await browser.newContext({ viewport: page.viewportSize() ?? undefined });
  const asked = await other.newPage();
  await signIn(asked, ASKED);
  await asked.goto(threadUrl);
  const card = asked.getByTestId("thread-messages").getByTestId("message-snapshot").last();
  await expect(card).toContainText("Skickad som bild");
  await card.click();
  const dialog = asked.getByTestId("snapshot-dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Testlaget IF");
  await expect(dialog.getByRole("link")).toHaveCount(0);
  await other.close();
});
