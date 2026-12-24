// Meeting types and the agenda each one starts with. A small club without
// experience gets a red thread to follow: every point has the sentence the
// minutes usually say, with [brackets] where something is to be filled in,
// and a guide that shows only on screen. Everything can be changed, removed
// or added afterwards.
//
// Styrelsemöte: TJ's template (2026-12-24) for a club at division 4 level.
// Årsmöte and extra årsmöte: the matters in RF's stadgemall for idrotts-
// föreningar, 3 kap. 5 § (fastställd av riksidrottsstyrelsen 2022-01-17).

export type MeetingKind = "board" | "constituent" | "annual" | "extra_annual" | "other";
export const MEETING_KINDS: readonly MeetingKind[] = ["board", "constituent", "annual", "extra_annual", "other"];

export function isMeetingKind(v: unknown): v is MeetingKind {
  return typeof v === "string" && (MEETING_KINDS as readonly string[]).includes(v);
}

export type TemplateItem = {
  title: string;
  notes?: string;
  guide?: string;
  /** Kept at the end, below points added later (Övriga frågor, Nästa möte, avslutande). */
  tail?: boolean;
};

export type MeetingType = {
  kind: MeetingKind;
  label: string;
  /** One line on the choice card. */
  about: string;
  /** What the minutes are called at the top of the PDF. */
  protocolTitle: string;
  /** Who decides, in the minutes: "Styrelsen beslutade …". */
  body: string;
  /** Signature lines' titles for the chair and the one keeping the minutes. */
  chairTitle: string;
  secretaryTitle: string;
  items: readonly TemplateItem[];
};

const OPEN_BOARD: TemplateItem = {
  title: "Mötets öppnande",
  notes: "Ordförande [Ordförande] hälsar alla välkomna och förklarar mötet öppnat.",
};
const CLOSE_BOARD: TemplateItem = {
  title: "Mötets avslutande",
  notes: "Ordföranden tackar för visat intresse och avslutar mötet.",
  tail: true,
};

