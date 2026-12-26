-- Kalender (TJ, 2026-12-26): a month view where each role sees what it
-- already may see, and where a day or an entry can be pressed to add or
-- change something: a match by hand (league, cup or training match), a moved
-- match, a training, a reminder or a note, a board meeting.
--
-- 1. Matches get a kind, a kick-off time, a place and, when a league or cup
--    match is moved, the day it was first set for. Who may write matches is
--    unchanged (the season's members; the app lets coaches, analysts and
--    admins do it).
-- 2. calendar_entries: the calendar's own entries. Each is either the
--    author's own ('me'), the team's leaders' ('team') or the board's
--    ('board'). A training entry can stand in for a planned training day
--    (planned_on), to move it, change its time or place, or cancel it.

alter table public.season_matches
  add column kind text not null default 'league' check (kind in ('league', 'cup', 'friendly')),
  add column starts_at time,
  add column place text check (length(place) <= 80),
  add column moved_from date;

create table public.calendar_entries (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  -- The team the entry belongs to; null for the board's and for own entries outside a team.
  team_id uuid references public.teams (id) on delete cascade,
  kind text not null check (kind in ('training', 'reminder', 'note', 'other')),
  title text not null check (length(trim(title)) between 1 and 80),
  on_date date not null,
  starts_at time,
  ends_at time,
  place text check (length(place) <= 80),
  note text check (length(note) <= 1000),
  audience text not null default 'me' check (audience in ('me', 'team', 'board')),
  -- A training that replaces the planned training of this day (moved, new time or place, or cancelled).
  planned_on date,
  cancelled boolean not null default false,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (audience <> 'team' or team_id is not null),
  check (planned_on is null or (kind = 'training' and audience = 'team')),
  check (not cancelled or planned_on is not null)
);
create index calendar_entries_club_date_idx on public.calendar_entries (club_id, on_date);
create index calendar_entries_team_planned_idx on public.calendar_entries (team_id, planned_on) where planned_on is not null;
-- One change per planned training day.
create unique index calendar_entries_planned_once on public.calendar_entries (team_id, planned_on) where planned_on is not null;

create trigger set_updated_at before update on public.calendar_entries
  for each row execute function public.set_updated_at();

-- Who reads an entry: its author, the team's members (team entries) and those
-- who may read Styrelse (board entries).
create or replace function public.can_read_calendar_entry(p_club_id uuid, p_team_id uuid, p_audience text, p_created_by uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_club_member(p_club_id) and case p_audience
    when 'me' then p_created_by = auth.uid()
    when 'team' then public.can_read_team(p_team_id)
    when 'board' then public.can_read_board(p_club_id)
    else false
  end;
$$;

-- Who writes one: the author alone for own entries; for the team, those who
-- may write the team (training only those who plan training); for the
-- board, its members.
create or replace function public.can_write_calendar_entry(
  p_club_id uuid, p_team_id uuid, p_audience text, p_kind text, p_created_by uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_club_member(p_club_id)
    and (p_team_id is null or public.team_club_id(p_team_id) = p_club_id)
    and case p_audience
      when 'me' then p_created_by = auth.uid() and p_kind <> 'training'
      when 'team' then public.can_write_team(p_team_id)
        and (p_kind <> 'training' or public.can_write_fitness(p_club_id))
      when 'board' then public.is_board(p_club_id) and p_kind <> 'training'
      else false
    end;
$$;

alter table public.calendar_entries enable row level security;
revoke all on public.calendar_entries from anon;
grant select, insert, update, delete on public.calendar_entries to authenticated;

create policy calendar_entries_select on public.calendar_entries for select to authenticated
  using (public.can_read_calendar_entry(club_id, team_id, audience, created_by));
create policy calendar_entries_insert on public.calendar_entries for insert to authenticated
  with check (created_by = auth.uid() and public.can_write_calendar_entry(club_id, team_id, audience, kind, created_by));
create policy calendar_entries_update on public.calendar_entries for update to authenticated
  using (public.can_write_calendar_entry(club_id, team_id, audience, kind, created_by))
  with check (public.can_write_calendar_entry(club_id, team_id, audience, kind, created_by));
create policy calendar_entries_delete on public.calendar_entries for delete to authenticated
  using (public.can_write_calendar_entry(club_id, team_id, audience, kind, created_by));

revoke execute on function public.can_read_calendar_entry(uuid, uuid, text, uuid) from public, anon;
revoke execute on function public.can_write_calendar_entry(uuid, uuid, text, text, uuid) from public, anon;
grant execute on function public.can_read_calendar_entry(uuid, uuid, text, uuid) to authenticated;
grant execute on function public.can_write_calendar_entry(uuid, uuid, text, text, uuid) to authenticated;
