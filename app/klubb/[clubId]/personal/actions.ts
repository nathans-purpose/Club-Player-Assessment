"use server";

import { redirect } from "next/navigation";
import { loadClubContext } from "@/lib/assessment/data";
import { loadBoardAccess } from "@/lib/board/data";
import { loadStaff } from "@/lib/personnel/data";
import { hasLeft, isEngagement, isPayPeriod } from "@/lib/personnel/model";
import { STARTER, starterGroupOf } from "@/lib/personnel/org";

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
  if (!savedId) redirect(`${base(clubId)}?vy=lista`);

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
  redirect(`${base(clubId)}?vy=lista`);
}

/** Removes a hand-added person, or what the board wrote about a member (the member stays in the list). */
export async function removeStaffPerson(clubId: string, staffId: string) {
  const context = await board(clubId);
  if (!context || !/^[0-9a-f-]{36}$/i.test(staffId)) return;
  await context.supabase.from("club_staff").delete().eq("id", staffId).eq("club_id", clubId);
  redirect(`${base(clubId)}?vy=lista`);
}

// ---------------------------------------------------------------------------
// Organisation chart (TJ, 2026-12-25). Board only, like the rest of Personal.
// ---------------------------------------------------------------------------

const chart = (clubId: string) => `${base(clubId)}?redigera=1`;

/** "u-<uuid>" or "s-<uuid>" into the column it belongs in. */
function personColumns(key: string): { user_id: string } | { staff_id: string } | null {
  const m = /^([us])-([0-9a-f-]{36})$/i.exec(key);
  if (!m) return null;
  return m[1] === "u" ? { user_id: m[2] } : { staff_id: m[2] };
}

const isId = (v: string | null | undefined): v is string => !!v && /^[0-9a-f-]{36}$/i.test(v);

// Everything is done right in the chart (TJ, 2026-12-25): each button on a
// group or a person calls one of these with where it sits in the tree.

/** A new group under a group, or under one person in that group; null and null for the top. */
export async function addOrgUnit(clubId: string, parentId: string | null, parentMemberId: string | null, form: FormData) {
  const context = await board(clubId);
  const name = text(form, "name", 60);
  if (!context || !name) redirect(chart(clubId));
  const { count } = await context.supabase.from("club_org_units").select("id", { count: "exact", head: true }).eq("club_id", clubId);
  await context.supabase.from("club_org_units").insert({
    club_id: clubId,
    name,
    parent_id: isId(parentId) ? parentId : null,
    parent_member_id: isId(parentId) && isId(parentMemberId) ? parentMemberId : null,
    sort_order: count ?? 0,
  });
  redirect(chart(clubId));
}

export async function renameOrgUnit(clubId: string, unitId: string, form: FormData) {
  const context = await board(clubId);
  const name = text(form, "name", 60);
  if (context && name && isId(unitId)) await context.supabase.from("club_org_units").update({ name }).eq("id", unitId).eq("club_id", clubId);
  redirect(chart(clubId));
}

/** Moves a group, with everything under it, to the place picked in the chart. */
export async function moveOrgUnit(clubId: string, unitId: string, parentId: string | null, parentMemberId: string | null) {
  const context = await board(clubId);
  if (context && isId(unitId)) {
    await context.supabase
      .from("club_org_units")
      .update({ parent_id: isId(parentId) ? parentId : null, parent_member_id: isId(parentId) && isId(parentMemberId) ? parentMemberId : null })
      .eq("id", unitId)
      .eq("club_id", clubId);
  }
  redirect(chart(clubId));
}

export async function removeOrgUnit(clubId: string, unitId: string) {
  const context = await board(clubId);
  if (!context || !isId(unitId)) return;
  await context.supabase.from("club_org_units").delete().eq("id", unitId).eq("club_id", clubId);
  redirect(chart(clubId));
}

/**
 * Puts someone in a group: a person already in Personal ("person"), or a new
 * one typed in right here ("new_name"), who is then also added to Personal's
 * list. A new leader takes over from the old one.
 */
