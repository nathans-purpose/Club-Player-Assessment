-- The staff's own tabs: Matcher (the analyst's match evaluations), Fys
-- (training attendance, fitness ratings and availability) and Scouting
-- (players outside the squad, scout reports and the needs of coming seasons).
--
-- Built for small clubs first: everything works without contracts, tests or a
-- full staff. Contract years are optional and off by default (clubs.track_contracts).
--
-- Who writes what follows the staff role's area (staff_roles.area, see
-- 20261221000000_playing_idea.sql). Admins may always write, so a club with one
-- person doing everything is never stuck.

-- ---------------------------------------------------------------------------
-- The squad: birth year and, for clubs that use them, contract years
-- ---------------------------------------------------------------------------

alter table public.players
  -- Only the year: enough for age, and less personal data than a full date.
  add column birth_year smallint check (birth_year between 1900 and 2100),
  -- Last season the player is under contract. Only used when the club tracks contracts.
  add column contract_until smallint check (contract_until between 2000 and 2100);

alter table public.clubs
  add column track_contracts boolean not null default false;

-- ---------------------------------------------------------------------------
-- Access helpers
-- ---------------------------------------------------------------------------

-- Does the signed-in member's staff role have one of these areas?
create or replace function public.has_staff_area(p_club_id uuid, p_areas text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.my_staff_role(p_club_id) r where r.area = any (p_areas)
  );
$$;

