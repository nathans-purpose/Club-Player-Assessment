"use server";

import { refresh } from "next/cache";
import { isUuid, loadClubContext } from "@/lib/assessment/data";
import { loadBoardAccess } from "@/lib/board/data";
import { isPlanUnit, type PlanUnit, paymentAmount, paymentDate, planLength } from "@/lib/board/plans";
import { boardYearLabel, boardYearOf } from "@/lib/board/year";
import { isOwnReceiptPath, isReceiptType, RECEIPT_BUCKET } from "@/lib/board/receipts";

// Ekonomi's entries during the year (TJ, 2026-12-24): one payment in or out
// at a time, on a budget row, with a receipt if there is one. The database
// lets only the board and the Ekonom write (20270108000000_finance_entries.sql).

export type EntryResult = { ok: true } | { ok: false; message: string };

async function finance(clubId: string) {
  if (!isUuid(clubId)) return null;
  const [context, access] = await Promise.all([loadClubContext(clubId), loadBoardAccess(clubId)]);
  return context && access.finance ? context : null;
}

/** Whole kronor from "15 000", "15000" or "15 000 kr"; null unless above zero. */
function kronorOf(value: FormDataEntryValue | null): number | null {
  const v = String(value ?? "")
    .replace(/[\s\u00a0\u202f]|kr/gi, "")
    .replace(",", ".");
  const n = Math.round(Number(v));
  return v && Number.isFinite(n) && n >= 1 && n <= 1_000_000_000 ? n : null;
}

const FAILED = "Det gick inte att spara. Försök igen.";

/**
 * Adds one entry. The row is one of the year's rows, or a new one made in the
 * same step (a new sponsor), with no budget of its own. A receipt has already
 * gone from the browser to the club's folder; its path comes along.
 */
export async function addFinanceEntry(clubId: string, year: number, form: FormData): Promise<EntryResult> {
  const context = await finance(clubId);
  if (!context || !Number.isInteger(year)) return { ok: false, message: "Bara styrelsen och ekonom kan lägga till poster." };
  const { supabase } = context;

  const kind = form.get("kind") === "expense" ? "expense" : "income";
  const repeat = readRepeat(form);
  if (repeat && "message" in repeat) return { ok: false, message: repeat.message };
  const amount = repeat ? (repeat.parts?.[0] ?? repeat.amount) : kronorOf(form.get("amount"));
  if (!amount) return { ok: false, message: "Skriv ett belopp i hela kronor." };
  const entryDate = String(form.get("date") ?? "");
  const { data: club } = await supabase.from("clubs").select("board_year_start_month").eq("id", clubId).maybeSingle();
  const startMonth = (club?.board_year_start_month as number | null) ?? 1;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entryDate) || boardYearOf(entryDate, startMonth) !== year)
    return { ok: false, message: `Välj ett datum under ${boardYearLabel(year, startMonth)}.` };
  const description = String(form.get("description") ?? "")
    .trim()
    .slice(0, 120);
  if (!description) return { ok: false, message: "Skriv kort vad det gäller." };

  const receiptPath = form.get("receipt_path");
  const receiptType = form.get("receipt_type");
  const receipt = isOwnReceiptPath(clubId, year, receiptPath) && isReceiptType(receiptType) ? { receiptPath, receiptType } : null;

  let lineId = String(form.get("line_id") ?? "");
  let lineName = "";
  if (lineId === "new") {
    const name = String(form.get("new_line") ?? "")
      .trim()
      .slice(0, 60);
    if (!name) return { ok: false, message: "Skriv vad den nya raden ska heta." };
    lineName = name;
    const { data, error } = await supabase
      .from("board_budget_lines")
      .insert({ club_id: clubId, year, kind, name, budget: 0, position: 200 })
      .select("id")
      .single();
    if (error || !data) return { ok: false, message: FAILED };
    lineId = data.id as string;
  } else {
    const { data } = await supabase
      .from("board_budget_lines")
      .select("id, name")
      .eq("id", isUuid(lineId) ? lineId : "")
      .eq("club_id", clubId)
      .eq("year", year)
      .eq("kind", kind)
      .maybeSingle();
    if (!data) return { ok: false, message: "Välj vilken rad i budgeten det hör till." };
    lineName = data.name as string;
  }

  // A payment in may name its sponsor; the database checks it is one of the club's.
  const sponsor = String(form.get("sponsor_id") ?? "");
  const sponsorId = kind === "income" && isUuid(sponsor) ? sponsor : null;

  // A recurring payment: the plan first, then this entry as its first payment.
  let planId: string | null = null;
  if (repeat) {
    const { data, error } = await supabase
      .from("board_finance_plans")
      .insert({
        club_id: clubId,
        kind,
        line_name: lineName,
        description,
        sponsor_id: sponsorId,
        every_unit: repeat.unit,
        every_count: repeat.count,
        first_date: entryDate,
        amount: repeat.parts ? null : repeat.amount,
        parts: repeat.parts,
        times: repeat.parts ? repeat.parts.length : repeat.times,
      })
      .select("id")
      .single();
    if (error || !data) {
      if (receipt) await supabase.storage.from(RECEIPT_BUCKET).remove([receipt.receiptPath]);
      return { ok: false, message: FAILED };
    }
    planId = data.id as string;
  }

  const { error } = await supabase.from("board_finance_entries").insert({
    plan_id: planId,
    plan_index: planId ? 0 : null,
    sponsor_id: sponsorId,
    club_id: clubId,
    line_id: lineId,
    entry_date: entryDate,
    amount,
    description,
    receipt_path: receipt?.receiptPath ?? null,
    receipt_type: receipt?.receiptType ?? null,
  });
  if (error) {
    if (receipt) await supabase.storage.from(RECEIPT_BUCKET).remove([receipt.receiptPath]);
    if (planId) await supabase.from("board_finance_plans").delete().eq("id", planId).eq("club_id", clubId);
    return { ok: false, message: FAILED };
  }
  refresh();
  return { ok: true };
}

