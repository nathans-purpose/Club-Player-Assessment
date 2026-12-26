-- Reports to the sporting director (TJ, 2026-12-25): the other way from
-- Uppdrag. The recruitment team (scouts and analysts) sends a finished scout
-- report on a player, an opponent analysis, or an analysis of their own to
-- the sporting director, who has them in one place under Scouting › Rapporter
-- and on Hem. A submission points at the report it is about; it copies
-- nothing but a title and a short message, so the report itself stays the
-- one source.
--
-- Senders: anyone who works with Scouting or opponent reports. Readers: the
-- sporting director, the board and admins (can_lead_scouting, which also
-- covers the head scout), and the sender, who sees whether it has been read.

create table public.scout_submissions (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  kind text not null check (kind in ('player', 'opponent', 'analysis')),
  title text not null check (length(trim(title)) between 1 and 120),
  message text check (length(message) <= 2000),
  scouted_player_id uuid references public.scouted_players (id) on delete cascade,
  scout_report_id uuid references public.scout_reports (id) on delete set null,
  opponent_report_id uuid references public.opponent_reports (id) on delete set null,
  sent_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  read_by uuid references auth.users (id) on delete set null,
  check (kind <> 'player' or scouted_player_id is not null),
  check (kind <> 'analysis' or length(trim(coalesce(message, ''))) > 0),
  check ((read_at is null) = (read_by is null))
);
create index scout_submissions_team_idx on public.scout_submissions (team_id, created_at desc);

alter table public.scout_submissions enable row level security;

create policy scout_submissions_select on public.scout_submissions for select to authenticated
  using (
    public.can_lead_scouting(public.team_club_id(team_id))
    or (sent_by = auth.uid() and public.can_read_team(team_id))
  );

revoke all on public.scout_submissions from anon;
grant select on public.scout_submissions to authenticated;

-- Send a report to the sporting director. The linked player or report must
-- belong to the same team; for an opponent analysis without a picked report
-- the message carries it.
create or replace function public.send_scout_submission(
  p_team_id uuid,
  p_kind text,
  p_title text,
  p_message text default null,
  p_scouted_player_id uuid default null,
  p_scout_report_id uuid default null,
  p_opponent_report_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_club uuid := public.team_club_id(p_team_id);
  v_id uuid;
begin
  if v_club is null
    or not (public.can_scout(v_club) or public.can_scout_opponents(v_club))
    or not public.can_write_team(p_team_id) then
    raise exception 'Not allowed';
  end if;
  if p_kind not in ('player', 'opponent', 'analysis') then
    raise exception 'Unknown kind';
  end if;
  if p_kind = 'opponent' and p_opponent_report_id is null and length(trim(coalesce(p_message, ''))) = 0 then
    raise exception 'Pick a report or write the analysis';
  end if;
  if p_scouted_player_id is not null
    and not exists (select 1 from public.scouted_players where id = p_scouted_player_id and team_id = p_team_id) then
    raise exception 'The player belongs to another team';
  end if;
  if p_scout_report_id is not null and not exists (
    select 1 from public.scout_reports r
    join public.scouted_players p on p.id = r.scouted_player_id
    where r.id = p_scout_report_id and p.team_id = p_team_id
      and (p_scouted_player_id is null or p.id = p_scouted_player_id)
  ) then
    raise exception 'The report belongs to another player';
  end if;
  if p_opponent_report_id is not null
    and not exists (select 1 from public.opponent_reports where id = p_opponent_report_id and team_id = p_team_id) then
    raise exception 'The report belongs to another team';
  end if;
  insert into public.scout_submissions (team_id, kind, title, message, scouted_player_id, scout_report_id, opponent_report_id, sent_by)
  values (
    p_team_id,
    p_kind,
    trim(p_title),
    nullif(trim(coalesce(p_message, '')), ''),
    case when p_kind = 'player' then p_scouted_player_id end,
    case when p_kind = 'player' then p_scout_report_id end,
    case when p_kind = 'opponent' then p_opponent_report_id end,
    auth.uid()
  )
  returning id into v_id;
  return v_id;
end;
$$;

-- The sporting director marks a report read (or unread again). p_id null
-- marks every unread report of the team read.
create or replace function public.set_scout_submission_read(p_team_id uuid, p_id uuid, p_read boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_club uuid := public.team_club_id(p_team_id);
begin
  if v_club is null or not public.can_direct_scouting(v_club) or not public.can_read_team(p_team_id) then
    raise exception 'Not allowed';
  end if;
  update public.scout_submissions
  set read_at = case when p_read then coalesce(read_at, now()) end,
      read_by = case when p_read then coalesce(read_by, auth.uid()) end
  where team_id = p_team_id
    and (p_id is null or id = p_id)
    and (p_id is not null or read_at is null);
end;
$$;

revoke execute on function
  public.send_scout_submission(uuid, text, text, text, uuid, uuid, uuid),
  public.set_scout_submission_read(uuid, uuid, boolean)
from public, anon;
grant execute on function
  public.send_scout_submission(uuid, text, text, text, uuid, uuid, uuid),
  public.set_scout_submission_read(uuid, uuid, boolean)
to authenticated;