export const MEETING_TYPES: Record<MeetingKind, MeetingType> = {
  board: {
    kind: "board",
    label: "Styrelsemöte",
    about: "Det vanliga mötet under året: ekonomi, det sportsliga, ungdom, arrangemang och anläggning.",
    protocolTitle: "Styrelseprotokoll",
    body: "Styrelsen",
    chairTitle: "Ordförande",
    secretaryTitle: "Sekreterare",
    items: [
      OPEN_BOARD,
      {
        title: "Val av justerare",
        notes: "Styrelsen beslutar att utse [Justerare] att tillsammans med ordföranden justera dagens protokoll.",
        guide: "Justeraren läser protokollet efteråt och skriver under på att det stämmer med vad som sades.",
      },
      {
        title: "Godkännande av dagordning",
        notes: "Dagordningen godkänns [med tillägg av punkt X under övriga frågor].",
        guide: "Stryk det inom hakparentes om inget lades till.",
      },
      {
        title: "Föregående mötesprotokoll",
        notes: "Föregående protokoll från [Datum] gås igenom och läggs till handlingarna.",
      },
      {
        title: "Ekonomi och budget",
        notes:
          "Kassören redogör för det aktuella ekonomiska läget.\nLikviditet: [Belopp] kr på kontot.\nAktuellt: [T.ex. inkomna medlems- och träningsavgifter, sponsorintäkter, planhyror och domararvoden].",
        guide: "Ekonomiska beslut, t.ex. inköp av matchställ eller material, lägger du till som Beslut på punkten.",
      },
      {
        title: "Sportsligt – [Laget]",
        notes:
          "Sportchef eller ansvarig rapporterar om läget i representationslaget.\nTrupp och ledarstab: [Spelartruppen, nyförvärv, övergångar och vilka som är tillgängliga].\nSeriespel och träning: [Kommande matcher, träningstider och bokning av planer].",
        guide:
          "Skriv bara om en spelare är tillgänglig eller inte, aldrig varför: skador och sjukdom är hälsouppgifter. Beslut, t.ex. övergångsavgifter eller träningsläger, lägger du till som Beslut.",
      },
      {
        title: "Ungdomsverksamhet och övriga lag",
        notes: "[Kort lägesrapport från ungdomssektionen eller reservlaget].",
        guide: "Ta bort punkten om föreningen inte har fler lag.",
      },
      {
        title: "Arrangemang och anläggning",
        notes:
          "Hemmamatcher: [Bemanning av kiosk, entré, matchvärdar och sjukvårdsväska inför kommande hemmamatcher].\nAnläggning: [Skötsel av gräs eller konstgräs, omklädningsrum, förråd].",
      },
      { title: "Övriga frågor", notes: "[Punkter som anmäldes när dagordningen godkändes].", tail: true },
      { title: "Nästa möte", notes: "Nästa styrelsemöte hålls [Datum] kl. [Tid] i [Plats].", tail: true },
      CLOSE_BOARD,
    ],
  },
  constituent: {
    kind: "constituent",
    label: "Konstituerande styrelsemöte",
    about: "Första mötet efter årsmötet: styrelsen fördelar uppdragen och bestämmer vem som tecknar föreningen.",
    protocolTitle: "Protokoll, konstituerande styrelsemöte",
    body: "Styrelsen",
    chairTitle: "Ordförande",
    secretaryTitle: "Sekreterare",
    items: [
      OPEN_BOARD,
      {
        title: "Val av justerare",
        notes: "Styrelsen beslutar att utse [Justerare] att tillsammans med ordföranden justera dagens protokoll.",
      },
      { title: "Godkännande av dagordning", notes: "Dagordningen godkänns." },
      {
        title: "Styrelsens sammansättning",
        notes: "Styrelsen konstituerar sig enligt följande:\nVice ordförande: [Namn]\nKassör: [Namn]\nSekreterare: [Namn]\nÖvriga ledamöter: [Namn]",
        guide: "Ordföranden väljs av årsmötet. Övriga uppdrag fördelar styrelsen själv här.",
      },
      {
        title: "Firmatecknare",
        notes: "Föreningens firma tecknas av [Namn, personnummer] och [Namn, personnummer], [var för sig / två i förening].",
        guide: "Banken och förbundet brukar vilja se den här paragrafen. Personnummer skrivs bara i PDF:en, inte någon annanstans i Regia.",
      },
      {
        title: "Attesträtt",
        notes: "Rätt att attestera fakturor har [Namn] upp till [Belopp] kr och [Namn] för belopp däröver.",
      },
      {
        title: "Mötesplan för året",
        notes: "Styrelsen planerar att träffas [t.ex. första måndagen i varje månad].",
        guide: "Lägg gärna in mötena i Årshjulet också.",
      },
      { title: "Övriga frågor", notes: "[Inga övriga frågor.]", tail: true },
      CLOSE_BOARD,
    ],
  },
  annual: {
    kind: "annual",
    label: "Årsmöte",
    about: "Föreningens högsta beslutande möte, en gång per år. Följer punkterna i RF:s stadgemall.",
    protocolTitle: "Protokoll fört vid årsmöte",
    body: "Årsmötet",
    chairTitle: "Mötesordförande",
    secretaryTitle: "Mötessekreterare",
    items: [
      {
        title: "Mötets öppnande",
        notes: "Föreningens ordförande [Namn] hälsar alla välkomna och förklarar årsmötet öppnat.",
      },
      {
        title: "Fastställande av röstlängd för mötet",
        notes: "Röstlängden fastställs till [antal] röstberättigade medlemmar enligt bifogad närvarolista.",
        guide: "Röstlängden är listan över närvarande medlemmar som får rösta. Spara den som bilaga.",
      },
      {
        title: "Val av ordförande och sekreterare för mötet",
        notes: "Årsmötet väljer [Ordförande] till mötesordförande och [Sekreterare] till mötessekreterare.",
      },
      {
        title: "Val av protokolljusterare och rösträknare",
        notes: "Årsmötet väljer [Justerare] att jämte mötesordföranden justera protokollet och att vara rösträknare.",
        guide: "Två personer brukar väljas. Skriv dem med \"och\" emellan i fältet Justeras av.",
      },
      {
        title: "Fråga om medlemmarna har kallats på rätt sätt och inom rätt tid",
        notes: "Årsmötet finner att medlemmarna har kallats till årsmötet på rätt sätt och inom rätt tid.",
        guide: "Kontrollera i era stadgar hur och när kallelsen ska gå ut.",
      },
      {
        title: "Fastställande av föredragningslista",
        notes: "Föredragningslistan fastställs [med tillägg av …].",
        guide: "Övriga frågor som ska tas upp under sista punkten anmäls här.",
      },
      {
        title: "Styrelsens verksamhetsberättelse med årsredovisning",
        notes: "Styrelsens verksamhetsberättelse med årsredovisning för [Förra året] föredras och läggs till handlingarna.",
      },
      {
        title: "Revisorernas berättelse",
        notes: "Revisor [Namn] läser revisionsberättelsen för [Förra året], som läggs till handlingarna.",
      },
      {
        title: "Fråga om ansvarsfrihet för styrelsen",
        notes: "Årsmötet beviljar styrelsen ansvarsfrihet för verksamhetsåret [Förra året].",
        guide: "Styrelsens ledamöter röstar inte i den här frågan.",
      },
      {
        title: "Fastställande av medlemsavgifter",
        notes: "Medlemsavgiften för [Året] fastställs till [Belopp] kr för seniorer och [Belopp] kr för ungdomar.",
      },
      {
        title: "Verksamhetsplan och ekonomisk plan",
        notes: "Årsmötet fastställer verksamhetsplanen och behandlar den ekonomiska planen för [Året].",
      },
      {
        title: "Styrelsens förslag och inkomna motioner",
        notes: "[Inga förslag eller motioner har kommit in. / Motion från … om … Årsmötet beslutar att …]",
      },
      {
        title: "Val",
        notes:
          "a) Föreningens ordförande för ett år: [Namn]\nb) Halva antalet övriga ledamöter i styrelsen för två år: [Namn]\nc) Revisorer jämte suppleanter för ett år: [Namn]\nd) Valberedning för ett år, varav en ordförande: [Namn]\ne) Ombud till möten där föreningen får vara representerad: [Namn]",
        guide: "Valberedningen föreslår namnen. Skriv \"omval\" eller \"nyval\" efter varje namn.",
      },
      { title: "Övriga frågor", notes: "[Frågor som anmäldes när föredragningslistan fastställdes].", tail: true },
      {
        title: "Mötets avslutande",
        notes: "Mötesordföranden tackar för visat intresse och förklarar årsmötet avslutat.",
        tail: true,
      },
    ],
  },
  extra_annual: {
    kind: "extra_annual",
    label: "Extra årsmöte",
    about: "När styrelsen eller medlemmarna kallar till ett möte i en särskild fråga. Bara den frågan tas upp.",
    protocolTitle: "Protokoll fört vid extra årsmöte",
    body: "Årsmötet",
    chairTitle: "Mötesordförande",
    secretaryTitle: "Mötessekreterare",
    items: [
      { title: "Mötets öppnande", notes: "Föreningens ordförande [Namn] förklarar det extra årsmötet öppnat." },
      {
        title: "Fastställande av röstlängd för mötet",
        notes: "Röstlängden fastställs till [antal] röstberättigade medlemmar enligt bifogad närvarolista.",
      },
      {
        title: "Val av ordförande och sekreterare för mötet",
        notes: "Mötet väljer [Ordförande] till mötesordförande och [Sekreterare] till mötessekreterare.",
      },
      {
        title: "Val av protokolljusterare och rösträknare",
        notes: "Mötet väljer [Justerare] att jämte mötesordföranden justera protokollet och att vara rösträknare.",
      },
      {
        title: "Fråga om medlemmarna har kallats på rätt sätt och inom rätt tid",
        notes: "Mötet finner att medlemmarna har kallats på rätt sätt och inom rätt tid.",
      },
      { title: "Fastställande av föredragningslista", notes: "Föredragningslistan fastställs." },
      {
        title: "[Frågan som mötet kallats för]",
        notes: "[Bakgrund och förslag.]",
        guide: "Ett extra årsmöte får bara behandla den fråga som stod i kallelsen.",
      },
      {
        title: "Mötets avslutande",
        notes: "Mötesordföranden förklarar mötet avslutat.",
        tail: true,
      },
    ],
  },
  other: {
    kind: "other",
    label: "Eget möte",
    about: "Gör er egen dagordning, eller utgå från ett tidigare möte.",
    protocolTitle: "Protokoll",
    body: "Mötet",
    chairTitle: "Ordförande",
    secretaryTitle: "Sekreterare",
    items: [
      { title: "Mötets öppnande" },
      { title: "Övriga frågor", tail: true },
      { title: "Mötets avslutande", tail: true },
    ],
  },
};

