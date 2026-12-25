-- Påminnelse före mötet (TJ, 2026-12-25): a pop-up on every page a chosen
-- number of minutes before the meeting starts, so the secretary can get ready
-- and start the minutes from there. Null means no reminder. Additive only.

alter table public.board_meetings
  add column remind_minutes smallint default 15 check (remind_minutes between 0 and 1440);
