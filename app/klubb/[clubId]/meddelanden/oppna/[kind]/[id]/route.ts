import { NextResponse, type NextRequest } from "next/server";
import { isUuid, loadClubContext, teamCookie } from "@/lib/assessment/data";

const TABLES = { spelare: "players", plan: "training_plans", taktik: "team_tactics" } as const;

/**
 * Opens what a message names or sends along (TJ, 2026-12-28): a player
 * (@Adam), a training plan or a tactic. Each belongs to a team, so the team on
 * screen switches to it first, when the reader may open that team. Anything
 * the reader can't open leads back to Meddelanden.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/klubb/[clubId]/meddelanden/oppna/[kind]/[id]">) {
  const { clubId, kind, id } = await params;
  if (!isUuid(clubId)) return NextResponse.redirect(new URL("/", request.url));
  const back = NextResponse.redirect(new URL(`/klubb/${clubId}/meddelanden`, request.url));
  if (!isUuid(id) || !(kind in TABLES)) return back;
  const context = await loadClubContext(clubId);
  if (!context) return NextResponse.redirect(new URL("/", request.url));
  const { data } = await context.supabase.from(TABLES[kind as keyof typeof TABLES]).select("team_id").eq("id", id).maybeSingle();
  const teamId = data?.team_id as string | undefined;
  if (!teamId || !context.teams.some((tm) => tm.id === teamId)) return back;

  const situation = request.nextUrl.searchParams.get("s");
  const target =
    kind === "spelare"
      ? `/klubb/${clubId}/spelare/${id}`
      : kind === "plan"
        ? `/klubb/${clubId}/fys/plan?pass=${id}`
        : situation && /^[A-Za-z0-9_-]{1,40}$/.test(situation)
          ? `/klubb/${clubId}/taktik?taktik=${id}&flik=tavla&situation=${situation}`
          : `/klubb/${clubId}/taktik?taktik=${id}`;
  const response = NextResponse.redirect(new URL(target, request.url), { headers: { "Cache-Control": "no-store" } });
  if (context.team?.id !== teamId) {
    response.cookies.set(teamCookie(clubId), teamId, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      secure: process.env.NODE_ENV === "production",
    });
  }
  return response;
}