export type TemplateFacts = {
  heldOn: string;
  chair: string | null;
  secretary: string | null;
  adjusters: string | null;
  /** The date of the board's last meeting before this one, if any. */
  previousOn: string | null;
  /** The team the sporting point is about, e.g. "Herr". */
  team: string | null;
};

const LONG_MONTHS = ["januari", "februari", "mars", "april", "maj", "juni", "juli", "augusti", "september", "oktober", "november", "december"];
const longDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${LONG_MONTHS[m - 1]} ${y}`;
};

/**
 * Fills the brackets the app already knows; the rest stay to be filled in.
 * Board meetings' "[Ordförande]" is the chair, and so on.
 */
export function fillTemplate(text: string, facts: TemplateFacts): string {
  const year = Number(facts.heldOn.slice(0, 4));
  const known: Record<string, string | null> = {
    Ordförande: facts.chair,
    Sekreterare: facts.secretary,
    Justerare: facts.adjusters,
    Datum: facts.previousOn ? longDate(facts.previousOn) : null,
    Laget: facts.team ?? "representationslaget",
    Året: String(year),
    "Förra året": String(year - 1),
  };
  return text.replace(/\[([^\]]+)\]/g, (whole, key: string) => known[key] ?? whole);
}

/** The agenda a new meeting of this type starts with, with positions: tail points from 90 up. */
export function templateAgenda(kind: MeetingKind, facts: TemplateFacts) {
  const items = MEETING_TYPES[kind].items;
  let head = 0;
  let tail = 89;
  return items.map((item) => ({
    position: item.tail ? ++tail : ++head,
    title: fillTemplate(item.title, facts).slice(0, 120),
    notes: item.notes ? fillTemplate(item.notes, facts) : null,
    guide: item.guide ?? null,
  }));
}

/** The "Nästa möte" point of the previous meeting points at this one: only for that sentence. */
export function nextMeetingSentence(kind: MeetingKind, heldOn: string, startsAt: string | null, place: string | null): string {
  const what = kind === "board" || kind === "constituent" ? "styrelsemöte" : "möte";
  return `Nästa ${what} hålls ${longDate(heldOn)}${startsAt ? ` kl. ${startsAt.replace(":", ".")}` : ""}${place ? ` i ${place}` : ""}.`;
}

/** The [bracketed] places still to fill in. */
export function blanks(text: string | null): string[] {
  return text ? [...text.matchAll(/\[[^\]]+\]/g)].map((m) => m[0]) : [];
}

/** Splits text into plain parts and [blanks], for marking them on screen. */
export function withBlanks(text: string): { text: string; blank: boolean }[] {
  return text
    .split(/(\[[^\]]+\])/)
    .filter(Boolean)
    .map((part) => ({ text: part, blank: /^\[[^\]]+\]$/.test(part) }));
}

export type People = Pick<TemplateFacts, "chair" | "secretary" | "adjusters">;

/**
 * When the chair, secretary or adjusters change after a meeting is created,
 * the template's sentences that name them follow. Only those exact sentences
 * change; anything the board wrote itself stays as it is.
 */
export function refillPeople(text: string, kind: MeetingKind, before: People, after: People): string {
  const base = { heldOn: "2000-01-01", previousOn: null, team: null };
  let out = text;
  for (const item of MEETING_TYPES[kind].items) {
    for (const line of (item.notes ?? "").split("\n")) {
      if (!/\[(Ordförande|Sekreterare|Justerare)\]/.test(line)) continue;
      const was = fillTemplate(line, { ...base, ...before });
      const now = fillTemplate(line, { ...base, ...after });
      if (was !== now) out = out.split(was).join(now);
    }
  }
  return out;
}