type Repeat = { unit: PlanUnit; count: number; amount: number; parts: number[] | null; times: number | null };

/**
 * The "Återkommande" part of Ny post (TJ, 2026-12-25): how often, and either
 * the same amount each time (for a number of times or until further notice)
 * or a total in parts, each part with its own amount.
 */
function readRepeat(form: FormData): Repeat | { message: string } | null {
  if (form.get("repeat") !== "1") return null;
  const unit = form.get("every_unit");
  const count = Number(form.get("every_count") ?? 1);
  if (!isPlanUnit(unit) || !Number.isInteger(count) || count < 1 || count > 60) return { message: "Välj hur ofta det återkommer." };
  if (form.get("repeat_mode") === "split") {
    const parts = form.getAll("part").map(kronorOf);
    if (parts.length < 2 || parts.length > 120 || parts.some((p) => p === null)) return { message: "Skriv ett belopp i hela kronor för varje del." };
    const total = kronorOf(form.get("amount"));
    const sum = (parts as number[]).reduce((s, p) => s + p, 0);
    if (total !== null && total !== sum) return { message: `Delarna blir ${sum.toLocaleString("sv-SE")} kr men totalbeloppet är ${total.toLocaleString("sv-SE")} kr.` };
    return { unit, count, amount: (parts as number[])[0], parts: parts as number[], times: parts.length };
  }
  const amount = kronorOf(form.get("amount"));
  if (!amount) return { message: "Skriv ett belopp i hela kronor." };
  const timesRaw = String(form.get("times") ?? "").trim();
  const times = timesRaw === "" ? null : Number(timesRaw);
  if (times !== null && (!Number.isInteger(times) || times < 2 || times > 1000)) return { message: "Skriv hur många gånger (2 eller fler), eller lämna tomt för tills vidare." };
  return { unit, count, amount, parts: null, times };
}

/**
 * Books one payment of a recurring plan when the money has moved: on its own
 * date and amount, on the row with the plan's name in that board year (made
 * if the year has none). The database refuses the same payment twice.
 */
export async function bookPlanPayment(clubId: string, planId: string, index: number): Promise<EntryResult> {
  const context = await finance(clubId);
  if (!context || !isUuid(planId) || !Number.isInteger(index) || index < 0) return { ok: false, message: "Bara styrelsen och ekonom kan bokföra." };
  const { supabase } = context;
  const { data: plan } = await supabase.from("board_finance_plans").select("*").eq("id", planId).eq("club_id", clubId).maybeSingle();
  if (!plan) return { ok: false, message: FAILED };
  const shape = {
    firstDate: plan.first_date as string,
    everyUnit: plan.every_unit as PlanUnit,
    everyCount: Number(plan.every_count),
    amount: plan.amount === null ? null : Number(plan.amount),
    parts: plan.parts ? (plan.parts as (number | string)[]).map(Number) : null,
    times: plan.times === null ? null : Number(plan.times),
  };
  const length = planLength(shape);
  const date = paymentDate(shape, index);
  if ((length !== null && index >= length) || (plan.ended_on && date > (plan.ended_on as string))) return { ok: false, message: FAILED };

  const { data: club } = await supabase.from("clubs").select("board_year_start_month").eq("id", clubId).maybeSingle();
  const year = boardYearOf(date, (club?.board_year_start_month as number | null) ?? 1);
  const { data: rows } = await supabase.from("board_budget_lines").select("id, name").eq("club_id", clubId).eq("year", year).eq("kind", plan.kind);
  let lineId = (rows ?? []).find((r) => (r.name as string).trim().toLowerCase() === (plan.line_name as string).trim().toLowerCase())?.id as string | undefined;
  if (!lineId) {
    const { data, error } = await supabase
      .from("board_budget_lines")
      .insert({ club_id: clubId, year, kind: plan.kind, name: plan.line_name, budget: 0, position: 200 })
      .select("id")
      .single();
    if (error || !data) return { ok: false, message: FAILED };
    lineId = data.id as string;
  }
  const { error } = await supabase.from("board_finance_entries").insert({
    club_id: clubId,
    line_id: lineId,
    entry_date: date,
    amount: paymentAmount(shape, index),
    description: (plan.description as string).slice(0, 120),
    sponsor_id: plan.sponsor_id,
    plan_id: planId,
    plan_index: index,
  });
  if (error) return { ok: false, message: error.code === "23505" ? "Den betalningen är redan bokförd." : FAILED };
  refresh();
  return { ok: true };
}

