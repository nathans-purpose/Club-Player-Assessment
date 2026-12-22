-- How the season looks: when preseason, a cup and the league start, which
-- days the team trains in each part of the year, and a squad that is
-- confirmed shortly before the league starts.
--
-- Built for amateur clubs first: a month is enough for every date, the day is
-- added when it is known. Everything is optional and can be filled in later.
--
-- Who may confirm the squad is chosen by the club's admins per staff role
-- (club_permissions), like who sees what in the playing idea. Head coach and
-- sporting director may from the start; admins always may.

-- ---------------------------------------------------------------------------
-- Key dates of the season
-- ---------------------------------------------------------------------------

alter table public.seasons
  -- Does the team play a cup this season? Null = not answered yet.
  add column has_cup boolean,
  -- How many days before the league starts the squad is to be confirmed.
  add column squad_confirm_days smallint not null default 21 check (squad_confirm_days between 0 and 120);

create table public.season_dates (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons (id) on delete cascade,
  kind text not null check (kind in ('preseason_start', 'cup_start', 'cup_match', 'league_start', 'league_end')),
  on_date date not null,
  -- False when only the month is known; on_date is then the first of the month.
  exact boolean not null default false,
  note text check (length(note) <= 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (exact or extract(day from on_date) = 1)
);
create index season_dates_season_id_idx on public.season_dates (season_id);
-- One of each kind, except cup matches.
create unique index season_dates_one_per_kind on public.season_dates (season_id, kind) where kind <> 'cup_match';

-- ---------------------------------------------------------------------------
-- Training schedule: one period for the whole year, or one per part of it
-- ---------------------------------------------------------------------------

create table public.training_periods (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 40),
  -- First days of the first and last month. Both null = the whole year.
  from_month date check (from_month is null or extract(day from from_month) = 1),
  to_month date check (to_month is null or extract(day from to_month) = 1),
  -- ISO weekdays, 1 = Monday … 7 = Sunday.
  weekdays smallint[] not null default '{}' check (weekdays <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]),
  -- For teams without fixed days: how many sessions a week.
  per_week smallint check (per_week between 1 and 14),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((from_month is null) = (to_month is null)),
  check (from_month is null or from_month <= to_month)
);
create index training_periods_season_id_idx on public.training_periods (season_id);

-- ---------------------------------------------------------------------------
-- Who may do what, per staff role
-- ---------------------------------------------------------------------------

create table public.club_permissions (
  club_id uuid not null references public.clubs (id) on delete cascade,
  permission text not null check (permission in ('confirm_squad')),
  staff_role_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (club_id, permission, staff_role_id),
  foreign key (club_id, staff_role_id) references public.staff_roles (club_id, id) on delete cascade
);

-- Head coach and sporting director confirm the squad until the admin says otherwise.
create or replace function public.handle_new_staff_role_permissions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.key in ('head_coach', 'sporting_director') then
    insert into public.club_permissions (club_id, permission, staff_role_id)
    values (new.club_id, 'confirm_squad', new.id)
    on conflict do nothing;
  end if;
  return new;
end;
$$;

create trigger on_staff_role_created_permissions
  after insert on public.staff_roles
  for each row execute function public.handle_new_staff_role_permissions();

-- Existing clubs get the same start.
insert into public.club_permissions (club_id, permission, staff_role_id)
select r.club_id, 'confirm_squad', r.id
from public.staff_roles r
where r.key in ('head_coach', 'sporting_director')
on conflict do nothing;

