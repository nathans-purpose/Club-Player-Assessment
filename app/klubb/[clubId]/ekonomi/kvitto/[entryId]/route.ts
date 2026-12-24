import { NextResponse, type NextRequest } from "next/server";
import { isUuid, loadClubContext } from "@/lib/assessment/data";
import { loadBoardAccess } from "@/lib/board/data";
import { RECEIPT_BUCKET } from "@/lib/board/receipts";

/**
 * Opens an entry's receipt: a link that lives a minute, made for the board or
 * the Ekonom only. Others get a 404, as if there were no receipt.
 */
export async function GET(_request: NextRequest, { params }: RouteContext<"/klubb/[clubId]/ekonomi/kvitto/[entryId]">) {
  const { clubId, entryId } = await params;
  const notFound = new NextResponse("Not found", { status: 404 });
  if (!isUuid(clubId) || !isUuid(entryId)) return notFound;
  const [context, access] = await Promise.all([loadClubContext(clubId), loadBoardAccess(clubId)]);
  if (!context || !access.finance) return notFound;

  const { data } = await context.supabase.from("board_finance_entries").select("receipt_path").eq("id", entryId).eq("club_id", clubId).maybeSingle();
  const path = data?.receipt_path as string | null | undefined;
  if (!path) return notFound;
  const { data: signed } = await context.supabase.storage.from(RECEIPT_BUCKET).createSignedUrl(path, 60);
  if (!signed?.signedUrl) return notFound;
  return NextResponse.redirect(signed.signedUrl, { headers: { "Cache-Control": "no-store" } });
}