/** Ends a recurring plan: nothing comes after today. What is booked stays. */
export async function endPlan(clubId: string, planId: string): Promise<EntryResult> {
  const context = await finance(clubId);
  if (!context || !isUuid(planId)) return { ok: false, message: FAILED };
  const { supabase } = context;
  const { data: plan } = await supabase.from("board_finance_plans").select("first_date").eq("id", planId).eq("club_id", clubId).maybeSingle();
  if (!plan) return { ok: false, message: FAILED };
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const ended = today < (plan.first_date as string) ? (plan.first_date as string) : today;
  const { error } = await supabase.from("board_finance_plans").update({ ended_on: ended }).eq("id", planId).eq("club_id", clubId);
  if (error) return { ok: false, message: FAILED };
  refresh();
  return { ok: true };
}

/** Removes an entry and its receipt. */
export async function deleteFinanceEntry(clubId: string, entryId: string): Promise<EntryResult> {
  const context = await finance(clubId);
  if (!context || !isUuid(entryId)) return { ok: false, message: FAILED };
  const { supabase } = context;
  const { data, error } = await supabase.from("board_finance_entries").delete().eq("id", entryId).eq("club_id", clubId).select("receipt_path");
  if (error || !data?.length) return { ok: false, message: "Posten kunde inte tas bort. Försök igen." };
  const path = data[0].receipt_path as string | null;
  if (path) await supabase.storage.from(RECEIPT_BUCKET).remove([path]);
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Kassan and Sponsorer (TJ, 2026-12-25)
// ---------------------------------------------------------------------------

/** What was in the bank when the year began; empty removes it. Kronor may be negative. */
export async function saveOpeningBalance(clubId: string, year: number, form: FormData): Promise<EntryResult> {
  const context = await finance(clubId);
  if (!context || !Number.isInteger(year)) return { ok: false, message: FAILED };
  const raw = String(form.get("opening") ?? "")
    .replace(/[\s\u00a0\u202f]|kr/gi, "")
    .replace(/^[−–]/, "-")
    .replace(",", ".");
  const value = raw === "" ? null : Math.round(Number(raw));
  if (value !== null && (!Number.isFinite(value) || Math.abs(value) > 1_000_000_000)) return { ok: false, message: "Skriv ett belopp i hela kronor." };
  const { error } = await context.supabase
    .from("board_budget_years")
    .upsert({ club_id: clubId, year, opening_balance: value, updated_by: context.userId }, { onConflict: "club_id,year" });
  if (error) return { ok: false, message: FAILED };
  refresh();
  return { ok: true };
}

const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Adds a sponsor, or changes one when the form carries its id. */
export async function saveSponsor(clubId: string, form: FormData): Promise<EntryResult> {
  const context = await finance(clubId);
  if (!context) return { ok: false, message: "Bara styrelsen och ekonom kan ändra sponsorer." };
  const name = String(form.get("name") ?? "")
    .trim()
    .slice(0, 80);
  if (!name) return { ok: false, message: "Skriv sponsorns namn." };
  const level =
    String(form.get("level") ?? "")
      .trim()
      .slice(0, 40) || null;
  const amountText = String(form.get("yearly_amount") ?? "").trim();
  const yearly = amountText ? kronorOf(amountText) : 0;
  if (yearly === null) return { ok: false, message: "Skriv beloppet per år i hela kronor." };
  const startsOn = String(form.get("starts_on") ?? "");
  const endsOn = String(form.get("ends_on") ?? "");
  const starts = isDate(startsOn) ? startsOn : null;
  const ends = isDate(endsOn) ? endsOn : null;
  if (starts && ends && ends < starts) return { ok: false, message: "Avtalet kan inte sluta innan det börjar." };
  const note =
    String(form.get("note") ?? "")
      .trim()
      .slice(0, 300) || null;
  const row = { name, level, yearly_amount: yearly, starts_on: starts, ends_on: ends, note };
  const id = String(form.get("id") ?? "");
  const { error } = isUuid(id)
    ? await context.supabase.from("board_sponsors").update(row).eq("id", id).eq("club_id", clubId)
    : await context.supabase.from("board_sponsors").insert({ ...row, club_id: clubId });
  if (error) return { ok: false, message: FAILED };
  refresh();
  return { ok: true };
}

/** Removes a sponsor. Its payments stay as entries, without the link. */
export async function deleteSponsor(clubId: string, sponsorId: string): Promise<EntryResult> {
  const context = await finance(clubId);
  if (!context || !isUuid(sponsorId)) return { ok: false, message: FAILED };
  const { error } = await context.supabase.from("board_sponsors").delete().eq("id", sponsorId).eq("club_id", clubId);
  if (error) return { ok: false, message: FAILED };
  refresh();
  return { ok: true };
}