create or replace function public.has_club_permission(p_club_id uuid, p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_club_admin(p_club_id)
    or exists (
      select 1
      from public.my_staff_role(p_club_id) r
      join public.club_permissions p
        on p.club_id = p_club_id and p.permission = p_permission and p.staff_role_id = r.id
    );
$$;

-- ---------------------------------------------------------------------------
-- The confirmed squad: per season and player, staying or not
-- ---------------------------------------------------------------------------

create table public.squad_decisions (
  season_id uuid not null references public.seasons (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  status text not null check (status in ('staying', 'leaving')),
  decided_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (season_id, player_id)
);
create index squad_decisions_player_id_idx on public.squad_decisions (player_id);

do $$
declare
  t text;
begin
  foreach t in array array['season_dates', 'training_periods', 'squad_decisions'] loop
    execute format(
      'create trigger set_updated_at before update on public.%I
         for each row execute function public.set_updated_at()', t);
  end loop;
end;
$$;

-- Marks one player as staying or not for the season; null clears the mark.
-- A player who is not staying leaves the squad (players.is_active) but is
-- never deleted: assessments and history stay, and clearing the mark or
-- marking them as staying brings them back.
create or replace function public.set_squad_decision(p_season_id uuid, p_player_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_team_id uuid;
  v_club_id uuid;
  v_before text;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if p_status is not null and p_status not in ('staying', 'leaving') then
    raise exception 'Unknown status';
  end if;
  select s.team_id into v_team_id from public.seasons s where s.id = p_season_id;
  v_club_id := public.team_club_id(v_team_id);
  if v_club_id is null or not public.has_club_permission(v_club_id, 'confirm_squad') then
    raise exception 'Not allowed';
  end if;
  if not exists (select 1 from public.players p where p.id = p_player_id and p.team_id = v_team_id) then
    raise exception 'Player not in this team';
  end if;

  select d.status into v_before from public.squad_decisions d where d.season_id = p_season_id and d.player_id = p_player_id;

  if p_status is null then
    delete from public.squad_decisions where season_id = p_season_id and player_id = p_player_id;
  else
    insert into public.squad_decisions (season_id, player_id, status, decided_by)
    values (p_season_id, p_player_id, p_status, auth.uid())
    on conflict (season_id, player_id) do update set status = excluded.status, decided_by = excluded.decided_by;
  end if;

  if p_status = 'leaving' then
    update public.players set is_active = false where id = p_player_id;
  elsif v_before = 'leaving' then
    update public.players set is_active = true where id = p_player_id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Saving the season's calendar and training schedule in one go
--
-- p_dates:   [{"kind": "league_start", "on_date": "2027-04-01", "exact": false, "note": null}, …]
-- p_periods: [{"name": "Försäsong", "from_month": "2027-01-01", "to_month": "2027-03-01",
--              "weekdays": [1, 2, 4, 5], "per_week": null}, …]
-- Runs as the caller, so only admins get through RLS.
-- ---------------------------------------------------------------------------

create or replace function public.save_season_calendar(
  p_season_id uuid,
  p_label text,
  p_has_cup boolean,
  p_confirm_days smallint,
  p_dates jsonb,
  p_periods jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  update public.seasons
  set label = coalesce(nullif(trim(p_label), ''), label),
      has_cup = p_has_cup,
      squad_confirm_days = coalesce(p_confirm_days, squad_confirm_days)
  where id = p_season_id;
  if not found then
    raise exception 'Not allowed';
  end if;

  delete from public.season_dates where season_id = p_season_id;
  insert into public.season_dates (season_id, kind, on_date, exact, note)
  select p_season_id, d.kind, d.on_date, coalesce(d.exact, false), nullif(trim(d.note), '')
  from jsonb_to_recordset(coalesce(p_dates, '[]'::jsonb)) as d (kind text, on_date date, exact boolean, note text);

  delete from public.training_periods where season_id = p_season_id;
  insert into public.training_periods (season_id, name, from_month, to_month, weekdays, per_week, sort_order)
  select p_season_id, trim(e.value ->> 'name'), (e.value ->> 'from_month')::date, (e.value ->> 'to_month')::date,
    coalesce(
      (select array_agg(distinct w::smallint order by w::smallint) from jsonb_array_elements_text(e.value -> 'weekdays') w),
      '{}'
    ),
    (e.value ->> 'per_week')::smallint, e.ord::integer
  from jsonb_array_elements(coalesce(p_periods, '[]'::jsonb)) with ordinality as e (value, ord);
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS: members read, admins write; squad decisions only through the function
-- ---------------------------------------------------------------------------

alter table public.season_dates enable row level security;
alter table public.training_periods enable row level security;
alter table public.club_permissions enable row level security;
alter table public.squad_decisions enable row level security;

create policy season_dates_select on public.season_dates for select to authenticated
  using (public.is_club_member(public.season_club_id(season_id)));
create policy season_dates_write on public.season_dates for all to authenticated
  using (public.is_club_admin(public.season_club_id(season_id)))
  with check (public.is_club_admin(public.season_club_id(season_id)));

create policy training_periods_select on public.training_periods for select to authenticated
  using (public.is_club_member(public.season_club_id(season_id)));
create policy training_periods_write on public.training_periods for all to authenticated
  using (public.is_club_admin(public.season_club_id(season_id)))
  with check (public.is_club_admin(public.season_club_id(season_id)));

create policy club_permissions_select on public.club_permissions for select to authenticated
  using (public.is_club_member(club_id));
create policy club_permissions_write on public.club_permissions for all to authenticated
  using (public.is_club_admin(club_id))
  with check (public.is_club_admin(club_id));

create policy squad_decisions_select on public.squad_decisions for select to authenticated
  using (public.is_club_member(public.season_club_id(season_id)));

revoke all on public.season_dates, public.training_periods, public.club_permissions, public.squad_decisions from anon;
grant select, insert, update, delete on public.season_dates, public.training_periods, public.club_permissions to authenticated;
grant select on public.squad_decisions to authenticated;

revoke execute on function
  public.has_club_permission(uuid, text),
  public.set_squad_decision(uuid, uuid, text),
  public.save_season_calendar(uuid, text, boolean, smallint, jsonb, jsonb),
  public.handle_new_staff_role_permissions()
from public, anon;
grant execute on function
  public.has_club_permission(uuid, text),
  public.set_squad_decision(uuid, uuid, text),
  public.save_season_calendar(uuid, text, boolean, smallint, jsonb, jsonb)
to authenticated;
