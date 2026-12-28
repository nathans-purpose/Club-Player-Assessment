import { NextResponse, type NextRequest } from "next/server";
import { isUuid, loadClubContext, teamCookie } from "@/lib/assessment/data";

/**
 * Opens a player named in a message (TJ, 2026-12-28: press @Adam, see Adam).
 * A player's page belongs to their team, so the team on screen switches to
 * it first, when the reader may open that team. Otherwise back to Meddelanden.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/klubb/[clubId]/meddelanden/spelare/[playerId]">) {
  const { clubId, playerId } = await params;
  const back = new URL(`/klubb/${isUuid(clubId) ? clubId : ""}`, request.url);
  if (!isUuid(clubId) || !isUuid(playerId)) return NextResponse.redirect(new URL("/", request.url));
  const context = await loadClubContext(clubId);
  if (!context) return NextResponse.redirect(new URL("/", request.url));
  const { data } = await context.supabase.from("players").select("team_id").eq("id", playerId).maybeSingle();
  const teamId = data?.team_id as string | undefined;
  if (!teamId || !context.teams.some((tm) => tm.id === teamId)) {
    return NextResponse.redirect(new URL(`${back.pathname}/meddelanden`, request.url));
  }
  const response = NextResponse.redirect(new URL(`/klubb/${clubId}/spelare/${playerId}`, request.url), {
    headers: { "Cache-Control": "no-store" },
  });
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
