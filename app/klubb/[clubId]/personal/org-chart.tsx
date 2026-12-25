import { t } from "@/lib/i18n";
import { type OrgNode, type OrgPerson, responsibleIds } from "@/lib/personnel/org";
import { Initials } from "../styrelse/ui";

// Organisation chart in Personal (TJ, 2026-12-25, after TJ's example picture):
// person cards with their task, groups with the number of people under them,
// and dotted lines between the levels.
//
// No sideways scrolling (TJ's rule): only the level under the top spreads out
// in a row, its columns share the width; everything further down stacks in
// its column. On phones and narrow windows the whole chart stacks.

/** The top in the club colour, the next level lighter, then plain. */
const tone = (depth: number) =>
  depth === 0
    ? "var(--primary)"
    : depth === 1
      ? "color-mix(in srgb, var(--primary) 55%, var(--surface))"
      : "color-mix(in srgb, var(--muted) 45%, var(--surface))";

const dotted = "border-dotted border-[color-mix(in_srgb,var(--muted)_70%,transparent)]";

export function OrgChart({ roots }: { roots: OrgNode[] }) {
  // A tall tree scrolls down inside its own area on the computer, never sideways (TJ, 2026-12-25).
  return (
    <div className="flex flex-col gap-8 lg:max-h-[calc(100dvh-8.5rem)] lg:overflow-x-hidden lg:overflow-y-auto lg:pb-2">
      {roots.map((root) => (
        <div key={root.id}>
          <div className="max-lg:hidden">
            <WideTree node={root} />
          </div>
          <div className="lg:hidden">
            <Stacked node={root} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** How many tiles a group spreads over in the wide chart: one per group two levels down. */
const spread = (node: OrgNode): number =>
  node.depth >= 2 || node.children.length === 0 ? 1 : node.children.reduce((sum, c) => sum + spread(c), 0);

/**
 * The wide chart: the top group in the middle, its groups side by side below
 * it, and their groups side by side again as tiles of the same height. A
 * column gets as much width as it has tiles. Further down, groups stack
 * inside their tile.
 */
function WideTree({ node }: { node: OrgNode }) {
  // A group at the second level, or one with nothing under it, ends in a tile.
  if (node.depth >= 2 || (node.depth > 0 && node.children.length === 0)) return <Tile node={node} />;
  // People responsible for a group below are drawn above that group, not here.
  const away = responsibleIds(node);
  const chips = node.members.filter((m) => !away.has(m.memberId));
  return (
    <section aria-label={node.name} className="flex w-full flex-col items-center">
      <Responsible node={node} />
      <GroupPill node={node} />
      {node.lead && <Stem />}
      {node.lead && <LeadCard person={node.lead} depth={node.depth} />}
      {chips.length > 0 && (
        <>
          <Stem short />
          <ul className="flex max-w-3xl flex-wrap justify-center gap-2">
            {chips.map((m) => (
              <li key={m.memberId}>
                <MemberChip person={m} />
              </li>
            ))}
          </ul>
        </>
      )}
      {node.children.length > 0 && (
        <>
          <Stem />
          <ul className="flex w-full flex-1 items-stretch">
            {node.children.map((child, i) => (
              <li key={child.id} className="relative flex min-w-0 flex-col items-center px-1.5 pt-6" style={{ flex: `${spread(child)} 1 0` }}>
                {/* The dotted line across, and the stem down to this column. */}
                <span
                  aria-hidden="true"
                  className={`absolute top-0 border-t-2 ${dotted}`}
                  style={{ left: i === 0 ? "50%" : 0, right: i === node.children.length - 1 ? "50%" : 0 }}
                />
                <span aria-hidden="true" className={`absolute top-0 left-1/2 h-6 border-l-2 ${dotted}`} />
                <WideTree node={child} />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** A group at the bottom of the wide chart: its leader, the group, and a tile with its people and any groups under it. */
function Tile({ node }: { node: OrgNode }) {
  const hasBody = node.members.length > 0 || node.children.length > 0;
  return (
    <section aria-label={node.name} className="flex w-full max-w-[20rem] flex-1 flex-col items-center">
      <Responsible node={node} />
      <GroupPill node={node} />
      {node.lead && <Stem />}
      {node.lead && <LeadCard person={node.lead} depth={node.depth} />}
      <Stem short />
      <div className="card flex w-full flex-1 flex-col gap-3 p-3">
        {node.members.length > 0 && <MemberList people={node.members} />}
        {node.children.map((c) => (
          <Branch key={c.id} node={c} />
        ))}
        {!hasBody && <p className="px-1 text-xs text-muted">{t("staff.org.noPeople", "Inga fler personer här ännu.")}</p>}
      </div>
    </section>
  );
}

/** A group further down: a dotted line on the left, its leader and people, its own groups indented. */
function Branch({ node }: { node: OrgNode }) {
  return (
    <section aria-label={node.name} className={`border-l-2 pl-3 ${dotted}`}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <h3 className="min-w-0 truncate text-sm font-semibold">{node.name}</h3>
        <Count n={node.total} depth={node.depth} />
      </div>
      {node.responsible && (
        <p className="-mt-1 mb-1 text-xs text-muted">
          {t("staff.org.under", "Under")} {node.responsible.name}
        </p>
      )}
      {node.lead && <MemberRow person={node.lead} lead />}
      {node.members.length > 0 && <MemberList people={node.members} />}
      {node.children.length > 0 && (
        <div className="mt-2 flex flex-col gap-2">
          {node.children.map((c) => (
            <Branch key={c.id} node={c} />
          ))}
        </div>
      )}
    </section>
  );
}

/** The phone and narrow windows: the same tree, top to bottom. */
function Stacked({ node }: { node: OrgNode }) {
  return (
    <section aria-label={node.name} className="flex flex-col gap-2">
      {node.responsible && (
        <p className="text-xs text-muted">
          {t("staff.org.under", "Under")} <span className="font-semibold text-foreground">{node.responsible.name}</span>
          {node.responsible.title ? ` · ${node.responsible.title}` : ""}
        </p>
      )}
      <div className="flex items-center gap-2">
        <GroupPill node={node} inline />
      </div>
      {node.lead && <LeadCard person={node.lead} depth={node.depth} />}
      {node.members.length > 0 && (
        <div className="card p-3">
          <MemberList people={node.members} />
        </div>
      )}
      {node.children.length > 0 && (
        <div className={`ml-3 flex flex-col gap-4 border-l-2 pt-1 pl-4 ${dotted}`}>
          {node.children.map((c) => (
            <Stacked key={c.id} node={c} />
          ))}
        </div>
      )}
    </section>
  );
}

/** The person in the group above who this group hangs under, e.g. the board's CFO above Ekonomi. */
function Responsible({ node }: { node: OrgNode }) {
  if (!node.responsible) return null;
  return (
    <>
      <LeadCard person={node.responsible} depth={Math.max(node.depth - 1, 0)} />
      <Stem />
    </>
  );
}

function Stem({ short }: { short?: boolean }) {
  return <span aria-hidden="true" className={`${short ? "h-3" : "h-5"} border-l-2 ${dotted}`} />;
}

/** A leader: picture circle on the left edge, the task as a tag in the corner, as in TJ's example. */
function LeadCard({ person, depth }: { person: OrgPerson; depth: number }) {
  const color = tone(depth);
  const tag = person.title ?? person.roleName;
  return (
    <div className="relative w-full max-w-64 pl-6">
      <span
        aria-hidden="true"
        className="absolute top-1/2 left-0 z-10 grid size-12 -translate-y-1/2 place-items-center rounded-full border-[3px] bg-tile text-sm font-semibold text-primary-ink"
        style={{ borderColor: color }}
      >
        {initials(person.name)}
      </span>
      <div className="relative min-h-16 rounded-2xl border-[3px] bg-surface py-3 pr-3 pl-9 shadow-sm" style={{ borderColor: color }}>
        {tag && (
          <span
            className="absolute -top-[3px] right-3 max-w-[70%] truncate rounded-b-md px-2 py-0.5 text-[10px] font-bold tracking-wide text-on-primary uppercase"
            style={{ background: color }}
          >
            {tag}
          </span>
        )}
        <div className="mt-2 truncate text-sm font-semibold">{person.name}</div>
        {person.title && person.roleName && person.title !== person.roleName && (
          <div className="truncate text-xs text-muted">{person.roleName}</div>
        )}
      </div>
    </div>
  );
}

/** A group, with the number of people in it and under it on its lower edge. */
function GroupPill({ node, inline }: { node: OrgNode; inline?: boolean }) {
  return (
    <div className={`relative ${inline ? "" : "pb-2.5"}`}>
      <h2
        className="rounded-xl border-2 bg-surface px-5 py-2 text-center text-sm font-semibold whitespace-nowrap"
        style={{ borderColor: tone(node.depth + (node.depth === 0 ? 0 : 1)) }}
      >
        {node.name}
        {inline && <span className="num ml-2 font-normal text-muted">{node.total}</span>}
      </h2>
      {!inline && (
        <span className="absolute -bottom-0.5 left-1/2 -translate-x-1/2">
          <Count n={node.total} depth={node.depth} />
        </span>
      )}
    </div>
  );
}

function Count({ n, depth }: { n: number; depth: number }) {
  return (
    <span
      title={t("staff.org.count", "{n} personer").replace("{n}", String(n))}
      className="num grid size-6 place-items-center rounded-full text-[11px] font-semibold text-on-primary ring-2 ring-[var(--background)]"
      style={{ background: depth === 0 ? "var(--primary)" : "color-mix(in srgb, var(--foreground) 70%, var(--surface))" }}
    >
      {n}
    </span>
  );
}

function MemberList({ people }: { people: OrgPerson[] }) {
  return (
    <ul className="flex flex-col">
      {people.map((p) => (
        <li key={p.memberId}>
          <MemberRow person={p} />
        </li>
      ))}
    </ul>
  );
}

function MemberRow({ person, lead }: { person: OrgPerson; lead?: boolean }) {
  return (
    <div className="flex min-h-9 min-w-0 items-center py-0.5">
      <Initials name={person.name} />
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">
          {person.name}
          {lead && <span className="ml-1.5 rounded-full bg-tile px-1.5 py-px text-[10px] font-bold text-primary-ink uppercase">{t("staff.org.leads", "Leder")}</span>}
        </span>
        <span className="block truncate text-xs text-muted">{person.title ?? person.roleName ?? t("staff.noRole", "Utan roll")}</span>
      </span>
    </div>
  );
}

function MemberChip({ person }: { person: OrgPerson }) {
  return (
    <div className="flex items-center rounded-full border border-border bg-surface py-1 pr-3 pl-1">
      <Initials name={person.name} />
      <span className="text-sm font-medium">{person.name}</span>
      {(person.title ?? person.roleName) && <span className="ml-1.5 text-xs text-muted">{person.title ?? person.roleName}</span>}
    </div>
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}
