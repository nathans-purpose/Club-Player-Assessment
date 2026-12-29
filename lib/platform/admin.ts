import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

// Data for the admin page of all of Regia (app/admin). Everything here is
// also guarded by the database: non-administrators get nothing back.

export type PlatformRole = "admin" | "superadmin";

export type AdminSession = {
  supabase: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  role: PlatformRole;
};

/** The signed-in administrator, or the login page / "not found" for anyone else. */
export const requireAdmin = cache(async (next = "/admin"): Promise<AdminSession> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) redirect(`/logga-in?next=${encodeURIComponent(next)}`);
  const { data } = await supabase.from("platform_admins").select("role").eq("user_id", userId).maybeSingle();
  if (!data) notFound();
  return { supabase, userId, role: data.role as PlatformRole };
});

export async function requireSuperadmin(next: string): Promise<AdminSession> {
  const session = await requireAdmin(next);
  if (session.role !== "superadmin") notFound();
  return session;
}

export type AdminPerson = { userId: string; name: string; role: PlatformRole; lastSignIn: string | null };

export const loadAdmins = cache(async (): Promise<AdminPerson[]> => {
  const { supabase } = await requireAdmin();
  const { data } = await supabase.rpc("platform_admin_list");
  return ((data ?? []) as { user_id: string; full_name: string; role: PlatformRole; last_sign_in_at: string | null }[]).map(
    (a) => ({ userId: a.user_id, name: a.full_name, role: a.role, lastSignIn: a.last_sign_in_at }),
  );
});

export type PlatformClub = {
  id: string;
  name: string;
  createdAt: string;
  teams: number;
  members: number;
  lastActive: string | null;
  steps: { teams: boolean; players: boolean; leaders: boolean; identity: boolean; assessment: boolean };
  visitingUntil: string | null;
  teamNames: string[];
};

/** Kom igång's five steps, done or not: lag, spelare, ledare, identitet, en bedömning. */
export const stepsDone = (c: PlatformClub) => Object.values(c.steps).filter(Boolean).length;
export const STEP_COUNT = 5;

/** A club that has not finished starting and has had no one in it for a week. */
export function isStuck(c: PlatformClub, now = Date.now()) {
  const quiet = !c.lastActive || now - new Date(c.lastActive).getTime() > 7 * 86_400_000;
  return stepsDone(c) < STEP_COUNT && quiet;
}

export const loadPlatformClubs = cache(async (): Promise<PlatformClub[]> => {
  const { supabase } = await requireAdmin();
  const { data } = await supabase.rpc("platform_clubs");
  type Row = {
    id: string;
    name: string;
    created_at: string;
    teams: number;
    members: number;
    last_active: string | null;
    has_players: boolean;
    has_leaders: boolean;
    has_identity: boolean;
    has_assessment: boolean;
    visiting_until: string | null;
    team_names: string[] | null;
  };
  return ((data ?? []) as Row[]).map((r) => ({
    id: r.id,
    name: r.name,
    createdAt: r.created_at,
    teams: r.teams,
    members: r.members,
    lastActive: r.last_active,
    steps: {
      teams: r.teams > 0,
      players: r.has_players,
      leaders: r.has_leaders,
      identity: r.has_identity,
      assessment: r.has_assessment,
    },
    visitingUntil: r.visiting_until,
    teamNames: r.team_names ?? [],
  }));
});

export type RequestStatus = "new" | "contacted" | "invited" | "declined";

export type ContactRequest = {
  id: string;
  created_at: string;
  name: string;
  email: string;
  club: string;
  message: string;
  status: RequestStatus;
  assigned_to: string | null;
};

export type ErrorReportRow = {
  id: string;
  created_at: string;
  reporter_id?: string | null;
  reporter_name: string | null;
  club_id: string | null;
  club_name: string | null;
  page: string;
  message: string;
  screenshot_path: string | null;
  client_errors: { message: string; at?: string }[];
  user_agent: string | null;
  viewport: string | null;
  handled_at: string | null;
  assigned_to: string | null;
};

export type ClubInvite = {
  id: string;
  token: string;
  created_at: string;
  club_name: string;
  contact_name: string;
  email: string;
  expires_at: string;
  request_id: string | null;
  accepted_at: string | null;
  club_id: string | null;
  revoked_at: string | null;
};

export type InviteState = "waiting" | "accepted" | "started" | "expired";

export function inviteState(i: ClubInvite, now = Date.now()): InviteState {
  if (i.club_id) return "started";
  if (i.accepted_at) return "accepted";
  if (i.revoked_at || new Date(i.expires_at).getTime() < now) return "expired";
  return "waiting";
}

export type LogEntry = {
  id: string;
  at: string;
  actor_id: string | null;
  actor_name: string | null;
  action: string;
  subject_type: string;
  subject_id: string | null;
  club_id: string | null;
  summary: string;
  detail: { note?: string } | null;
};

/** Case history for the given cases, oldest first. */
export async function loadHistory(subjectIds: string[]): Promise<Map<string, LogEntry[]>> {
  const map = new Map<string, LogEntry[]>();
  if (!subjectIds.length) return map;
  const { supabase } = await requireAdmin();
  const { data } = await supabase
    .from("platform_audit_log")
    .select("id, at, actor_id, actor_name, action, subject_type, subject_id, club_id, summary, detail")
    .in("subject_id", subjectIds)
    .order("at")
    .returns<LogEntry[]>();
  for (const e of data ?? []) {
    if (!e.subject_id) continue;
    map.set(e.subject_id, [...(map.get(e.subject_id) ?? []), e]);
  }
  return map;
}

/** "Hagaby BK" / log lines start with the person: "Maja Holm gav …"; system lines have none. */
export function logLine(e: Pick<LogEntry, "actor_name" | "summary">) {
  return e.actor_name ? `${e.actor_name} ${e.summary}` : e.summary;
}
