-- Frånvarohistorik över säsongen (TJ, 2027-01-01): how much of the season's
-- matches and trainings each player was available for, when during the
-- season they were away, and why.
--
-- player_availability holds only today's status, so every change was lost.
-- From now on each stretch a player is Osäker (limited) or borta
-- (unavailable) is kept here. The row says only the status and whether a
-- coach set it, never the cause: the cause of an injury or an illness stays
-- in player_injuries, read only by the medical role. Every member reads these
-- rows, as they read player_availability.
--
-- Absences for a holiday, studies and the like already have their dates in
-- player_absences, and injuries theirs in player_injuries, so those need
-- nothing new. Statuses set before this migration cannot be recovered: a
-- player who is not Spelbar today gets a row starting the day the status was
-- last changed.
--
-- Nobody writes here directly: a trigger on player_availability keeps it. A
-- row is deleted 12 months after it ended (purge_old_availability_log), and
-- at once with the player.

create table public.player_availability_log (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players (id) on delete cascade,
  status text not null check (status in ('limited', 'unavailable')),
  set_by_coach boolean not null default false,
  from_on date not null default current_date,
  -- The last day with this status. Null while it still holds.
  until_on date,
  created_at timestamptz not null default now(),
  check (until_on is null or until_on >= from_on)
);
create index player_availability_log_player_idx on public.player_availability_log (player_id, from_on desc);
-- At most one open stretch per player.
create unique index player_availability_log_open_idx on public.player_availability_log (player_id) where until_on is null;

alter table public.player_availability_log enable row level security;

create policy player_availability_log_select on public.player_availability_log for select to authenticated
  using (public.is_club_member(public.player_club_id(player_id)));

revoke all on public.player_availability_log from anon;
grant select on public.player_availability_log to authenticated;

-- Closes the open stretch and opens a new one when the status changes. A
-- stretch that started today and ends today is taken as a correction and
-- removed, so a wrong tap does not count as a day away.
create or replace function public.log_availability_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_player uuid := coalesce(new.player_id, old.player_id);
  v_status text := case when tg_op = 'DELETE' then 'available' else new.status end;
  v_coach boolean := case when tg_op = 'DELETE' then false else coalesce(new.set_by_coach, false) end;
  v_open public.player_availability_log;
begin
  select * into v_open from public.player_availability_log
    where player_id = v_player and until_on is null;
  if found and v_open.status = v_status and v_open.set_by_coach = v_coach then
    return null;
  end if;
  if found then
    if v_open.from_on >= current_date then
      delete from public.player_availability_log where id = v_open.id;
    else
      update public.player_availability_log set until_on = current_date - 1 where id = v_open.id;
    end if;
  end if;
  if v_status in ('limited', 'unavailable') then
    insert into public.player_availability_log (player_id, status, set_by_coach, from_on)
    values (v_player, v_status, v_coach, current_date);
  end if;
  return null;
end;
$$;

create trigger player_availability_log_change
  after insert or update of status, set_by_coach or delete on public.player_availability
  for each row execute function public.log_availability_change();

-- Today's statuses as the first rows.
insert into public.player_availability_log (player_id, status, set_by_coach, from_on)
select player_id, status, set_by_coach, least(updated_at::date, current_date)
from public.player_availability
where status in ('limited', 'unavailable');

-- Stretches that ended more than 12 months ago are deleted, like absences
-- and injuries. Called when the history page opens.
create or replace function public.purge_old_availability_log(p_team_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if not (public.is_club_member(public.team_club_id(p_team_id)) and public.can_read_team(p_team_id)) then
    return 0;
  end if;
  delete from public.player_availability_log l
  using public.players p
  where p.id = l.player_id
    and p.team_id = p_team_id
    and l.until_on is not null
    and l.until_on < current_date - interval '12 months';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.log_availability_change() from public, anon, authenticated;
revoke execute on function public.purge_old_availability_log(uuid) from public, anon;
grant execute on function public.purge_old_availability_log(uuid) to authenticated;
