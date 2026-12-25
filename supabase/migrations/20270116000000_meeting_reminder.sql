-- Påminnelse före mötet (TJ, 2026-12-25): a pop-up on every page a chosen
-- number of minutes before the meeting starts, so the secretary can get ready
-- and start the minutes from there. The board ticks which of the club's roles
-- get it. Null minutes means no reminder. Additive only.

alter table public.board_meetings
  add column remind_minutes smallint default 15 check (remind_minutes between 0 and 1440),
  add column remind_role_ids uuid[] not null default '{}';

-- The caller's reminders for meetings around now. A role ticked for the
-- reminder that may not read Styrelse sees only the meeting's name, time and
-- place, never its points; can_open says whether it may open the meeting.
create or replace function public.my_meeting_reminders(p_club_id uuid)
returns table (id uuid, title text, held_on date, starts_at time, place text, remind_minutes smallint, can_open boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.title, m.held_on, m.starts_at, m.place, m.remind_minutes, public.can_read_board(p_club_id)
  from public.board_meetings m
  join public.my_staff_role(p_club_id) r on r.id = any (m.remind_role_ids)
  where m.club_id = p_club_id
    and not m.minutes_done
    and m.starts_at is not null
    and m.remind_minutes is not null
    and m.held_on between current_date - 1 and current_date + 2;
$$;

revoke all on function public.my_meeting_reminders(uuid) from public, anon;
grant execute on function public.my_meeting_reminders(uuid) to authenticated;
