-- Every season is its own chapter. A club's season follows the calendar year
-- (2027, as in Sweden) or runs autumn to spring (2026/27, as in most of
-- Europe). Starting the next season closes the current one: what belongs to a
-- season (matches, training, assessments, dates, the confirmed squad) starts
-- over, while players, the playing idea, scouting, tactics and settings carry
-- over. Nothing is deleted: a closed season can still be opened and read.
--
-- Additive: existing seasons get dates from their label, existing clubs get
-- the calendar year.

-- ---------------------------------------------------------------------------
-- How the club's season runs
-- ---------------------------------------------------------------------------

alter table public.clubs
  add column season_format text not null default 'calendar' check (season_format in ('calendar', 'split')),
  -- The month a new season starts in. Always 1 for the calendar year.
  add column season_start_month smallint not null default 1 check (season_start_month between 1 and 12),
  add constraint clubs_season_start_month_calendar check (season_format = 'split' or season_start_month = 1);

alter table public.seasons
  -- First and last day of the season. Null for seasons whose label says nothing
  -- about the dates (made before this migration with a free-text label).
  add column starts_on date,
  add column ends_on date,
  -- Set when the next season was started; the season is then read-only.
  add column closed_at timestamptz,
  add constraint seasons_dates_order check (starts_on is null or ends_on is null or starts_on <= ends_on);

-- Existing seasons named after a year are calendar years.
update public.seasons
set starts_on = make_date(label::int, 1, 1), ends_on = make_date(label::int, 12, 31)
where label ~ '^\d{4}$' and label::int between 2000 and 2100;

-- ---------------------------------------------------------------------------
-- Who was in the squad when a season closed
-- ---------------------------------------------------------------------------

create table public.season_rosters (
  season_id uuid not null references public.seasons (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  -- True when the player did not follow along to the next season.
  left_after boolean not null default false,
  primary key (season_id, player_id)
);
create index season_rosters_player_id_idx on public.season_rosters (player_id);

alter table public.season_rosters enable row level security;
create policy season_rosters_select on public.season_rosters for select to authenticated
  using (public.is_club_member(public.season_club_id(season_id)));
-- Written only by start_new_season().
grant select on public.season_rosters to authenticated;

-- ---------------------------------------------------------------------------
-- Who may start a new season: admins, and the staff roles the club picks
-- ---------------------------------------------------------------------------

alter table public.club_permissions drop constraint club_permissions_permission_check;
alter table public.club_permissions
  add constraint club_permissions_permission_check check (permission in ('confirm_squad', 'start_season'));

-- ---------------------------------------------------------------------------
-- A closed season's assessments and squad confirmation are read-only
-- ---------------------------------------------------------------------------

create or replace function public.is_season_closed(p_season_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select s.closed_at is not null from public.seasons s where s.id = p_season_id), false);
$$;

