import { NextResponse, type NextRequest } from "next/server";
import { isUuid, loadClubContext, teamCookie } from "@/lib/assessment/data";
import { canOpenAttachment } from "@/lib/messages/access";
import { readerReach } from "@/lib/messages/data";
import type { AttachmentType } from "@/lib/messages/tokens";
import { loadClubNav } from "@/lib/navigation/data";

/** Each kind in the address, the attachment it is (none for a named player) and how to find its team. */
const KINDS = {
  spelare: { type: null, table: "players", team: "team_id" },
  plan: { type: "plan", table: "training_plans", team: "team_id" },
  taktik: { type: "tactic", table: "team_tactics", team: "team_id" },
  match: { type: "match", table: "season_matches", team: "seasons!inner(team_id)" },
  bedomning: { type: "assessment", table: "players", team: "team_id" },
  motstandare: { type: "opponent", table: "opponent_reports", team: "team_id" },
} as const satisfies Record<string, { type: AttachmentType | null; table: string; team: string }>;

/**
 * Opens what a message names or sends along (TJ, 2026-12-28/29): a player
 * (@Adam), a training plan, a tactic, a match, a player's assessment or an
 * opponent report. Each belongs to a team, so the team on screen switches to
 * it first, when the reader may open that team. Anything the reader can't
 * open, by team or by the parts of their menu, leads back to Meddelanden.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/klubb/[clubId]/meddelanden/oppna/[kind]/[id]">) {
  const { clubId, kind, id } = await params;
  if (!isUuid(clubId)) return NextResponse.redirect(new URL("/", request.url));
  const back = NextResponse.redirect(new URL(`/klubb/${clubId}/meddelanden`, request.url));
  if (!isUuid(id) || !(kind in KINDS)) return back;
  const spec = KINDS[kind as keyof typeof KINDS];
  const context = await loadClubContext(clubId);
  if (!context) return NextResponse.redirect(new URL("/", request.url));
  if (spec.type) {
    const nav = await loadClubNav(clubId);
    if (!canOpenAttachment(spec.type, readerReach(nav, true))) return back;
  }
  const { data } = await context.supabase.from(spec.table).select(spec.team).eq("id", id).maybeSingle();
  const row = data as { team_id?: string; seasons?: { team_id: string } | null } | null;
  const teamId = row?.team_id ?? row?.seasons?.team_id;
  if (!teamId || !context.teams.some((tm) => tm.id === teamId)) return back;

  const situation = request.nextUrl.searchParams.get("s");
  const club = `/klubb/${clubId}`;
  const target =
    kind === "spelare"
      ? `${club}/spelare/${id}`
      : kind === "plan"
        ? `${club}/fys/plan?pass=${id}`
        : kind === "match"
          ? `${club}/matcher/${id}`
          : kind === "bedomning"
            ? // The combined view; it sends a leader who hasn't sent in their own to the card first.
              `${club}/spelare/${id}/samlad`
            : kind === "motstandare"
              ? `${club}/matcher/motstandare/${id}`
              : situation && /^[A-Za-z0-9_-]{1,40}$/.test(situation)
                ? `${club}/taktik?taktik=${id}&flik=tavla&situation=${situation}`
                : `${club}/taktik?taktik=${id}`;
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
