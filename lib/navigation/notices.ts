// Notiser: what needs doing or is worth knowing right now, for the signed-in
// member's role. Built from what the app already stores; nothing is saved,
// so a notice goes away by itself once the thing is done.

import type { StaffArea } from "@/lib/playing-idea/staff";
import type { StaffAccess } from "@/lib/staff-tabs/access";

export type Notice = {
  key: string;
  /** "todo" is something this member can do; "info" is worth knowing. */
  kind: "todo" | "info";
  text: string;
  href: string;
  action: string;
  /**
   * The number the notice is about (players left, new reports, …). A removed
   * notice stays away while this stays the same or goes down, and comes back
   * when it goes up. Without a number the notice comes back when its text changes.
   */
  count?: number;
};

/** A notice the person removed (Rensa, TJ 2026-12-29), as stored in notice_dismissals. */
export type NoticeDismissal = { key: string; count: number | null; text: string };

export type NoticeFacts = {
  clubId: string;
  area: StaffArea | null;
  /** Every area of every role the member holds; a notice for any of them shows. Defaults to the main area. */
  areas?: readonly StaffArea[];
  isAdmin: boolean;
  access: StaffAccess;
  /** Players this member has neither sent in nor skipped this season; null without a season. */
  playersLeft: number | null;
  /** Last season's label when there is one: the leader sees those ratings when rating again. */
  previousSeason?: string | null;
  unavailable: number;
  limited: number;
  /** Played matches without a match evaluation. */
  matchesWithoutReport: number;
  /** Scouted players marked "Aktuell för värvning". */
  signingTargets: number;
  hasProfile: boolean;
  guardianInfoPending: boolean;
  openInvites: number;
  /** In the weeks before the league starts, for those who confirm the squad: players not yet marked. */
  squadToConfirm: { left: number; total: number; leagueStart: string } | null;
  /** The season has no dates yet (admins fill them in). */
  seasonDatesMissing: boolean;
  /** In the season's last month, for those who may start the next one. */
  seasonToStart?: { current: string; next: string } | null;
  /** For the board: a board year to go through, from a month before it begins (lib/board/year.ts). */
  boardYearToReview?: { label: string; started: boolean } | null;
  /** Scouting assignments (Scouting › Uppdrag) for this member: to pass on as head scout, own open parts, free ones for the team, and ones this member sent that came back done in the last week. */
  scoutAssignments?: { toDistribute: number; mine: number; free: number; doneForMe: number; unreadReports?: number; unreadReplies?: number } | null;
  /** Board decisions this member is responsible for and that are not done. */
  boardDecisions?: { open: number; late: number } | null;
  /** Förfrågningar in Meddelanden this member is asked to do and has not marked Klar (TJ, 2026-12-29). */
  messageRequests?: { open: number; late: number } | null;
};

