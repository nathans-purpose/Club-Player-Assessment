import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { writes } = await import("./visited-pages");
const base = "https://x.supabase.co";

describe("writes", () => {
  it.each([
    ["POST", `${base}/rest/v1/messages`],
    ["PATCH", `${base}/rest/v1/message_thread_members?thread_id=eq.1`],
    ["DELETE", `${base}/rest/v1/calendar_entries?id=eq.1`],
    ["POST", `${base}/rest/v1/rpc/start_message_thread`],
    ["POST", `${base}/rest/v1/rpc/set_assessment_skipped`],
    ["POST", `${base}/storage/v1/object/receipts/a.pdf`],
    ["POST", `${base}/auth/v1/logout`],
  ])("%s %s is a save", (method, url) => {
    expect(writes(method, url)).toBe(true);
  });

  it.each([
    ["GET", `${base}/rest/v1/players?team_id=eq.1`],
    ["HEAD", `${base}/rest/v1/players`],
    ["POST", `${base}/rest/v1/rpc/can_read_board`],
    ["POST", `${base}/rest/v1/rpc/is_platform_admin`],
    ["POST", `${base}/rest/v1/rpc/my_scout_inbox`],
    ["POST", `${base}/rest/v1/rpc/head_scout_id`],
    ["POST", `${base}/rest/v1/rpc/message_people_reach`],
    ["POST", `${base}/rest/v1/rpc/platform_people_by_id`],
    ["POST", `${base}/auth/v1/token?grant_type=refresh_token`],
  ])("%s %s is not", (method, url) => {
    expect(writes(method, url)).toBe(false);
  });
});