create or replace function public.prevent_closed_season_writes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_season_id uuid;
begin
  if tg_table_name in ('assessment_scores', 'assessment_positions', 'assessment_attendance', 'assessment_attribute_scores') then
    select a.season_id into v_season_id
    from public.assessments a
    where a.id = case when tg_op = 'DELETE' then old.assessment_id else new.assessment_id end;
  else
    v_season_id := case when tg_op = 'DELETE' then old.season_id else new.season_id end;
  end if;
  -- Deleting a whole season (or club) cascades: let it through.
  if v_season_id is not null and public.is_season_closed(v_season_id)
     and pg_trigger_depth() = 1 then
    raise exception 'Season is closed';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'assessments', 'assessment_scores', 'assessment_positions', 'assessment_attendance',
    'assessment_attribute_scores', 'squad_decisions'
  ] loop
    execute format(
      'create trigger %I before insert or update or delete on public.%I
         for each row execute function public.prevent_closed_season_writes()',
      t || '_closed_season', t
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- start_new_season: closes the team's active season and starts the next.
--
-- p_leaving:        players who do not follow along (set inactive, kept).
-- p_remove_scouted: scouted players the club chose to remove.
-- p_auto:           started by the app once the season is over and nobody
--                   started it: any member may trigger it, and everything
--                   carries over (both lists are ignored).
--
-- The next season reuses one already made for planning (e.g. "2027" from the
-- Säsong page). Its dates and training days are copied from the closing
-- season, a year later, unless it already has its own.
-- ---------------------------------------------------------------------------

create or replace function public.start_new_season(
  p_team_id uuid,
  p_leaving uuid[] default '{}',
  p_remove_scouted uuid[] default '{}',
  p_auto boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_club_id uuid;
  v_format text;
  v_start_month smallint;
  v_old public.seasons;
  v_starts date;
  v_ends date;
  v_label text;
  v_new_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  v_club_id := public.team_club_id(p_team_id);
  if v_club_id is null or not public.is_club_member(v_club_id) then
    raise exception 'Not allowed';
  end if;
  if not p_auto and not public.has_club_permission(v_club_id, 'start_season') then
    raise exception 'Not allowed';
  end if;

  select c.season_format, c.season_start_month into v_format, v_start_month
  from public.clubs c where c.id = v_club_id;

  select * into v_old from public.seasons
  where team_id = p_team_id and is_active
  for update;
  if not found then
    raise exception 'No active season';
  end if;

  -- The next season starts on the club's first season month after this one
  -- ends, so a change of format applies from the next season on. A season
  -- without dates (free-text label) is taken to end with the club's current one.
  v_ends := v_old.ends_on;
  if v_ends is null then
    v_starts := make_date(extract(year from current_date)::int, v_start_month, 1);
    if v_starts > current_date then
      v_starts := (v_starts - interval '1 year')::date;
    end if;
    v_ends := (v_starts + interval '1 year' - interval '1 day')::date;
  end if;
  if p_auto and current_date <= v_ends then
    raise exception 'Season not over';
  end if;
  v_starts := make_date(extract(year from v_ends + 1)::int, v_start_month, 1);
  if v_starts < v_ends + 1 then
    v_starts := (v_starts + interval '1 year')::date;
  end if;
  v_ends := (v_starts + interval '1 year' - interval '1 day')::date;
  v_label := case
    when v_format = 'split' then extract(year from v_starts)::int || '/' || lpad(((extract(year from v_starts)::int + 1) % 100)::text, 2, '0')
    else extract(year from v_starts)::int::text
  end;

  -- Who was in the squad, and who did not follow along.
  insert into public.season_rosters (season_id, player_id, left_after)
  select v_old.id, p.id, (not p_auto and p.id = any(coalesce(p_leaving, '{}')))
  from public.players p
  where p.team_id = p_team_id and p.is_active
  on conflict (season_id, player_id) do update set left_after = excluded.left_after;

  if not p_auto then
    update public.players set is_active = false
    where team_id = p_team_id and id = any(coalesce(p_leaving, '{}'));
    delete from public.scouted_players
    where team_id = p_team_id and id = any(coalesce(p_remove_scouted, '{}'));
  end if;

  -- Players who left are taken out of saved line-ups.
  update public.team_tactics t
  set lineup = coalesce((
        select jsonb_object_agg(e.key, e.value)
        from jsonb_each(t.lineup) e
        where exists (select 1 from public.players p
                      where p.team_id = p_team_id and p.is_active and p.id::text = e.value #>> '{}')
      ), '{}'::jsonb),
      bench = coalesce((
        select jsonb_agg(b.value order by b.ord)
        from jsonb_array_elements(t.bench) with ordinality b (value, ord)
        where exists (select 1 from public.players p
                      where p.team_id = p_team_id and p.is_active and p.id::text = b.value #>> '{}')
      ), '[]'::jsonb)
  where t.team_id = p_team_id;

  update public.seasons set is_active = false, closed_at = now() where id = v_old.id;

  select id into v_new_id from public.seasons
  where team_id = p_team_id and label = v_label and closed_at is null;
  if v_new_id is null then
    insert into public.seasons (team_id, label, is_active, starts_on, ends_on, has_cup, squad_confirm_days)
    values (p_team_id, v_label, true, v_starts, v_ends, v_old.has_cup, v_old.squad_confirm_days)
    returning id into v_new_id;
    insert into public.season_phases (season_id, name, sort_order)
    select v_new_id, name, sort_order from public.season_phases where season_id = v_old.id;
  else
    update public.seasons
    set is_active = true, starts_on = v_starts, ends_on = v_ends,
        has_cup = coalesce(has_cup, v_old.has_cup)
    where id = v_new_id;
  end if;

  if not exists (select 1 from public.season_dates where season_id = v_new_id) then
    insert into public.season_dates (season_id, kind, on_date, exact, note)
    -- The same day next year is rarely right, so only the month is kept.
    select v_new_id, d.kind, date_trunc('month', d.on_date + interval '1 year')::date, false, d.note
    from public.season_dates d
    where d.season_id = v_old.id and d.kind <> 'cup_match';
  end if;

  if not exists (select 1 from public.training_periods where season_id = v_new_id) then
    insert into public.training_periods (season_id, name, from_month, to_month, weekdays, per_week, sort_order)
    select v_new_id, name, (from_month + interval '1 year')::date, (to_month + interval '1 year')::date,
      weekdays, per_week, sort_order
    from public.training_periods where season_id = v_old.id;
  end if;

  return v_new_id;
end;
$$;

revoke execute on function public.start_new_season(uuid, uuid[], uuid[], boolean) from public, anon;
grant execute on function public.start_new_season(uuid, uuid[], uuid[], boolean) to authenticated;

-- A season made for planning gets its dates when the club's format says so.
create or replace function public.set_season_dates_from_label()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_format text;
  v_month smallint;
  v_year int;
begin
  if new.starts_on is not null then
    return new;
  end if;
  select c.season_format, c.season_start_month into v_format, v_month
  from public.clubs c join public.teams t on t.club_id = c.id where t.id = new.team_id;
  if new.label ~ '^\d{4}$' then
    v_year := new.label::int;
    if v_format = 'split' then
      -- "2027" in a split club is read as 2027/28.
      new.starts_on := make_date(v_year, v_month, 1);
    else
      new.starts_on := make_date(v_year, 1, 1);
    end if;
  elsif new.label ~ '^\d{4}/\d{2}$' then
    new.starts_on := make_date(substr(new.label, 1, 4)::int, case when v_format = 'split' then v_month else 7 end, 1);
  else
    return new;
  end if;
  new.ends_on := (new.starts_on + interval '1 year' - interval '1 day')::date;
  return new;
end;
$$;

create trigger seasons_dates_from_label
  before insert on public.seasons
  for each row execute function public.set_season_dates_from_label();

-- ---------------------------------------------------------------------------
-- Scouting: closed players move to an archive instead of being deleted after
-- 12 months (the app shows them there), and are deleted once the club's keep
-- time has passed since they were closed. Per club, so longer history can be
-- offered later; two years to start with.
-- ---------------------------------------------------------------------------

alter table public.clubs
  add column scout_keep_months smallint not null default 24 check (scout_keep_months between 12 and 240);

create or replace function public.purge_closed_scouted_players(p_team_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
  v_months smallint;
begin
  if not public.can_scout(public.team_club_id(p_team_id)) then
    return 0;
  end if;
  select c.scout_keep_months into v_months from public.clubs c where c.id = public.team_club_id(p_team_id);
  delete from public.scouted_players
  where team_id = p_team_id and status = 'closed'
    and closed_at < now() - make_interval(months => coalesce(v_months, 24));
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