// The board, medical staff, the Ekonom and marketing don't rate players (lib/playing-idea).
const ASSESSES = (area: StaffArea | null) => area !== "board" && area !== "medical" && area !== "finance" && area !== "marketing";
// Those who plan the squad or the matches care who can play.
const CARES_ABOUT_AVAILABILITY = (area: StaffArea | null) =>
  area !== "board" && area !== "scouting" && area !== "finance" && area !== "marketing";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function buildNotices(f: NoticeFacts): Notice[] {
  const club = `/klubb/${f.clubId}`;
  // Someone with several roles gets the notices of each of them.
  const areas: (StaffArea | null)[] = f.areas?.length ? [...f.areas] : [f.area];
  const notices: Notice[] = [];
  if (f.seasonToStart) {
    const { current, next } = f.seasonToStart;
    notices.push({
      key: "new-season",
      kind: "todo",
      text: `Säsong ${current} går mot sitt slut. Starta ${next} som ett nytt kapitel. Inget raderas.`,
      href: `${club}/ny-sasong`,
      action: `Starta säsong ${next}`,
    });
  }
  if (f.boardYearToReview) {
    const { label, started } = f.boardYearToReview;
    notices.push({
      key: "board-year",
      kind: "todo",
      text: started
        ? `Styrelseåret ${label} har börjat och allt öppet följde med. Gå igenom vad som ska följa med och vad som är nytt.`
        : `Styrelseåret ${label} börjar snart. Gå igenom vad som följer med från i år och vad som är nytt. Inget raderas.`,
      href: `${club}/styrelse/nytt-ar`,
      action: `Starta styrelseåret ${label}`,
    });
  }
  if (f.boardDecisions && f.boardDecisions.open > 0) {
    const { open, late } = f.boardDecisions;
    notices.push({
      key: "board-decisions",
      count: open,
      kind: "todo",
      text:
        `Du är ansvarig för ${plural(open, "beslut", "beslut")} från styrelsen som inte är klara` +
        (late ? `, varav ${late} har passerat sitt datum.` : "."),
      href: `${club}/styrelse/beslut?visa=mina`,
      action: "Se besluten",
    });
  }
  if (f.messageRequests && f.messageRequests.open > 0) {
    const { open, late } = f.messageRequests;
    notices.push({
      key: "message-requests",
      count: open,
      kind: "todo",
      text:
        `Du har ${plural(open, "förfrågan", "förfrågningar")} i Meddelanden att göra` + (late ? `, varav ${late} har passerat sitt datum.` : "."),
      href: `${club}/meddelanden`,
      action: "Se förfrågningarna",
    });
  }
  if (f.squadToConfirm && f.squadToConfirm.left > 0) {
    const { left, total, leagueStart } = f.squadToConfirm;
    notices.push({
      key: "squad",
      count: left,
      kind: "todo",
      text: `Serien börjar ${leagueStart}. Markera vilka spelare som är kvar i truppen: ${left} av ${total} återstår.`,
      href: `${club}/faststall`,
      action: "Fastställ truppen",
    });
  }
  if (f.isAdmin && f.seasonDatesMissing) {
    notices.push({
      key: "season",
      kind: "todo",
      text: "Fyll i hur säsongen ser ut: när försäsong, cup och serie börjar och vilka dagar ni tränar.",
      href: `${club}/installningar/sasong`,
      action: "Fyll i säsongen",
    });
  }
  if (areas.some(ASSESSES) && f.playersLeft) {
    notices.push({
      key: "assess",
      count: f.playersLeft,
      kind: "todo",
      text: f.previousSeason
        ? `Ny säsong, nya betyg: du har ${plural(f.playersLeft, "spelare", "spelare")} kvar att bedöma. Du ser föregående års betyg (${f.previousSeason}).`
        : `Du har ${plural(f.playersLeft, "spelare", "spelare")} kvar att bedöma den här säsongen.`,
      href: `${club}/spelare`,
      action: "Bedöm spelare",
    });
  }
  if (f.access.writeMatches && f.matchesWithoutReport) {
    notices.push({
      key: "matches",
      count: f.matchesWithoutReport,
      kind: "todo",
      text: `${plural(f.matchesWithoutReport, "spelad match saknar", "spelade matcher saknar")} utvärdering.`,
      href: `${club}/matcher`,
      action: "Utvärdera",
    });
  }
  // The coaches write the kravprofil; an admin in another role is told about it.
  if ((areas.includes("coaching") || (f.isAdmin && f.area === null)) && !f.hasProfile) {
    notices.push({
      key: "profile",
      kind: "todo",
      text: "Laget har ingen kravprofil än. Med en kravprofil frågar spelarkortet varje positions egna egenskaper.",
      href: `${club}/spelide/kravprofil`,
      action: "Gör kravprofilen",
    });
  } else if (f.isAdmin && !f.hasProfile) {
    notices.push({
      key: "profile",
      kind: "info",
      text: "Laget har ingen kravprofil än. Tränarna gör den under Identitet.",
      href: `${club}/spelide/kravprofil`,
      action: "Se kravprofilen",
    });
  }
  if (f.isAdmin && f.guardianInfoPending) {
    notices.push({
      key: "guardian",
      kind: "todo",
      text: "Laget har spelare under 18. Skicka informationen till vårdnadshavarna och bekräfta det.",
      href: `${club}/spelare`,
      action: "Visa texten",
    });
  }
  if (areas.some(CARES_ABOUT_AVAILABILITY) && (f.unavailable || f.limited)) {
    const parts = [
      f.unavailable ? `${plural(f.unavailable, "spelare är", "spelare är")} inte spelbara` : null,
      f.limited ? `${plural(f.limited, "spelare är", "spelare är")} begränsade` : null,
    ].filter(Boolean);
    notices.push({
      key: "availability",
      kind: "info",
      text: `${parts.join(" och ")}.`.replace(/^./, (c) => c.toUpperCase()),
      href: `${club}/fys/tillganglighet`,
      action: "Se tillgänglighet",
    });
  }
  if (f.scoutAssignments) {
    const { toDistribute, mine, free, doneForMe, unreadReports = 0, unreadReplies = 0 } = f.scoutAssignments;
    if (unreadReplies) {
      notices.push({
        key: "scout-replies",
        count: unreadReplies,
        kind: "todo",
        text: `${plural(unreadReplies, "nytt svar", "nya svar")} på era rapporter.`,
        href: `${club}/scouting/rapporter`,
        action: "Läs",
      });
    }
    if (unreadReports) {
      notices.push({
        key: "scout-reports",
        count: unreadReports,
        kind: "todo",
        text: `${plural(unreadReports, "ny rapport", "nya rapporter")} från rekryteringsteamet.`,
        href: `${club}/scouting/rapporter`,
        action: "Läs",
      });
    }
    const href = `${club}/scouting/uppdrag`;
    if (toDistribute) {
      notices.push({
        key: "assign-distribute",
        count: toDistribute,
        kind: "todo",
        text: `${plural(toDistribute, "nytt uppdrag", "nya uppdrag")} från sportchefen väntar på att du fördelar ${toDistribute === 1 ? "det" : "dem"}.`,
        href,
        action: "Fördela",
      });
    }
    if (mine) {
      notices.push({
        key: "assign-mine",
        count: mine,
        kind: "todo",
        text: `Du har ${plural(mine, "scoutinguppdrag", "scoutinguppdrag")} att göra.`,
        href,
        action: "Se uppdragen",
      });
    }
    if (free) {
      notices.push({
        key: "assign-free",
        count: free,
        kind: "info",
        text: `${plural(free, "uppdrag", "uppdrag")} till hela rekryteringsteamet ${free === 1 ? "väntar" : "väntar"} på att någon tar ${free === 1 ? "det" : "dem"}.`,
        href,
        action: "Ta ett uppdrag",
      });
    }
    if (doneForMe) {
      notices.push({
        key: "assign-done",
        count: doneForMe,
        kind: "info",
        text: `${plural(doneForMe, "uppdrag", "uppdrag")} du skickade till scouterna ${doneForMe === 1 ? "är" : "är"} klara.`,
        href,
        action: "Läs rapporterna",
      });
    }
  }
  if (f.access.scouting && f.signingTargets) {
    notices.push({
      key: "targets",
      count: f.signingTargets,
      kind: "info",
      text: `${plural(f.signingTargets, "spelare är", "spelare är")} aktuella för värvning.`,
      href: `${club}/scouting`,
      action: "Öppna Scouting",
    });
  }
  if (f.isAdmin && f.openInvites) {
    notices.push({
      key: "invites",
      count: f.openInvites,
      kind: "info",
      text: `${plural(f.openInvites, "inbjudan", "inbjudningar")} väntar på svar.`,
      href: `/kom-igang/${f.clubId}/ledare`,
      action: "Se inbjudningar",
    });
  }
  return notices;
}

/** The number on Notiser in the menu: only things to do. */
export function todoCount(notices: Notice[]): number {
  return notices.filter((n) => n.kind === "todo").length;
}

/**
 * The notices the person hasn't removed. A removed notice comes back once
 * something new happens: its number goes up, or (without a number) its text changes.
 */
export function withoutDismissed(notices: Notice[], dismissals: readonly NoticeDismissal[]): Notice[] {
  const byKey = new Map(dismissals.map((d) => [d.key, d]));
  return notices.filter((n) => {
    const d = byKey.get(n.key);
    if (!d) return true;
    if (n.count !== undefined && d.count !== null) return n.count > d.count;
    return n.text !== d.text;
  });
}