-- Each tab's writers. Admins always may.
create or replace function public.can_write_matches(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_club_admin(p_club_id)
    or public.has_staff_area(p_club_id, array['analysis', 'coaching']);
$$;

create or replace function public.can_write_fitness(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_club_admin(p_club_id)
    or public.has_staff_area(p_club_id, array['fitness', 'coaching']);
$$;

create or replace function public.can_write_availability(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_club_admin(p_club_id)
    or public.has_staff_area(p_club_id, array['medical']);
$$;

-- Scouting holds people from other clubs, so it is read only by the roles
-- that work with recruitment.
create or replace function public.can_scout(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_club_admin(p_club_id)
    or public.has_staff_area(p_club_id, array['scouting', 'sporting', 'board', 'coaching']);
$$;

-- ---------------------------------------------------------------------------
-- Matcher: one evaluation per played match
-- ---------------------------------------------------------------------------

create table public.match_reports (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null unique references public.season_matches (id) on delete cascade,
  -- How the opponent played this match, 1–5 between two poles; null = not set.
  opp_long_short smallint check (opp_long_short between 1 and 5),      -- 1 long balls … 5 short passing
  opp_press_block smallint check (opp_press_block between 1 and 5),    -- 1 high press … 5 low block
  opp_tall_short smallint check (opp_tall_short between 1 and 5),      -- 1 tall, physical … 5 short, quick
  opp_direct_patient smallint check (opp_direct_patient between 1 and 5), -- 1 direct … 5 patient
  opp_formation text check (length(opp_formation) <= 20),
  summary text check (length(summary) <= 1000),
  author_id uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- How the team played compared with its playing idea, per aspect, 1–5.
create table public.match_report_aspects (
  report_id uuid not null references public.match_reports (id) on delete cascade,
  aspect text not null check (
    aspect in ('build_up', 'in_possession', 'out_of_possession', 'transitions', 'set_pieces')
  ),
  score smallint check (score between 1 and 5),
  note text check (length(note) <= 200),
  primary key (report_id, aspect)
);

-- Who played, for how long, and how they did.
create table public.match_report_players (
  report_id uuid not null references public.match_reports (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  started boolean not null default false,
  minutes smallint not null default 0 check (minutes between 0 and 130),
  rating smallint check (rating between 1 and 10),
  note text check (length(note) <= 120),
  primary key (report_id, player_id)
);
create index match_report_players_player_id_idx on public.match_report_players (player_id);

create or replace function public.match_club_id(p_match_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select public.season_club_id(m.season_id) from public.season_matches m where m.id = p_match_id;
$$;

create or replace function public.match_report_club_id(p_report_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select public.season_club_id(m.season_id)
  from public.match_reports r
  join public.season_matches m on m.id = r.match_id
  where r.id = p_report_id;
$$;

-- A player in a report must belong to the match's team.
create or replace function public.validate_match_report_player()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.match_reports r
    join public.season_matches m on m.id = r.match_id
    join public.seasons s on s.id = m.season_id
    join public.players p on p.team_id = s.team_id
    where r.id = new.report_id and p.id = new.player_id
  ) then
    raise exception 'Player is not in this team';
  end if;
  return new;
end;
$$;

create trigger match_report_players_validate
  before insert or update on public.match_report_players
  for each row execute function public.validate_match_report_player();

-- ---------------------------------------------------------------------------
-- Fys: training attendance, fitness ratings, availability
-- ---------------------------------------------------------------------------

create table public.training_sessions (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  held_on date not null,
  kind text not null default 'training' check (kind in ('training', 'gym')),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index training_sessions_team_id_held_on_idx on public.training_sessions (team_id, held_on);

-- Everyone is present unless listed here, so a session is a few taps.
create table public.training_absences (
  session_id uuid not null references public.training_sessions (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  primary key (session_id, player_id)
);
create index training_absences_player_id_idx on public.training_absences (player_id);

create or replace function public.validate_training_absence()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.training_sessions s
    join public.players p on p.team_id = s.team_id
    where s.id = new.session_id and p.id = new.player_id
  ) then
    raise exception 'Player is not in this team';
  end if;
  return new;
end;
$$;

create trigger training_absences_validate
  before insert or update on public.training_absences
  for each row execute function public.validate_training_absence();

-- The latest rating per physical quality, 1–10. A test result can be kept
-- beside it as plain text (e.g. "30 m: 4,12 s").
create table public.fitness_ratings (
  player_id uuid not null references public.players (id) on delete cascade,
  quality text not null check (quality in ('speed', 'endurance', 'strength', 'condition')),
  rating smallint not null check (rating between 1 and 10),
  test_result text check (length(test_result) <= 60),
  rated_on date not null default current_date,
  rated_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (player_id, quality)
);

-- Only whether the player can play. Never a reason: injuries and diagnoses are
-- health data and stay out of the app on purpose.
create table public.player_availability (
  player_id uuid primary key references public.players (id) on delete cascade,
  status text not null check (status in ('available', 'limited', 'unavailable')),
  updated_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Scouting
-- ---------------------------------------------------------------------------

-- Players from other clubs. Only what is needed to follow them up: no contact
-- details, no full birth date, no photos. Closed ones are removed after 12
-- months (purge_closed_scouted_players).
create table public.scouted_players (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  full_name text not null check (length(trim(full_name)) between 1 and 100),
  birth_year smallint check (birth_year between 1900 and 2100),
  current_club text check (length(current_club) <= 100),
  position_group text not null check (position_group in ('GK', 'CB', 'FB', 'CM', 'W', 'ST')),
  foot text check (foot in ('left', 'right', 'both')),
  status text not null default 'found' check (status in ('found', 'watching', 'target', 'closed')),
  -- The season (year) the club wants the player for.
  target_year smallint check (target_year between 2000 and 2100),
  closed_reason text check (length(closed_reason) <= 200),
  closed_at timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'closed') = (closed_at is not null))
);
create index scouted_players_team_id_idx on public.scouted_players (team_id);

create table public.scout_reports (
  id uuid primary key default gen_random_uuid(),
  scouted_player_id uuid not null references public.scouted_players (id) on delete cascade,
  watched_on date,
  match_label text check (length(match_label) <= 100),
  method text check (method in ('live', 'video')),
  -- Requirement-profile attribute → 1–10, e.g. {"heading": 8}.
  ratings jsonb not null default '{}'::jsonb,
  summary text check (length(summary) <= 1000),
  author_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (jsonb_typeof(ratings) = 'object')
);
create index scout_reports_scouted_player_id_idx on public.scout_reports (scouted_player_id);

-- Ratings must be attribute keys with whole numbers 1–10.
create or replace function public.validate_scout_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  k text;
  v jsonb;
begin
  for k, v in select * from jsonb_each(new.ratings) loop
    if k !~ '^[a-z_]{1,40}$' or jsonb_typeof(v) <> 'number' or (v::text)::numeric not in (1, 2, 3, 4, 5, 6, 7, 8, 9, 10) then
      raise exception 'Invalid rating %', k;
    end if;
  end loop;
  if auth.uid() is not null then
    new.author_id := case when tg_op = 'INSERT' then auth.uid() else old.author_id end;
  end if;
  return new;
end;
$$;

create trigger scout_reports_validate
  before insert or update on public.scout_reports
  for each row execute function public.validate_scout_report();

create or replace function public.scouted_player_club_id(p_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select public.team_club_id(team_id) from public.scouted_players where id = p_id;
$$;

-- How many players the club wants per position group in a coming season.
-- No row = as many as the squad has today.
create table public.squad_needs (
  team_id uuid not null references public.teams (id) on delete cascade,
  year smallint not null check (year between 2000 and 2100),
  position_group text not null check (position_group in ('GK', 'CB', 'FB', 'CM', 'W', 'ST')),
  wanted smallint not null check (wanted between 0 and 15),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (team_id, year, position_group)
);

do $$
declare
  t text;
begin
  foreach t in array array[
    'match_reports', 'training_sessions', 'fitness_ratings', 'player_availability',
    'scouted_players', 'scout_reports', 'squad_needs'
  ] loop
    execute format(
      'create trigger set_updated_at before update on public.%I
         for each row execute function public.set_updated_at()', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

-- Birth year and contract year of an own player. Admins, coaches, the
-- sporting director and the fitness coach may set them (players itself stays
-- admin-only).
create or replace function public.set_player_details(p_player_id uuid, p_birth_year smallint, p_contract_until smallint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_club_id uuid := public.player_club_id(p_player_id);
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if v_club_id is null or not (
    public.is_club_admin(v_club_id)
    or public.has_staff_area(v_club_id, array['coaching', 'sporting', 'fitness', 'board'])
  ) then
    raise exception 'Not allowed';
  end if;
  update public.players
  set birth_year = p_birth_year, contract_until = p_contract_until
  where id = p_player_id;
end;
$$;

-- Saves one training session with its absences in one go.
create or replace function public.save_training_session(
  p_team_id uuid, p_session_id uuid, p_held_on date, p_kind text, p_absent uuid[]
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := p_session_id;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if v_id is null then
    insert into public.training_sessions (team_id, held_on, kind)
    values (p_team_id, p_held_on, p_kind)
    returning id into v_id;
  else
    update public.training_sessions
    set held_on = p_held_on, kind = p_kind
    where id = v_id and team_id = p_team_id;
    if not found then
      raise exception 'Session not found';
    end if;
  end if;
  delete from public.training_absences a where a.session_id = v_id;
  insert into public.training_absences (session_id, player_id)
  select v_id, x from unnest(coalesce(p_absent, '{}'::uuid[])) as x;
  return v_id;
end;
$$;

-- Saves a whole match evaluation in one go.
-- p_aspects: [{"aspect": "build_up", "score": 3, "note": "…"}, …]
-- p_players: [{"player_id": "…", "started": true, "minutes": 90, "rating": 7, "note": "…"}, …]
create or replace function public.save_match_report(
  p_match_id uuid, p_report jsonb, p_aspects jsonb, p_players jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  insert into public.match_reports (
    match_id, opp_long_short, opp_press_block, opp_tall_short, opp_direct_patient, opp_formation, summary
  )
  values (
    p_match_id,
    (p_report ->> 'opp_long_short')::smallint,
    (p_report ->> 'opp_press_block')::smallint,
    (p_report ->> 'opp_tall_short')::smallint,
    (p_report ->> 'opp_direct_patient')::smallint,
    nullif(p_report ->> 'opp_formation', ''),
    nullif(p_report ->> 'summary', '')
  )
  on conflict (match_id) do update set
    opp_long_short = excluded.opp_long_short,
    opp_press_block = excluded.opp_press_block,
    opp_tall_short = excluded.opp_tall_short,
    opp_direct_patient = excluded.opp_direct_patient,
    opp_formation = excluded.opp_formation,
    summary = excluded.summary
  returning id into v_id;

  delete from public.match_report_aspects a where a.report_id = v_id;
  insert into public.match_report_aspects (report_id, aspect, score, note)
  select v_id, r ->> 'aspect', (r ->> 'score')::smallint, nullif(r ->> 'note', '')
  from jsonb_array_elements(coalesce(p_aspects, '[]'::jsonb)) as r;

  delete from public.match_report_players p where p.report_id = v_id;
  insert into public.match_report_players (report_id, player_id, started, minutes, rating, note)
  select
    v_id,
    (r ->> 'player_id')::uuid,
    coalesce((r ->> 'started')::boolean, false),
    coalesce((r ->> 'minutes')::smallint, 0),
    (r ->> 'rating')::smallint,
    nullif(r ->> 'note', '')
  from jsonb_array_elements(coalesce(p_players, '[]'::jsonb)) as r;
  return v_id;
end;
$$;

-- Removes scouted players that were closed more than 12 months ago.
create or replace function public.purge_closed_scouted_players(p_team_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if not public.can_scout(public.team_club_id(p_team_id)) then
    return 0;
  end if;
  delete from public.scouted_players
  where team_id = p_team_id and status = 'closed' and closed_at < now() - interval '12 months';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.match_reports enable row level security;
alter table public.match_report_aspects enable row level security;
alter table public.match_report_players enable row level security;
alter table public.training_sessions enable row level security;
alter table public.training_absences enable row level security;
alter table public.fitness_ratings enable row level security;
alter table public.player_availability enable row level security;
alter table public.scouted_players enable row level security;
alter table public.scout_reports enable row level security;
alter table public.squad_needs enable row level security;

-- Matcher: every member reads; analysts, coaches and admins write.
create policy match_reports_select on public.match_reports for select to authenticated
  using (public.is_club_member(public.match_club_id(match_id)));
create policy match_reports_write on public.match_reports for all to authenticated
  using (public.can_write_matches(public.match_club_id(match_id)))
  with check (public.can_write_matches(public.match_club_id(match_id)));

create policy match_report_aspects_select on public.match_report_aspects for select to authenticated
  using (public.is_club_member(public.match_report_club_id(report_id)));
create policy match_report_aspects_write on public.match_report_aspects for all to authenticated
  using (public.can_write_matches(public.match_report_club_id(report_id)))
  with check (public.can_write_matches(public.match_report_club_id(report_id)));

create policy match_report_players_select on public.match_report_players for select to authenticated
  using (public.is_club_member(public.match_report_club_id(report_id)));
create policy match_report_players_write on public.match_report_players for all to authenticated
  using (public.can_write_matches(public.match_report_club_id(report_id)))
  with check (public.can_write_matches(public.match_report_club_id(report_id)));

-- Fys: every member reads; fitness coach, coaches and admins write.
create policy training_sessions_select on public.training_sessions for select to authenticated
  using (public.is_club_member(public.team_club_id(team_id)));
create policy training_sessions_write on public.training_sessions for all to authenticated
  using (public.can_write_fitness(public.team_club_id(team_id)))
  with check (public.can_write_fitness(public.team_club_id(team_id)));

create policy training_absences_select on public.training_absences for select to authenticated
  using (public.is_club_member(public.player_club_id(player_id)));
create policy training_absences_write on public.training_absences for all to authenticated
  using (public.can_write_fitness(public.player_club_id(player_id)))
  with check (public.can_write_fitness(public.player_club_id(player_id)));

create policy fitness_ratings_select on public.fitness_ratings for select to authenticated
  using (public.is_club_member(public.player_club_id(player_id)));
create policy fitness_ratings_write on public.fitness_ratings for all to authenticated
  using (public.can_write_fitness(public.player_club_id(player_id)))
  with check (public.can_write_fitness(public.player_club_id(player_id)));

-- Availability: every member reads the status; medical staff and admins set it.
create policy player_availability_select on public.player_availability for select to authenticated
  using (public.is_club_member(public.player_club_id(player_id)));
create policy player_availability_write on public.player_availability for all to authenticated
  using (public.can_write_availability(public.player_club_id(player_id)))
  with check (public.can_write_availability(public.player_club_id(player_id)));

-- Scouting: only the recruiting roles read or write.
create policy scouted_players_all on public.scouted_players for all to authenticated
  using (public.can_scout(public.team_club_id(team_id)))
  with check (public.can_scout(public.team_club_id(team_id)));

-- Reports: the recruiting roles read all; authors change their own, admins
-- may remove any.
create policy scout_reports_select on public.scout_reports for select to authenticated
  using (public.can_scout(public.scouted_player_club_id(scouted_player_id)));
create policy scout_reports_insert on public.scout_reports for insert to authenticated
  with check (public.can_scout(public.scouted_player_club_id(scouted_player_id)));
create policy scout_reports_update on public.scout_reports for update to authenticated
  using (author_id = auth.uid() and public.can_scout(public.scouted_player_club_id(scouted_player_id)))
  with check (public.can_scout(public.scouted_player_club_id(scouted_player_id)));
create policy scout_reports_delete on public.scout_reports for delete to authenticated
  using (
    author_id = auth.uid() and public.can_scout(public.scouted_player_club_id(scouted_player_id))
    or public.is_club_admin(public.scouted_player_club_id(scouted_player_id))
  );

create policy squad_needs_select on public.squad_needs for select to authenticated
  using (public.can_scout(public.team_club_id(team_id)));
create policy squad_needs_write on public.squad_needs for all to authenticated
  using (
    public.is_club_admin(public.team_club_id(team_id))
    or public.has_staff_area(public.team_club_id(team_id), array['sporting', 'board', 'coaching'])
  )
  with check (
    public.is_club_admin(public.team_club_id(team_id))
    or public.has_staff_area(public.team_club_id(team_id), array['sporting', 'board', 'coaching'])
  );

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke all on
  public.match_reports, public.match_report_aspects, public.match_report_players,
  public.training_sessions, public.training_absences, public.fitness_ratings,
  public.player_availability, public.scouted_players, public.scout_reports, public.squad_needs
  from anon;
grant select, insert, update, delete on
  public.match_reports, public.match_report_aspects, public.match_report_players,
  public.training_sessions, public.training_absences, public.fitness_ratings,
  public.player_availability, public.scouted_players, public.scout_reports, public.squad_needs
  to authenticated;

revoke execute on function
  public.has_staff_area(uuid, text[]),
  public.can_write_matches(uuid),
  public.can_write_fitness(uuid),
  public.can_write_availability(uuid),
  public.can_scout(uuid),
  public.match_club_id(uuid),
  public.match_report_club_id(uuid),
  public.scouted_player_club_id(uuid),
  public.set_player_details(uuid, smallint, smallint),
  public.save_training_session(uuid, uuid, date, text, uuid[]),
  public.save_match_report(uuid, jsonb, jsonb, jsonb),
  public.purge_closed_scouted_players(uuid)
from public, anon;
grant execute on function
  public.has_staff_area(uuid, text[]),
  public.can_write_matches(uuid),
  public.can_write_fitness(uuid),
  public.can_write_availability(uuid),
  public.can_scout(uuid),
  public.match_club_id(uuid),
  public.match_report_club_id(uuid),
  public.scouted_player_club_id(uuid),
  public.set_player_details(uuid, smallint, smallint),
  public.save_training_session(uuid, uuid, date, text, uuid[]),
  public.save_match_report(uuid, jsonb, jsonb, jsonb),
  public.purge_closed_scouted_players(uuid)
to authenticated;
