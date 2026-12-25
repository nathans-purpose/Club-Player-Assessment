-- Starta mötet (TJ, 2026-12-25): the secretary writes the minutes during the
-- meeting, point by point or as one free text. The free text is kept on the
-- meeting; the points keep using board_agenda_items.notes. Additive only: the
-- existing policies (board writes, readers read) cover the new columns.

alter table public.board_meetings
  add column minutes_mode text not null default 'points' check (minutes_mode in ('points', 'free')),
  add column free_notes text check (length(free_notes) <= 20000);
