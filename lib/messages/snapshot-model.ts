// "Skicka som bild" (TJ, 2026-12-29): a read-only copy of one thing sent
// along with a message, as it looked when it was sent. Plain text only: no
// links, no ids, so it opens nothing else in the app.

import type { AttachmentType } from "./tokens";

export type SnapshotSection = { title?: string; rows?: { label: string; value: string }[]; text?: string };
export type Snapshot = {
  type: AttachmentType;
  title: string;
  subtitle?: string;
  sections: SnapshotSection[];
  /** When the copy was made (ISO). */
  takenAt: string;
};

const str = (v: unknown, max = 400) => (typeof v === "string" ? v.slice(0, max) : "");

/** Reads a stored copy defensively; null when it isn't one. */
export function parseSnapshot(data: unknown): Snapshot | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  if (typeof d.title !== "string" || !Array.isArray(d.sections)) return null;
  return {
    type: str(d.type, 20) as AttachmentType,
    title: str(d.title, 120),
    subtitle: str(d.subtitle, 160) || undefined,
    takenAt: str(d.takenAt, 40),
    sections: d.sections.slice(0, 20).flatMap((s) => {
      if (!s || typeof s !== "object") return [];
      const sec = s as Record<string, unknown>;
      return [
        {
          title: str(sec.title, 80) || undefined,
          text: str(sec.text, 2000) || undefined,
          rows: Array.isArray(sec.rows)
            ? sec.rows.slice(0, 40).flatMap((r) => {
                const row = r as Record<string, unknown> | null;
                return row && typeof row.label === "string" ? [{ label: str(row.label, 80), value: str(row.value, 200) }] : [];
              })
            : undefined,
        },
      ];
    }),
  };
}
