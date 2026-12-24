"use server";

import { redirect } from "next/navigation";
import { loadClubContext } from "@/lib/assessment/data";
import { loadBoardAccess } from "@/lib/board/data";
import { isEngagement, isPayPeriod } from "@/lib/personnel/model";

// Personal's saves. Only the board writes (and only the board reads the pay);
// supabase/migrations/20270107000000_club_staff.sql holds the same rule.

async function board(clubId: string) {
  const [context, access] = await Promise.all([loadClubContext(clubId), loadBoardAccess(clubId)]);
  return context && access.board ? context : null;
}

const text = (form: FormData, key: string, max: number) => {
  const v = String(form.get(key) ?? "").trim();
  return v ? v.slice(0, max) : null;
};
const date = (form: FormData, key: string) => {
  const v = String(form.get(key) ?? "");
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
};
const uuid = (form: FormData, key: string) => {
  const v = String(form.get(key) ?? "");
  return /^[0-9a-f-]{36}$/i.test(v) ? v : null;
};
/** Whole kronor from "32 000", "32000" or "32 000 kr"; null when empty or not a number. */
const amount = (form: FormData, key: string) => {
  const v = String(form.get(key) ?? "").replace(/[\s\u00a0\u202fkr]/gi, "").replace(",", ".");
  if (!v) return null;
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 0 && n <= 100_000_000 ? n : null;
};

const base = (clubId: string) => `/klubb/${clubId}/personal`;

/** Saves one person: a member (user_id), a hand-added person (id) or a new one (neither). */
export async function saveStaffPerson(clubId: string, form: FormData) {
  const context = await board(clubId);
  if (!context) return;
  const { supabase } = context;
  const staffId = uuid(form, "id");
  const userId = uuid(form, "user_id");
  const engagement = String(form.get("engagement") ?? "");
  const details = {
    title: text(form, "title", 60),
    started_on: date(form, "started_on"),
    ended_on: date(form, "ended_on"),
    engagement: isEngagement(engagement) ? engagement : null,
    extent: text(form, "extent", 40),
    contract_until: date(form, "contract_until"),
    note: text(form, "note", 300),
  };
  // A member's name and role come from their account; hand-added people have their own.
  const own = userId ? {} : { name: text(form, "name", 80), staff_role_id: uuid(form, "staff_role_id") };
  if (!userId && !own.name) return;

  let savedId = staffId;
  if (staffId) {
    await supabase.from("club_staff").update({ ...details, ...own }).eq("id", staffId).eq("club_id", clubId);
  } else if (userId) {
    const { data } = await supabase
      .from("club_staff")
      .upsert({ club_id: clubId, user_id: userId, ...details }, { onConflict: "club_id,user_id" })
      .select("id")
      .single();
    savedId = (data?.id as string | undefined) ?? null;
  } else {
    const { data } = await supabase.from("club_staff").insert({ club_id: clubId, ...details, ...own }).select("id").single();
    savedId = (data?.id as string | undefined) ?? null;
  }
  if (!savedId) redirect(base(clubId));

  const pay = amount(form, "pay_amount");
  const period = String(form.get("pay_period") ?? "");
  if (pay === null) {
    await supabase.from("club_staff_pay").delete().eq("staff_id", savedId).eq("club_id", clubId);
  } else {
    await supabase.from("club_staff_pay").upsert(
      {
        staff_id: savedId,
        club_id: clubId,
        amount: pay,
        period: isPayPeriod(period) ? period : "month",
        note: text(form, "pay_note", 120),
        updated_by: context.userId,
      },
      { onConflict: "staff_id" },
    );
  }
  redirect(base(clubId));
}

/** Removes a hand-added person, or what the board wrote about a member (the member stays in the list). */
export async function removeStaffPerson(clubId: string, staffId: string) {
  const context = await board(clubId);
  if (!context || !/^[0-9a-f-]{36}$/i.test(staffId)) return;
  await context.supabase.from("club_staff").delete().eq("id", staffId).eq("club_id", clubId);
  redirect(base(clubId));
}
