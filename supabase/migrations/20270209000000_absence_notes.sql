-- A short note on an absence (TJ, 2026-12-27): when a coach changes a
-- player's availability straight from Hem, they may add a few words, e.g.
-- "bröllop i Göteborg". The reason itself (Semester, Plugg …) is read by
-- every member, but the note is read only by those who may record absences
-- (admins, coaching staff, the sporting director), and the app asks people
-- not to write about injuries or illness there: those go to the medical staff.
-- Deleted with the absence.

create table public.player_absence_notes (
  absence_id uuid primary key references public.player_absences (id) on delete cascade,
  note text not null check (length(trim(note)) between 1 and 140),
  updated_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

create trigger player_absence_notes_updated_at before update on public.player_absence_notes
  for each row execute function public.set_updated_at();

create or replace function public.absence_club_id(p_absence_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select public.player_club_id(a.player_id) from public.player_absences a where a.id = p_absence_id;
$$;

-- Read-only team members cannot write here either (like guard_team_write:
-- not for migrations, server jobs or cascades from an allowed delete).
create or replace function public.guard_absence_note_team_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_team uuid;
begin
  if auth.uid() is null or pg_trigger_depth() > 1 then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  select p.team_id into v_team
  from public.player_absences a join public.players p on p.id = a.player_id
  where a.id = case when tg_op = 'DELETE' then old.absence_id else new.absence_id end;
  if public.team_access_level(v_team) = 'viewer' then
    raise exception 'Team is read-only for this member';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create trigger player_absence_notes_team_write before insert or update or delete on public.player_absence_notes
  for each row execute function public.guard_absence_note_team_write();

alter table public.player_absence_notes enable row level security;

create policy player_absence_notes_all on public.player_absence_notes for all to authenticated
  using (coalesce(public.can_write_absence(public.absence_club_id(absence_id)), false))
  with check (coalesce(public.can_write_absence(public.absence_club_id(absence_id)), false));

revoke all on public.player_absence_notes from anon;
grant select, insert, update, delete on public.player_absence_notes to authenticated;

revoke execute on function public.absence_club_id(uuid), public.guard_absence_note_team_write() from public, anon;
grant execute on function public.absence_club_id(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Coaches may mark a player Osäker (TJ, 2026-12-27). Those who record
-- absences (admins, coaching staff, the sporting director) may set a player
-- to Osäker and back to Spelbar, but never Ej spelbar and never an expected
-- return: that stays with the medical staff. What the medical staff (or an
-- admin) set is theirs: a coach cannot change it. set_by_coach tells the two
-- apart and is filled in by the database, never by the caller.
-- ---------------------------------------------------------------------------

alter table public.player_availability
  add column set_by_coach boolean not null default false;

create or replace function public.mark_availability_writer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    new.set_by_coach := coalesce(new.set_by_coach, false);
  else
    new.set_by_coach := not coalesce(public.can_write_availability(public.player_club_id(new.player_id)), false);
  end if;
  return new;
end;
$$;

create trigger player_availability_writer before insert or update on public.player_availability
  for each row execute function public.mark_availability_writer();

create policy player_availability_coach_insert on public.player_availability for insert to authenticated
  with check (
    coalesce(public.can_write_absence(public.player_club_id(player_id)), false)
    and set_by_coach and status in ('available', 'limited') and expected_back is null
  );

create policy player_availability_coach_update on public.player_availability for update to authenticated
  using (coalesce(public.can_write_absence(public.player_club_id(player_id)), false) and set_by_coach)
  with check (
    coalesce(public.can_write_absence(public.player_club_id(player_id)), false)
    and set_by_coach and status in ('available', 'limited') and expected_back is null
  );

create policy player_availability_coach_delete on public.player_availability for delete to authenticated
  using (coalesce(public.can_write_absence(public.player_club_id(player_id)), false) and set_by_coach);

revoke execute on function public.mark_availability_writer() from public, anon, authenticated;
