// Where the parts of the playing idea pull in different directions. Works only
// on the answers the reader may see (the database filters the rest), so a
// clash with a hidden answer never shows, not even as a hint.

import { effectiveValue, optionLabel, QUESTIONS, type Answers } from "./questions";
import { PART_LABELS, type Part } from "./staff";

export type Clash = { text: string; parts: [Part, Part] };

type Rule = {
  a: string;
  b: string;
  clash: (a: string, b: string) => boolean;
  text: (a: string, b: string) => string;
};

const SIZE: Record<string, number> = { few: 0, some: 1, many: 2, most: 3 };
const label = (key: string, value: string) => (optionLabel(key, value) ?? value).toLowerCase();

const RULES: Rule[] = [
  {
    a: "club_line.age",
    b: "squad.age_profile",
    clash: (a, b) => (a === "young" && b === "experienced") || (a === "experienced" && b === "young"),
    text: (a, b) => `Klubbens linje vill ha ett ${label("club_line.age", a)} lag, men truppen byggs ${label("squad.age_profile", b)}.`,
  },
  {
    a: "club_line.own_products",
    b: "squad.homegrown",
    clash: (a, b) => SIZE[b] < SIZE[a],
    text: (a, b) =>
      `Klubbens linje vill ha ${label("club_line.own_products", a)} egna produkter, truppen planerar för ${label("squad.homegrown", b)}.`,
  },
  {
    a: "club_line.style",
    b: "game.style",
    clash: (a, b) => a === "entertaining" && b === "long",
    text: () => "Klubben vill att laget ska vara underhållande, men spelet bygger på långa bollar.",
  },
  {
    a: "club_line.development",
    b: "squad.recruitment",
    clash: (a, b) => a === "development" && b === "sign",
    text: () => "Klubben prioriterar utveckling, men truppen fylls mest genom värvningar.",
  },
  {
    a: "physical.intensity",
    b: "game.block",
    clash: (a, b) => a === "low" && b === "high",
    text: () => "Spelet bygger på hög press, men den fysiska profilen säger lugnt tempo.",
  },
];

export function findClashes(answers: Answers): Clash[] {
  const value = (key: string) => {
    const q = QUESTIONS[key];
    return q ? effectiveValue(q, onlyPart(answers, key)) : undefined;
  };
  return RULES.flatMap((rule) => {
    const a = value(rule.a);
    const b = value(rule.b);
    if (a === undefined || b === undefined || !rule.clash(a, b)) return [];
    return [{ text: rule.text(a, b), parts: [rule.a.split(".")[0] as Part, rule.b.split(".")[0] as Part] }];
  });
}

// A detail's implied value may only come from its own part's answers.
function onlyPart(answers: Answers, key: string): Answers {
  const part = key.split(".")[0];
  return Object.fromEntries(Object.entries(answers).filter(([k]) => k.startsWith(`${part}.`)));
}

export function clashPartsLabel(clash: Clash): string {
  return `${PART_LABELS[clash.parts[0]]} och ${PART_LABELS[clash.parts[1]]}`;
}
