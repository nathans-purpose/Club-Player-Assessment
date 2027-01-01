// The cards each role's Hem shows in each situation (TJ, 2027-01-01). Every
// layout fills Hem's six places (three by two), so tiles side by side keep the
// same height. A layout that needs a card the member can't see falls back to
// the role's own Hem, so nobody gets a card from a page they don't have.

import type { MenuItem } from "@/lib/navigation/menu";
import type { StaffArea } from "@/lib/playing-idea/staff";
import { catalogFor, fitsGrid } from "./custom";
import type { Situation } from "./situation";
import { homeLayout, type HomeSize, type HomeSlot } from "./summary";

type Card = HomeSlot["card"];
const at = (size: HomeSize) => (card: Card): HomeSlot => ({ card, size });
const s = at("small");
const w = at("wide");
const t = at("tall");

/** Null: the role's own Hem as it is (the situation changes nothing there). */
type Layouts = Partial<Record<Situation, HomeSlot[] | ((standard: HomeSlot[]) => HomeSlot[])>>;

const LAYOUTS: Partial<Record<StaffArea, Layouts>> = {
  // Huvudtränare and hjälptränare: their Hem is built around the next match.
  coaching: {
    preseason: [t("away"), s("trainingPlan"), s("training"), s("squad"), s("match")],
    matchweek: [w("trainingPlan"), t("away"), s("nextOpponent"), s("returning")],
    doubleweek: [w("load"), t("away"), s("nextOpponent"), s("trainingPlan")],
    nomatch: [w("trainingPlan"), t("away"), s("returning"), s("squad")],
    daybefore: [s("away"), t("nextOpponent"), t("tactics"), s("matchday")],
    matchday: [t("nextOpponent"), t("tactics"), s("matchday"), s("away")],
    dayafter: [w("match"), t("table"), s("away"), s("nextOpponent")],
    seasonend: [w("club"), t("pitch"), s("squad"), s("match")],
  },
  // Sportchef: the squad before and after the season; Datahub and scouting in it.
  sporting: {
    preseason: [w("squad"), t("followed"), s("pitch"), s("priorities")],
    doubleweek: (standard) => standard.map((slot) => (slot.card === "squad" ? { ...slot, card: "load" } : slot)),
    seasonend: [w("squad"), t("followed"), s("priorities"), s("reports")],
  },
  // Rekryteringsteamet: the opponent report before a match, assignments between.
  scouting: {
    preseason: [w("priorities"), t("followed"), w("assignments")],
    matchweek: [w("opponent"), t("assignments"), s("followed"), s("priorities")],
    doubleweek: [w("opponent"), t("assignments"), s("followed"), s("priorities")],
    daybefore: [w("opponent"), t("assignments"), s("followed"), s("priorities")],
    matchday: [w("opponent"), t("assignments"), s("followed"), s("priorities")],
    seasonend: [w("priorities"), t("followed"), w("assignments")],
  },
  // Medicinskt ansvarig: the whole squad's availability stays on the left.
  medical: {
    preseason: [t("availability"), w("load"), s("returning"), s("training")],
    matchweek: [t("availability"), w("returning"), s("load"), s("matchday")],
    doubleweek: [t("availability"), w("load"), s("matchday"), s("returning")],
    nomatch: [t("availability"), w("returning"), s("load"), s("matchday")],
    daybefore: [t("availability"), w("matchday"), s("returning"), s("load")],
    matchday: [t("availability"), w("matchday"), s("returning"), s("load")],
    dayafter: [t("availability"), w("returning"), s("load"), s("table")],
  },
  // Marknadsansvarig: sponsors before the season, the match around it.
  marketing: {
    preseason: [w("sponsorNames"), s("comments"), w("posts"), s("stats")],
    daybefore: [w("match"), s("comments"), w("posts"), s("sponsorNames")],
    matchday: [w("match"), s("comments"), w("posts"), s("sponsorNames")],
    doubleweek: [w("posts"), s("match"), s("comments"), s("stats"), s("sponsorNames")],
    dayafter: [w("stats"), s("match"), w("posts"), s("comments")],
  },
  // Styrelsen follows its year: the agenda and open decisions before a meeting.
  board: {
    meeting: [w("meetings"), t("upcoming"), w("decisions")],
    annual: [w("finance"), t("upcoming"), s("wheel"), s("decisions")],
  },
  // Ekonom: how the budget stands before a meeting, the whole year before the annual meeting.
  finance: {
    meeting: [w("deviations"), s("cash"), s("toBook"), s("finance"), s("entries")],
    annual: [w("finance"), s("cash"), s("deviations"), s("toBook"), s("entries")],
  },
};

/**
 * The role's Hem in a situation: the layout made for it when every card is
 * one the member may see, else the role's own Hem.
 */
export function situationLayout(menu: readonly MenuItem[], area: StaffArea | null, situation: Situation | null): HomeSlot[] {
  const standard = homeLayout(menu, area);
  if (!situation || !area) return standard;
  const made = LAYOUTS[area]?.[situation];
  if (!made) return standard;
  const slots = typeof made === "function" ? made(standard) : made;
  const allowed = new Set(catalogFor(menu).map((entry) => entry.card));
  if (!slots.every((slot) => allowed.has(slot.card)) || !fitsGrid(slots)) return standard;
  return slots;
}

/** The areas that have a layout of their own for at least one situation. */
export function hasDynamicHem(area: StaffArea | null | undefined): boolean {
  return Boolean(area && LAYOUTS[area]);
}
