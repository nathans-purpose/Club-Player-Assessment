"use server";

import { refresh } from "next/cache";
import { isUuid, loadClubContext } from "@/lib/assessment/data";
import { loadBoardAccess } from "@/lib/board/data";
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
  const amount = kronorOf(form.get("amount"));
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
  if (lineId === "new") {
    const name = String(form.get("new_line") ?? "")
      .trim()
      .slice(0, 60);
    if (!name) return { ok: false, message: "Skriv vad den nya raden ska heta." };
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
      .select("id")
      .eq("id", isUuid(lineId) ? lineId : "")
      .eq("club_id", clubId)
      .eq("year", year)
      .eq("kind", kind)
      .maybeSingle();
    if (!data) return { ok: false, message: "Välj vilken rad i budgeten det hör till." };
  }

  const { error } = await supabase.from("board_finance_entries").insert({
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
    return { ok: false, message: FAILED };
  }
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
