-- Several teams in one club (Herr A, U19, U17 …) and who may open which.
--
-- A club already had a list of teams, but the app only ever used the first.
-- Now an admin orders the club's teams, and decides per person which teams
-- they work in or may look at:
--
--   club_members.all_teams = true   every team in the club (the default, so
--                                   everyone keeps what they have today)
--   team_access level 'member'      works in the team, with their role's rights
--   team_access level 'viewer'      may look at the team but change nothing
--
-- Admins always reach every team. Everything that belongs to a team (players,
-- assessments, seasons, playing idea, tactics, matches, training, scouting) is
-- closed to members without access: the club-id helpers the policies use
-- return null for a team the caller cannot open, and a write guard refuses
-- changes from someone who may only look.

-- ---------------------------------------------------------------------------
-- Teams in the admin's order
-- ---------------------------------------------------------------------------

alter table public.teams add column sort_order integer not null default 0;

update public.teams t
set sort_order = o.n
from (
  select id, row_number() over (partition by club_id order by created_at, id) * 10 as n
  from public.teams
) o
where o.id = t.id;

create unique index teams_club_id_id_key on public.teams (club_id, id);

-- ---------------------------------------------------------------------------
-- Who reaches which team
-- ---------------------------------------------------------------------------

alter table public.club_members add column all_teams boolean not null default true;

