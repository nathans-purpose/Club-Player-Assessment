-- ---------------------------------------------------------------------------
-- Meeting types and minutes that hold up (TJ, 2026-12-24).
--
-- A new meeting starts by choosing its type: styrelsemöte (TJ's template),
-- konstituerande styrelsemöte, årsmöte or extra årsmöte (RF's stadgemall,
-- 3 kap. 5 §), or the club's own agenda. The template's points carry a short
-- guide that shows only on screen, and the minutes name who chairs, who keeps
-- them and who adjusts them, for the signature lines.
--
-- Additive only: existing meetings become 'board' meetings, nothing is lost.
-- ---------------------------------------------------------------------------

alter table public.board_meetings
  add column kind text not null default 'board'
    check (kind in ('board', 'constituent', 'annual', 'extra_annual', 'other')),
  -- Plain names, like the attendance: the chair and the secretary need not use the app.
  add column chair text check (length(chair) <= 80),
  add column secretary text check (length(secretary) <= 80);

alter table public.board_agenda_items
  -- Help for whoever writes the minutes. Never printed.
  add column guide text check (length(guide) <= 600);
