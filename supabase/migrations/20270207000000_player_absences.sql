-- Frånvaro av andra skäl än skada (TJ, 2026-12-26): a player can be away
-- because of a holiday, studies or something else, not only an injury. Hem's
-- Tillgänglighet shows the whole squad in green, yellow and red, and a red
-- player away for such a reason says why and until when.
--
-- These reasons are not health data, so every member of the club reads them,
-- like player_availability. Injuries and illness stay in player_injuries,
-- read only by the medical role. There is no free text here on purpose: a
-- note could end up holding a diagnosis.
--
-- Who writes: admins, coaching staff and the sporting director (TJ, 2026-12-26;
-- not medical staff). An absence is deleted 12 months after it ended
-- (purge_old_absences), and at once with the player.

create or replace function public.can_write_absence(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_club_admin(p_club_id)
    or public.has_staff_area(p_club_id, array['coaching', 'sporting']);
$$;

create table public.player_absences (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players (id) on delete cascade,
  reason text not null check (reason in ('vacation', 'studies', 'work', 'busy')),
  from_on date not null default current_date,
  -- The last day away. Null: until further notice.
  until_on date,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (until_on is null or until_on >= from_on)
);
create index player_absences_player_id_idx on public.player_absences (player_id, from_on desc);

create trigger player_absences_updated_at before update on public.player_absences
  for each row execute function public.set_updated_at();

-- Read-only team members cannot write here either.
create trigger player_absences_team_write before insert or update or delete on public.player_absences
  for each row execute function public.guard_team_write('player', 'player_id');

alter table public.player_absences enable row level security;

create policy player_absences_select on public.player_absences for select to authenticated
  using (public.is_club_member(public.player_club_id(player_id)));
create policy player_absences_write on public.player_absences for all to authenticated
  using (public.can_write_absence(public.player_club_id(player_id)))
  with check (public.can_write_absence(public.player_club_id(player_id)));

-- Absences that ended more than 12 months ago are deleted. Called when the
-- availability page opens, like purge_old_injuries.
create or replace function public.purge_old_absences(p_team_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if not (public.can_write_absence(public.team_club_id(p_team_id)) and public.can_read_team(p_team_id)) then
    return 0;
  end if;
  delete from public.player_absences a
  using public.players p
  where p.id = a.player_id
    and p.team_id = p_team_id
    and a.until_on is not null
    and a.until_on < current_date - interval '12 months';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on public.player_absences from anon;
grant select, insert, update, delete on public.player_absences to authenticated;

revoke execute on function public.can_write_absence(uuid), public.purge_old_absences(uuid) from public, anon;
grant execute on function public.can_write_absence(uuid), public.purge_old_absences(uuid) to authenticated;