create table public.team_access (
  club_id uuid not null,
  team_id uuid not null,
  user_id uuid not null,
  level text not null default 'member' check (level in ('member', 'viewer')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (team_id, user_id),
  foreign key (club_id, team_id) references public.teams (club_id, id) on delete cascade,
  foreign key (club_id, user_id) references public.club_members (club_id, user_id) on delete cascade
);
create index team_access_user_id_idx on public.team_access (club_id, user_id);

create trigger set_updated_at before update on public.team_access
  for each row execute function public.set_updated_at();

-- An invite can name the teams the new person works in (null = every team).
alter table public.invites add column team_ids uuid[];

-- The caller's access to a team: 'admin', 'member', 'viewer' or null.
create or replace function public.team_access_level(p_team_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when m.role = 'admin' then 'admin'
    when m.all_teams then 'member'
    else (select a.level from public.team_access a where a.team_id = t.id and a.user_id = m.user_id)
  end
  from public.teams t
  join public.club_members m on m.club_id = t.club_id and m.user_id = auth.uid()
  where t.id = p_team_id;
$$;

create or replace function public.can_read_team(p_team_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.team_access_level(p_team_id) is not null;
$$;

create or replace function public.can_write_team(p_team_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.team_access_level(p_team_id) in ('admin', 'member'), false);
$$;

-- ---------------------------------------------------------------------------
-- The club-id helpers every team policy goes through now answer only for
-- teams the caller may open. With no signed-in user (migrations, the demo
-- seed, server jobs) they answer as before.
-- ---------------------------------------------------------------------------

create or replace function public.team_club_id(p_team_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select t.club_id from public.teams t
  where t.id = p_team_id and (auth.uid() is null or public.can_read_team(t.id));
$$;

create or replace function public.season_club_id(p_season_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select t.club_id
  from public.seasons s
  join public.teams t on t.id = s.team_id
  where s.id = p_season_id and (auth.uid() is null or public.can_read_team(t.id));
$$;

create or replace function public.category_club_id(p_category_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select t.club_id
  from public.categories c
  join public.teams t on t.id = c.team_id
  where c.id = p_category_id and (auth.uid() is null or public.can_read_team(t.id));
$$;

create or replace function public.player_club_id(p_player_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select t.club_id
  from public.players p
  join public.teams t on t.id = p.team_id
  where p.id = p_player_id and (auth.uid() is null or public.can_read_team(t.id));
$$;

create or replace function public.opponent_report_club_id(p_report_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select t.club_id
  from public.opponent_reports r
  join public.teams t on t.id = r.team_id
  where r.id = p_report_id and (auth.uid() is null or public.can_read_team(t.id));
$$;

-- The team list itself: only the teams the member may open.
drop policy teams_select on public.teams;
create policy teams_select on public.teams for select to authenticated
  using (public.can_read_team(id));

-- ---------------------------------------------------------------------------
-- Look but don't touch: a write guard on every table that belongs to a team.
-- tg_argv[0] says how the row finds its team, tg_argv[1] which column.
-- ---------------------------------------------------------------------------

create or replace function public.row_team_id(p_kind text, p_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select case p_kind
    when 'team' then p_id
    when 'season' then (select s.team_id from public.seasons s where s.id = p_id)
    when 'player' then (select p.team_id from public.players p where p.id = p_id)
    when 'category' then (select c.team_id from public.categories c where c.id = p_id)
    when 'assessment' then (
      select s.team_id from public.assessments a join public.seasons s on s.id = a.season_id where a.id = p_id)
    when 'evaluation' then (
      select s.team_id from public.season_evaluations e join public.seasons s on s.id = e.season_id where e.id = p_id)
    when 'match' then (
      select s.team_id from public.season_matches m join public.seasons s on s.id = m.season_id where m.id = p_id)
    when 'match_report' then (
      select s.team_id
      from public.match_reports r
      join public.season_matches m on m.id = r.match_id
      join public.seasons s on s.id = m.season_id
      where r.id = p_id)
    when 'scouted' then (select sp.team_id from public.scouted_players sp where sp.id = p_id)
    when 'opponent_report' then (select o.team_id from public.opponent_reports o where o.id = p_id)
  end;
$$;

create or replace function public.guard_team_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  v_team_id uuid;
begin
  -- Migrations, the seed and server jobs; and cascades from a delete the
  -- caller was allowed to make. Someone without any access to the team is
  -- stopped by the policies; this only stops those who may look.
  if auth.uid() is null or pg_trigger_depth() > 1 then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  v_team_id := public.row_team_id(tg_argv[0], (v_row ->> tg_argv[1])::uuid);
  if public.team_access_level(v_team_id) = 'viewer' then
    raise exception 'Team is read-only for this member';
  end if;
  if tg_op = 'UPDATE' then
    v_team_id := public.row_team_id(tg_argv[0], (to_jsonb(old) ->> tg_argv[1])::uuid);
    if public.team_access_level(v_team_id) = 'viewer' then
      raise exception 'Team is read-only for this member';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

do $$
declare
  r record;
begin
  for r in
    select * from (values
      ('seasons', 'team', 'team_id'),
      ('players', 'team', 'team_id'),
      ('categories', 'team', 'team_id'),
      ('position_targets', 'team', 'team_id'),
      ('evaluation_areas', 'team', 'team_id'),
      ('playing_idea_answers', 'team', 'team_id'),
      ('playing_idea_notes', 'team', 'team_id'),
      ('position_profiles', 'team', 'team_id'),
      ('training_sessions', 'team', 'team_id'),
      ('scouted_players', 'team', 'team_id'),
      ('squad_needs', 'team', 'team_id'),
      ('opponent_reports', 'team', 'team_id'),
      ('opponent_buttons', 'team', 'team_id'),
      ('team_tactics', 'team', 'team_id'),
      ('season_phases', 'season', 'season_id'),
      ('player_season_stats', 'season', 'season_id'),
      ('assessments', 'season', 'season_id'),
      ('season_reviews', 'season', 'season_id'),
      ('season_matches', 'season', 'season_id'),
      ('season_evaluations', 'season', 'season_id'),
      ('season_plans', 'season', 'season_id'),
      ('plan_priorities', 'season', 'season_id'),
      ('squad_plan_positions', 'season', 'season_id'),
      ('squad_plan_players', 'season', 'season_id'),
      ('recruitment_targets', 'season', 'season_id'),
      ('season_dates', 'season', 'season_id'),
      ('training_periods', 'season', 'season_id'),
      ('squad_decisions', 'season', 'season_id'),
      ('season_rosters', 'season', 'season_id'),
      ('subcategories', 'category', 'category_id'),
      ('assessment_scores', 'assessment', 'assessment_id'),
      ('assessment_positions', 'assessment', 'assessment_id'),
      ('assessment_attendance', 'assessment', 'assessment_id'),
      ('assessment_attribute_scores', 'assessment', 'assessment_id'),
      ('season_evaluation_ratings', 'evaluation', 'evaluation_id'),
      ('match_reports', 'match', 'match_id'),
      ('match_report_aspects', 'match_report', 'report_id'),
      ('match_report_players', 'match_report', 'report_id'),
      ('training_absences', 'player', 'player_id'),
      ('fitness_ratings', 'player', 'player_id'),
      ('player_availability', 'player', 'player_id'),
      ('scout_reports', 'scouted', 'scouted_player_id'),
      ('opponent_report_events', 'opponent_report', 'report_id')
    ) as v (tbl, kind, col)
  loop
    execute format(
      'create trigger %I before insert or update or delete on public.%I
         for each row execute function public.guard_team_write(%L, %L)',
      r.tbl || '_team_write', r.tbl, r.kind, r.col
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- team_access: the member sees their own rows, admins see and set all.
-- ---------------------------------------------------------------------------

alter table public.team_access enable row level security;

create policy team_access_select on public.team_access for select to authenticated
  using (user_id = auth.uid() or public.is_club_admin(club_id));
create policy team_access_write on public.team_access for all to authenticated
  using (public.is_club_admin(club_id)) with check (public.is_club_admin(club_id));

revoke all on public.team_access from anon;
grant select, insert, update, delete on public.team_access to authenticated;

-- ---------------------------------------------------------------------------
-- create_team: a new team with its first season, ready to use. Admins only.
-- p_copy_from: another team in the club to take the assessment set-up
-- (categories, positions) and the open parts of the playing idea from; the
-- kravprofil comes along. Hidden playing-idea lines and notes stay where
-- they are. Without it, the app's defaults are used.
-- ---------------------------------------------------------------------------

create or replace function public.create_team(
  p_club_id uuid,
  p_name text,
  p_game_format smallint,
  p_has_minors boolean,
  p_season_label text,
  p_starts_on date,
  p_ends_on date,
  p_phases text[],
  p_position_targets jsonb,
  p_categories jsonb,
  p_copy_from uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_team_id uuid;
  v_season_id uuid;
  v_sort integer;
  v_cat record;
  v_new_cat uuid;
begin
  if not public.is_club_admin(p_club_id) then
    raise exception 'Not allowed';
  end if;
  if p_copy_from is not null and public.team_club_id(p_copy_from) is distinct from p_club_id then
    raise exception 'Team not found';
  end if;

  select coalesce(max(sort_order), 0) + 10 into v_sort from public.teams where club_id = p_club_id;

  insert into public.teams (club_id, name, game_format, has_minors, sort_order)
  values (p_club_id, trim(p_name), p_game_format, p_has_minors, v_sort)
  returning id into v_team_id;

  insert into public.seasons (team_id, label, is_active, starts_on, ends_on)
  values (v_team_id, p_season_label, true, p_starts_on, p_ends_on)
  returning id into v_season_id;

  insert into public.season_phases (season_id, name, sort_order)
  select v_season_id, phase.name, phase.ord
  from unnest(p_phases) with ordinality as phase (name, ord);

  if p_copy_from is null then
    insert into public.position_targets (team_id, position_code, target_count)
    select v_team_id, t ->> 'position_code', (t ->> 'target_count')::smallint
    from jsonb_array_elements(coalesce(p_position_targets, '[]'::jsonb)) as t;

    insert into public.categories (team_id, name, question, sort_order)
    select v_team_id, c.value ->> 'name', c.value ->> 'question', c.ord
    from jsonb_array_elements(coalesce(p_categories, '[]'::jsonb)) with ordinality as c (value, ord);
  else
    insert into public.position_targets (team_id, position_code, target_count)
    select v_team_id, position_code, target_count from public.position_targets where team_id = p_copy_from;

    for v_cat in select * from public.categories where team_id = p_copy_from order by sort_order loop
      insert into public.categories (team_id, name, question, sort_order)
      values (v_team_id, v_cat.name, v_cat.question, v_cat.sort_order)
      returning id into v_new_cat;
      insert into public.subcategories (category_id, name, sort_order)
      select v_new_cat, s.name, s.sort_order from public.subcategories s where s.category_id = v_cat.id;
    end loop;

    -- Only lines everyone may read; RLS hides the rest from the admin anyway.
    insert into public.playing_idea_answers (team_id, question_key, part, value)
    select v_team_id, a.question_key, a.part, a.value
    from public.playing_idea_answers a
    where a.team_id = p_copy_from and a.max_level is null;

    insert into public.position_profiles (team_id, position_group, attribute_key, importance)
    select v_team_id, p.position_group, p.attribute_key, p.importance
    from public.position_profiles p
    where p.team_id = p_copy_from;
  end if;

  return v_team_id;
end;
$$;

revoke execute on function
  public.create_team(uuid, text, smallint, boolean, text, date, date, text[], jsonb, jsonb, uuid)
from public, anon;
grant execute on function
  public.create_team(uuid, text, smallint, boolean, text, date, date, text[], jsonb, jsonb, uuid)
to authenticated;

revoke execute on function
  public.team_access_level(uuid),
  public.can_read_team(uuid),
  public.can_write_team(uuid),
  public.row_team_id(text, uuid)
from public, anon;
grant execute on function
  public.team_access_level(uuid),
  public.can_read_team(uuid),
  public.can_write_team(uuid),
  public.row_team_id(text, uuid)
to authenticated;

-- ---------------------------------------------------------------------------
-- accept_invite: an invite that names teams gives a new member just those.
-- An existing member keeps what they had and gains the named teams.
-- ---------------------------------------------------------------------------

create or replace function public.accept_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invite public.invites%rowtype;
  v_email text;
  v_existing boolean;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;

  select * into v_invite from public.invites where token = p_token for update;
  if not found then
    raise exception 'Invite not found';
  end if;
  if v_invite.expires_at < now() then
    raise exception 'Invite has expired';
  end if;

  if v_invite.email is not null then
    if v_invite.accepted_at is not null then
      raise exception 'Invite has already been used';
    end if;
    select email into v_email from auth.users where id = auth.uid();
    if lower(v_email) is distinct from lower(v_invite.email) then
      raise exception 'Invite was sent to another email address';
    end if;
    update public.invites set accepted_at = now() where id = v_invite.id;
  end if;

  v_existing := exists (
    select 1 from public.club_members where club_id = v_invite.club_id and user_id = auth.uid()
  );

  -- Never downgrade an existing admin through an invite. An existing member
  -- keeps their staff role unless the invite names one.
  insert into public.club_members (club_id, user_id, role, invited_by, staff_role_id, all_teams)
  values (
    v_invite.club_id, auth.uid(), v_invite.role, v_invite.created_by, v_invite.staff_role_id,
    v_invite.team_ids is null
  )
  on conflict (club_id, user_id) do update
    set role = case
      when public.club_members.role = 'admin' then 'admin'
      else excluded.role
    end,
    staff_role_id = coalesce(excluded.staff_role_id, public.club_members.staff_role_id);

  if v_invite.team_ids is not null then
    insert into public.team_access (club_id, team_id, user_id, level)
    select v_invite.club_id, t.id, auth.uid(), 'member'
    from public.teams t
    where t.club_id = v_invite.club_id and t.id = any (v_invite.team_ids)
    on conflict (team_id, user_id) do update set level = 'member';
  elsif v_existing then
    -- An invite to every team opens every team.
    update public.club_members set all_teams = true
    where club_id = v_invite.club_id and user_id = auth.uid();
  end if;

  return v_invite.club_id;
end;
$$;
