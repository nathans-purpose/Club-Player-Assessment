-- Opponent scouting: a scout watches a coming opponent and reports live from
-- the stand. A match clock on the phone stamps each tap with the match minute;
-- the buttons are ready-made (plus the club's own), so nothing long has to be
-- typed. Afterwards the report reads as a summary for the coaches.
--
-- Built for poor coverage at a pitch: the phone keeps everything and sends it
-- when it can. Rows therefore carry ids made on the phone, and
-- sync_opponent_report() may be called any number of times with the same data.
--
-- Personal data: opponents are noted by shirt number, never by name, and
-- reports are removed 12 months after the match (purge_old_opponent_reports).
-- At amateur level the opponents are often under 18.

-- Who works with opponent analysis: scouts, analysts, coaches, sporting
-- directors and admins. They both read and write; other members don't see it.
create or replace function public.can_scout_opponents(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_club_admin(p_club_id)
    or public.has_staff_area(p_club_id, array['scouting', 'analysis', 'coaching', 'sporting']);
$$;

create table public.opponent_reports (
  -- Made on the phone, so a report can be started without coverage.
  id uuid primary key,
  team_id uuid not null references public.teams (id) on delete cascade,
  -- The team being scouted.
  opponent text not null check (length(trim(opponent)) between 1 and 80),
  -- Who they played in the match that was watched.
  against text check (length(against) <= 80),
  played_on date not null default current_date,
  -- Our own coming match against them, when there is one.
  match_id uuid references public.season_matches (id) on delete set null,
  half_minutes smallint not null default 45 check (half_minutes between 10 and 60),
  status text not null default 'live' check (status in ('live', 'done')),
  -- Written afterwards, for whoever reads the report.
  formation text check (length(formation) <= 20),
  summary text check (length(summary) <= 1500),
  author_id uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index opponent_reports_team_id_idx on public.opponent_reports (team_id, played_on desc);
create index opponent_reports_match_id_idx on public.opponent_reports (match_id);

create trigger set_updated_at before update on public.opponent_reports
  for each row execute function public.set_updated_at();

-- One tap in the stand.
create table public.opponent_report_events (
  id uuid primary key,
  report_id uuid not null references public.opponent_reports (id) on delete cascade,
  -- 1–2 the halves, 3–4 extra time.
  half smallint not null check (half between 1 and 4),
  -- Seconds since that half started (past the half's length = added time).
  second integer not null check (second between 0 and 7200),
  -- phase = how they play from this minute until the next phase of the same
  -- kind (tempo, build-up, defending, formation).
  kind text not null check (kind in ('team', 'player', 'sub', 'goal_for', 'goal_against', 'note', 'phase')),
  -- The button: a built-in key or one of the club's own (opponent_buttons).
  tag text check (length(tag) <= 60),
  -- The button's text when it was pressed, so the report reads the same if the button changes.
  label text check (length(label) <= 60),
  -- The opponent's shirt number; for a substitution the player going off.
  shirt smallint check (shirt between 0 and 99),
  -- For a substitution: the player coming on.
  shirt_in smallint check (shirt_in between 0 and 99),
  note text check (length(note) <= 200),
  created_at timestamptz not null default now(),
  check (kind <> 'sub' or (shirt is not null or shirt_in is not null)),
  check (kind <> 'player' or shirt is not null),
  check (kind not in ('team', 'player', 'phase') or tag is not null)
);
create index opponent_report_events_report_id_idx on public.opponent_report_events (report_id, half, second);

-- The club's own buttons, next to the built-in ones.
create table public.opponent_buttons (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  -- team = about the whole team, player = about one shirt number.
  kind text not null check (kind in ('team', 'player')),
  label text not null check (length(trim(label)) between 1 and 40),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (team_id, kind, label)
);
create index opponent_buttons_team_id_idx on public.opponent_buttons (team_id);

create or replace function public.opponent_report_club_id(p_report_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select t.club_id from public.opponent_reports r join public.teams t on t.id = r.team_id where r.id = p_report_id;
$$;

-- A report's own match must belong to the same team.
create or replace function public.validate_opponent_report()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.match_id is not null and not exists (
    select 1 from public.season_matches m join public.seasons s on s.id = m.season_id
    where m.id = new.match_id and s.team_id = new.team_id
  ) then
    raise exception 'The match belongs to another team';
  end if;
  if tg_op = 'UPDATE' and new.team_id <> old.team_id then
    raise exception 'A report cannot move to another team';
  end if;
  return new;
end;
$$;

create trigger validate_opponent_report before insert or update on public.opponent_reports
  for each row execute function public.validate_opponent_report();

-- Saves a report and its taps from the phone. Safe to repeat: rows are
-- matched on their ids, and a tap that was removed on the phone is sent in
-- p_deleted.
-- p_report: {"id", "team_id", "opponent", "against", "played_on", "match_id",
--            "half_minutes", "status", "formation", "summary"}
-- p_events: [{"id", "half", "second", "kind", "tag", "label", "shirt", "shirt_in", "note"}, …]
create or replace function public.sync_opponent_report(p_report jsonb, p_events jsonb, p_deleted uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := (p_report ->> 'id')::uuid;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  insert into public.opponent_reports (
    id, team_id, opponent, against, played_on, match_id, half_minutes, status, formation, summary
  )
  values (
    v_id,
    (p_report ->> 'team_id')::uuid,
    trim(p_report ->> 'opponent'),
    nullif(trim(p_report ->> 'against'), ''),
    coalesce((p_report ->> 'played_on')::date, current_date),
    (p_report ->> 'match_id')::uuid,
    coalesce((p_report ->> 'half_minutes')::smallint, 45),
    coalesce(p_report ->> 'status', 'live'),
    nullif(trim(p_report ->> 'formation'), ''),
    nullif(trim(p_report ->> 'summary'), '')
  )
  on conflict (id) do update set
    opponent = excluded.opponent,
    against = excluded.against,
    played_on = excluded.played_on,
    match_id = excluded.match_id,
    half_minutes = excluded.half_minutes,
    status = excluded.status,
    formation = excluded.formation,
    summary = excluded.summary
  where public.opponent_reports.team_id = excluded.team_id;

  -- Not visible to this member, or it belongs to another team.
  if not exists (
    select 1 from public.opponent_reports r where r.id = v_id and r.team_id = (p_report ->> 'team_id')::uuid
  ) then
    raise exception 'Report not found';
  end if;

  delete from public.opponent_report_events e
  where e.report_id = v_id and e.id = any (coalesce(p_deleted, '{}'));

  insert into public.opponent_report_events (id, report_id, half, second, kind, tag, label, shirt, shirt_in, note)
  select
    (r ->> 'id')::uuid,
    v_id,
    (r ->> 'half')::smallint,
    (r ->> 'second')::integer,
    r ->> 'kind',
    nullif(r ->> 'tag', ''),
    nullif(r ->> 'label', ''),
    (r ->> 'shirt')::smallint,
    (r ->> 'shirt_in')::smallint,
    nullif(trim(r ->> 'note'), '')
  from jsonb_array_elements(coalesce(p_events, '[]'::jsonb)) as r
  where not ((r ->> 'id')::uuid = any (coalesce(p_deleted, '{}')))
  on conflict (id) do update set
    half = excluded.half,
    second = excluded.second,
    kind = excluded.kind,
    tag = excluded.tag,
    label = excluded.label,
    shirt = excluded.shirt,
    shirt_in = excluded.shirt_in,
    note = excluded.note
  -- An id from another report is never taken over.
  where public.opponent_report_events.report_id = v_id;
end;
$$;

-- Removes reports on matches played more than 12 months ago.
create or replace function public.purge_old_opponent_reports(p_team_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if not public.can_scout_opponents(public.team_club_id(p_team_id)) then
    return 0;
  end if;
  delete from public.opponent_reports
  where team_id = p_team_id and played_on < current_date - interval '12 months';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security: only the opponent-analysis roles read or write.
-- ---------------------------------------------------------------------------

alter table public.opponent_reports enable row level security;
alter table public.opponent_report_events enable row level security;
alter table public.opponent_buttons enable row level security;

create policy opponent_reports_all on public.opponent_reports for all to authenticated
  using (public.can_scout_opponents(public.team_club_id(team_id)))
  with check (public.can_scout_opponents(public.team_club_id(team_id)));

create policy opponent_report_events_all on public.opponent_report_events for all to authenticated
  using (public.can_scout_opponents(public.opponent_report_club_id(report_id)))
  with check (public.can_scout_opponents(public.opponent_report_club_id(report_id)));

create policy opponent_buttons_all on public.opponent_buttons for all to authenticated
  using (public.can_scout_opponents(public.team_club_id(team_id)))
  with check (public.can_scout_opponents(public.team_club_id(team_id)));

revoke all on public.opponent_reports, public.opponent_report_events, public.opponent_buttons from anon;
grant select, insert, update, delete on
  public.opponent_reports, public.opponent_report_events, public.opponent_buttons
  to authenticated;

revoke execute on function
  public.can_scout_opponents(uuid),
  public.opponent_report_club_id(uuid),
  public.sync_opponent_report(jsonb, jsonb, uuid[]),
  public.purge_old_opponent_reports(uuid)
from public, anon;
grant execute on function
  public.can_scout_opponents(uuid),
  public.opponent_report_club_id(uuid),
  public.sync_opponent_report(jsonb, jsonb, uuid[]),
  public.purge_old_opponent_reports(uuid)
to authenticated;