export async function addOrgPerson(clubId: string, unitId: string, form: FormData) {
  const context = await board(clubId);
  if (!context || !isId(unitId)) redirect(chart(clubId));
  const { supabase } = context;
  let who = personColumns(String(form.get("person") ?? ""));
  const newName = text(form, "new_name", 80);
  if (!who && newName) {
    const role = uuid(form, "staff_role_id");
    const { data } = await supabase
      .from("club_staff")
      .insert({ club_id: clubId, name: newName, staff_role_id: role, title: text(form, "title", 60) })
      .select("id")
      .single();
    if (data) who = { staff_id: data.id as string };
  }
  if (!who) redirect(chart(clubId));
  const isLead = form.get("lead") === "1";
  if (isLead) {
    await supabase.from("club_org_members").update({ is_lead: false }).eq("unit_id", unitId).eq("club_id", clubId).eq("is_lead", true);
  }
  const [column, value] = Object.entries(who)[0];
  const row = { is_lead: isLead, title: text(form, "title", 60) };
  // Someone already in the group is updated in place, so groups under them stay under them.
  const { data: existing } = await supabase.from("club_org_members").select("id").eq("unit_id", unitId).eq(column, value).maybeSingle();
  if (existing) await supabase.from("club_org_members").update(row).eq("id", existing.id as string);
  else await supabase.from("club_org_members").insert({ club_id: clubId, unit_id: unitId, ...who, ...row });
  redirect(chart(clubId));
}

/** A person's task in the group, and whether they lead it. */
export async function updateOrgPerson(clubId: string, unitId: string, memberId: string, form: FormData) {
  const context = await board(clubId);
  if (!context || !isId(memberId) || !isId(unitId)) redirect(chart(clubId));
  const { supabase } = context;
  const isLead = form.get("lead") === "1";
  if (isLead) {
    await supabase.from("club_org_members").update({ is_lead: false }).eq("unit_id", unitId).eq("club_id", clubId).eq("is_lead", true).neq("id", memberId);
  }
  await supabase.from("club_org_members").update({ is_lead: isLead, title: text(form, "title", 60) }).eq("id", memberId).eq("club_id", clubId);
  redirect(chart(clubId));
}

/** Moves a person to another group. Groups that hung under them stay, right under their old group. */
export async function moveOrgPerson(clubId: string, memberId: string, unitId: string) {
  const context = await board(clubId);
  if (context && isId(memberId) && isId(unitId)) {
    const { supabase } = context;
    await supabase.from("club_org_units").update({ parent_member_id: null }).eq("parent_member_id", memberId).eq("club_id", clubId);
    const { error } = await supabase.from("club_org_members").update({ unit_id: unitId, is_lead: false }).eq("id", memberId).eq("club_id", clubId);
    // Already in that group: leave the old place.
    if (error) await supabase.from("club_org_members").delete().eq("id", memberId).eq("club_id", clubId);
  }
  redirect(chart(clubId));
}

export async function removeOrgPerson(clubId: string, memberId: string) {
  const context = await board(clubId);
  if (!context || !isId(memberId)) return;
  await context.supabase.from("club_org_members").delete().eq("id", memberId).eq("club_id", clubId);
  redirect(chart(clubId));
}

/** A first structure from the staff list (lib/personnel/org.ts STARTER), only while the chart is empty. */
export async function startOrgChart(clubId: string) {
  const context = await board(clubId);
  if (!context) return;
  const { supabase } = context;
  const { count } = await supabase.from("club_org_units").select("id", { count: "exact", head: true }).eq("club_id", clubId);
  if (count) redirect(chart(clubId));
  const today = new Date().toISOString().slice(0, 10);
  const { people } = await loadStaff(supabase, clubId, { withPay: false });
  const current = people.filter((p) => !hasLeft(p, today));
  const ids = new Map<string, string>();
  for (const [i, draft] of STARTER.entries()) {
    const inGroup = current.filter((p) => starterGroupOf(p) === draft.group && draft.group !== null);
    const lead = draft.leadRole
      ? current.find((p) => p.roleKey === draft.leadRole)
      : draft.group === "board"
        ? inGroup.find((p) => /ordförande/i.test(p.title ?? ""))
        : undefined;
    // Only the top two levels are always made; the rest when someone belongs there.
    if (draft.parent && draft.parent !== "Styrelse" && inGroup.length === 0 && !lead) continue;
    const parent = draft.parent ? ids.get(draft.parent) : null;
    if (draft.parent && !parent) continue;
    const { data } = await supabase
      .from("club_org_units")
      .insert({ club_id: clubId, name: draft.name, parent_id: parent ?? null, sort_order: i })
      .select("id")
      .single();
    if (!data) continue;
    ids.set(draft.name, data.id as string);
    const rows = [
      ...(lead ? [{ person: lead, is_lead: true }] : []),
      ...inGroup.filter((p) => p !== lead).map((p) => ({ person: p, is_lead: false })),
    ];
    for (const r of rows) {
      const who = personColumns(r.person.userId ? `u-${r.person.userId}` : `s-${r.person.id}`);
      if (who) await supabase.from("club_org_members").insert({ club_id: clubId, unit_id: data.id, ...who, is_lead: r.is_lead });
    }
  }
  redirect(chart(clubId));
}
