-- ---------------------------------------------------------------------------
-- Scouting assignments (TJ, 2026-12-25): the sporting director gives the
-- recruitment team directives, and a head scout passes them on to scouts.
--
-- Three kinds of assignment:
--   priority  which positions matter most right now, in order (one list per
--             team; a new list replaces the old one)
--   profile   the type of player the club is looking for
--   player    a player someone has found and wants looked at more closely
--
-- Who receives it: the head scout (who distributes it), the whole recruitment
-- team (anyone may take it), or one scout directly. The head scout is not a
-- role: it is the leader of the club's recruitment group in Personal ›
-- Organisation (a group whose name contains "rekryt" or "scout").
--
-- Each scout can have a short area ("Uppland, U19-serier") set by the head
-- scout, to help with distributing. Players a scout proposes for a profile
-- and reports written for an assignment point back to it.
--
-- Read by everyone who reads Scouting (can_scout). Written only through the
-- functions below:
--   create / close      sporting director, board, admins
--   distribute, areas   the head scout, and those who create
--   take, mark done     the scouts themselves
-- ---------------------------------------------------------------------------

-- The head scout: the leader of the club's recruitment group in the org chart.
create or replace function public.head_scout_id(p_club_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id
  from public.club_org_units u
  join public.club_org_members m on m.unit_id = u.id and m.is_lead and m.user_id is not null
  join public.club_members cm on cm.club_id = u.club_id and cm.user_id = m.user_id
  where u.club_id = p_club_id
    and (u.name ilike '%rekryt%' or u.name ilike '%scout%')
    and (auth.uid() is null or public.is_club_member(p_club_id))
  order by u.sort_order, u.created_at
  limit 1;
$$;

-- Who sends assignments: the sporting director, the board and admins.
create or replace function public.can_direct_scouting(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_club_admin(p_club_id) or public.has_staff_area(p_club_id, array['sporting', 'board']);
$$;

-- Who distributes them: the head scout, and those who send them.
create or replace function public.can_lead_scouting(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.can_direct_scouting(p_club_id)
    or (auth.uid() is not null and public.head_scout_id(p_club_id) = auth.uid());
$$;

-- Who can be given an assignment: members of the recruitment team, and the head scout.
create or replace function public.is_scout_member(p_club_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.staff_roles r
    where r.club_id = p_club_id
      and r.area = 'scouting'
      and r.id in (select public.member_staff_role_ids(p_club_id, p_user_id))
  )
  or public.head_scout_id(p_club_id) = p_user_id;
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.scout_assignments (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  kind text not null check (kind in ('priority', 'profile', 'player')),
  title text not null check (length(trim(title)) between 1 and 120),
  position_group text check (position_group in ('GK', 'CB', 'FB', 'CM', 'W', 'ST')),
  age_min smallint check (age_min between 10 and 60),
  age_max smallint check (age_max between 10 and 60),
  foot text check (foot in ('left', 'right', 'both')),
  -- Requirement-profile attribute keys, most important first.
  attributes text[] not null default '{}' check (cardinality(attributes) <= 8),
  where_note text check (length(where_note) <= 200),
  note text check (length(note) <= 1000),
  priority text not null default 'normal' check (priority in ('urgent', 'high', 'normal', 'watch')),
  due_on date,
  scouted_player_id uuid references public.scouted_players (id) on delete cascade,
  -- For a priority list: [{"group": "FB", "level": "urgent"}, …] in order.
  priorities jsonb not null default '[]'::jsonb check (jsonb_typeof(priorities) = 'array'),
  receiver text not null check (receiver in ('head_scout', 'team', 'scout')),
  -- The head scout's words when passing it on.
  delegate_note text check (length(delegate_note) <= 500),
  -- new = waiting for the head scout; active = being worked on (or free to
  -- take, when nobody has it); done; cancelled (also a replaced priority list).
  status text not null default 'active' check (status in ('new', 'active', 'done', 'cancelled')),
  done_at timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (age_min is null or age_max is null or age_min <= age_max),
  check ((kind = 'player') = (scouted_player_id is not null)),
  check ((status = 'done') = (done_at is not null))
);
create index scout_assignments_team_idx on public.scout_assignments (team_id);
create index scout_assignments_player_idx on public.scout_assignments (scouted_player_id);

create table public.scout_assignment_people (
  assignment_id uuid not null references public.scout_assignments (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (assignment_id, user_id)
);
create index scout_assignment_people_user_idx on public.scout_assignment_people (user_id);

create table public.club_scout_areas (
  club_id uuid not null references public.clubs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  area text not null check (length(trim(area)) between 1 and 80),
  updated_at timestamptz not null default now(),
  primary key (club_id, user_id)
);

create trigger set_updated_at before update on public.scout_assignments
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.club_scout_areas
  for each row execute function public.set_updated_at();

-- A proposed player and a report can point to the assignment they answer.
alter table public.scouted_players
  add column assignment_id uuid references public.scout_assignments (id) on delete set null;
alter table public.scout_reports
  add column assignment_id uuid references public.scout_assignments (id) on delete set null;
create index scouted_players_assignment_idx on public.scouted_players (assignment_id);
create index scout_reports_assignment_idx on public.scout_reports (assignment_id);

create or replace function public.scout_assignment_club_id(p_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select public.team_club_id(team_id) from public.scout_assignments where id = p_id;
$$;

-- The assignment a player or report points to belongs to the same team.
create or replace function public.validate_scout_assignment_link()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_team uuid;
begin
  if new.assignment_id is null then
    return new;
  end if;
  if tg_table_name = 'scouted_players' then
    v_team := new.team_id;
  else
    select sp.team_id into v_team from public.scouted_players sp where sp.id = new.scouted_player_id;
  end if;
  if not exists (select 1 from public.scout_assignments a where a.id = new.assignment_id and a.team_id = v_team) then
    raise exception 'Assignment belongs to another team';
  end if;
  return new;
end;
$$;

create trigger scouted_players_assignment_link before insert or update of assignment_id on public.scouted_players
  for each row execute function public.validate_scout_assignment_link();
create trigger scout_reports_assignment_link before insert or update of assignment_id on public.scout_reports
  for each row execute function public.validate_scout_assignment_link();

-- ---------------------------------------------------------------------------
-- Row level security: read like Scouting; writes go through the functions.
-- ---------------------------------------------------------------------------

alter table public.scout_assignments enable row level security;
alter table public.scout_assignment_people enable row level security;
alter table public.club_scout_areas enable row level security;

create policy scout_assignments_select on public.scout_assignments for select to authenticated
  using (public.can_scout(public.team_club_id(team_id)));
create policy scout_assignment_people_select on public.scout_assignment_people for select to authenticated
  using (public.can_scout(public.scout_assignment_club_id(assignment_id)));
create policy club_scout_areas_select on public.club_scout_areas for select to authenticated
  using (public.can_scout(club_id));

revoke all on public.scout_assignments, public.scout_assignment_people, public.club_scout_areas from anon;
grant select on public.scout_assignments, public.scout_assignment_people, public.club_scout_areas to authenticated;

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

-- A new assignment. For a priority list the earlier list is replaced.
create or replace function public.create_scout_assignment(
  p_team_id uuid,
  p_kind text,
  p_title text,
  p_receiver text,
  p_scout_id uuid default null,
  p_position_group text default null,
  p_age_min smallint default null,
  p_age_max smallint default null,
  p_foot text default null,
  p_attributes text[] default '{}',
  p_where text default null,
  p_note text default null,
  p_priority text default 'normal',
  p_due_on date default null,
  p_scouted_player_id uuid default null,
  p_priorities jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_club uuid := public.team_club_id(p_team_id);
  v_id uuid;
  v_receiver text := case when p_kind = 'priority' then 'team' else p_receiver end;
  v_item jsonb;
  k text;
begin
  if v_club is null or not public.can_direct_scouting(v_club) or not public.can_write_team(p_team_id) then
    raise exception 'Not allowed';
  end if;
  if p_kind = 'player' and not exists (
    select 1 from public.scouted_players sp where sp.id = p_scouted_player_id and sp.team_id = p_team_id
  ) then
    raise exception 'Unknown scouted player';
  end if;
  if p_kind <> 'player' and p_scouted_player_id is not null then
    raise exception 'Only a player assignment names a player';
  end if;
  if v_receiver = 'head_scout' and public.head_scout_id(v_club) is null then
    raise exception 'The club has no head scout';
  end if;
  if v_receiver = 'scout' and (p_scout_id is null or not public.is_scout_member(v_club, p_scout_id)) then
    raise exception 'Not a scout in this club';
  end if;
  foreach k in array coalesce(p_attributes, '{}') loop
    if k !~ '^[a-z_]{1,40}$' then
      raise exception 'Invalid attribute %', k;
    end if;
  end loop;
  if jsonb_typeof(p_priorities) <> 'array' or jsonb_array_length(p_priorities) > 6 then
    raise exception 'Invalid priorities';
  end if;
  for v_item in select * from jsonb_array_elements(p_priorities) loop
    if not (v_item ->> 'group' = any (array['GK', 'CB', 'FB', 'CM', 'W', 'ST']))
      or not (v_item ->> 'level' = any (array['urgent', 'high', 'normal', 'watch'])) then
      raise exception 'Invalid priority';
    end if;
  end loop;
  if p_kind = 'priority' and jsonb_array_length(p_priorities) = 0 then
    raise exception 'A priority list needs at least one position';
  end if;

  if p_kind = 'priority' then
    update public.scout_assignments set status = 'cancelled'
    where team_id = p_team_id and kind = 'priority' and status in ('new', 'active');
  end if;

  insert into public.scout_assignments (
    team_id, kind, title, position_group, age_min, age_max, foot, attributes, where_note, note,
    priority, due_on, scouted_player_id, priorities, receiver, status
  ) values (
    p_team_id, p_kind, trim(p_title), p_position_group, p_age_min, p_age_max, p_foot, coalesce(p_attributes, '{}'),
    nullif(trim(p_where), ''), nullif(trim(p_note), ''), coalesce(p_priority, 'normal'), p_due_on,
    p_scouted_player_id, case when p_kind = 'priority' then p_priorities else '[]'::jsonb end, v_receiver,
    case when v_receiver = 'head_scout' then 'new' else 'active' end
  )
  returning id into v_id;

  if v_receiver = 'scout' then
    insert into public.scout_assignment_people (assignment_id, user_id) values (v_id, p_scout_id);
  end if;
  return v_id;
end;
$$;

-- The head scout passes an assignment on to one or more scouts (themselves too).
create or replace function public.distribute_scout_assignment(p_id uuid, p_user_ids uuid[], p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a public.scout_assignments;
  v_club uuid;
  v_user uuid;
begin
  select * into v_a from public.scout_assignments where id = p_id;
  v_club := public.team_club_id(v_a.team_id);
  if v_club is null or not public.can_lead_scouting(v_club) or not public.can_write_team(v_a.team_id) then
    raise exception 'Not allowed';
  end if;
  if v_a.kind = 'priority' or v_a.status in ('done', 'cancelled') then
    raise exception 'This assignment cannot be distributed';
  end if;
  if coalesce(cardinality(p_user_ids), 0) = 0 or cardinality(p_user_ids) > 20 then
    raise exception 'Choose at least one scout';
  end if;
  foreach v_user in array p_user_ids loop
    if not public.is_scout_member(v_club, v_user) then
      raise exception 'Not a scout in this club';
    end if;
  end loop;
  delete from public.scout_assignment_people where assignment_id = p_id and not (user_id = any (p_user_ids));
  insert into public.scout_assignment_people (assignment_id, user_id)
  select p_id, u from unnest(p_user_ids) as u
  on conflict do nothing;
  update public.scout_assignments
  set status = 'active', delegate_note = nullif(trim(p_note), '')
  where id = p_id;
end;
$$;

-- A scout takes an assignment that was sent to the whole team.
create or replace function public.take_scout_assignment(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a public.scout_assignments;
  v_club uuid;
begin
  select * into v_a from public.scout_assignments where id = p_id;
  v_club := public.team_club_id(v_a.team_id);
  if v_club is null or not public.is_scout_member(v_club, auth.uid()) or not public.can_write_team(v_a.team_id) then
    raise exception 'Not allowed';
  end if;
  if v_a.kind = 'priority' or v_a.receiver <> 'team' or v_a.status <> 'active' then
    raise exception 'This assignment cannot be taken';
  end if;
  insert into public.scout_assignment_people (assignment_id, user_id) values (p_id, auth.uid())
  on conflict do nothing;
end;
$$;

-- A scout marks their part done (or not). When everyone is done, so is the assignment.
create or replace function public.set_scout_assignment_part_done(p_id uuid, p_done boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a public.scout_assignments;
begin
  select * into v_a from public.scout_assignments where id = p_id;
  if v_a.id is null or not public.can_write_team(v_a.team_id) or v_a.status = 'cancelled' then
    raise exception 'Not allowed';
  end if;
  update public.scout_assignment_people
  set done_at = case when p_done then coalesce(done_at, now()) else null end
  where assignment_id = p_id and user_id = auth.uid();
  if not found then
    raise exception 'Not allowed';
  end if;
  if p_done and not exists (
    select 1 from public.scout_assignment_people where assignment_id = p_id and done_at is null
  ) then
    update public.scout_assignments set status = 'done', done_at = now() where id = p_id;
  elsif not p_done and v_a.status = 'done' then
    update public.scout_assignments set status = 'active', done_at = null where id = p_id;
  end if;
end;
$$;

-- The sender closes an assignment (done), cancels it, or opens it again.
create or replace function public.set_scout_assignment_status(p_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a public.scout_assignments;
  v_club uuid;
begin
  select * into v_a from public.scout_assignments where id = p_id;
  v_club := public.team_club_id(v_a.team_id);
  if v_club is null or not public.can_direct_scouting(v_club) or not public.can_write_team(v_a.team_id) then
    raise exception 'Not allowed';
  end if;
  if p_status not in ('active', 'done', 'cancelled') then
    raise exception 'Invalid status';
  end if;
  update public.scout_assignments
  set status = case
        when p_status = 'active' and receiver = 'head_scout'
          and not exists (select 1 from public.scout_assignment_people where assignment_id = p_id) then 'new'
        else p_status
      end,
      done_at = case when p_status = 'done' then coalesce(done_at, now()) else null end
  where id = p_id;
end;
$$;

-- The head scout writes each scout's area; an empty text removes it.
create or replace function public.set_scout_area(p_club_id uuid, p_user_id uuid, p_area text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.can_lead_scouting(p_club_id) or not public.is_scout_member(p_club_id, p_user_id) then
    raise exception 'Not allowed';
  end if;
  if nullif(trim(p_area), '') is null then
    delete from public.club_scout_areas where club_id = p_club_id and user_id = p_user_id;
  else
    insert into public.club_scout_areas (club_id, user_id, area) values (p_club_id, p_user_id, trim(p_area))
    on conflict (club_id, user_id) do update set area = excluded.area;
  end if;
end;
$$;

-- The recruitment team's members, with name and area, for distributing.
-- Never an address. Read by those who read Scouting.
create or replace function public.club_scouts(p_club_id uuid)
returns table (user_id uuid, full_name text, area text, is_head boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, coalesce(nullif(trim(p.full_name), ''), 'Scout'), a.area,
    m.user_id = public.head_scout_id(p_club_id)
  from public.club_members m
  left join public.profiles p on p.id = m.user_id
  left join public.club_scout_areas a on a.club_id = m.club_id and a.user_id = m.user_id
  where m.club_id = p_club_id
    and public.can_scout(p_club_id)
    and public.is_scout_member(p_club_id, m.user_id)
  order by m.user_id = public.head_scout_id(p_club_id) desc, 2;
$$;

revoke execute on function
  public.head_scout_id(uuid),
  public.can_direct_scouting(uuid),
  public.can_lead_scouting(uuid),
  public.is_scout_member(uuid, uuid),
  public.scout_assignment_club_id(uuid),
  public.create_scout_assignment(uuid, text, text, text, uuid, text, smallint, smallint, text, text[], text, text, text, date, uuid, jsonb),
  public.distribute_scout_assignment(uuid, uuid[], text),
  public.take_scout_assignment(uuid),
  public.set_scout_assignment_part_done(uuid, boolean),
  public.set_scout_assignment_status(uuid, text),
  public.set_scout_area(uuid, uuid, text),
  public.club_scouts(uuid)
from public, anon;
grant execute on function
  public.head_scout_id(uuid),
  public.can_direct_scouting(uuid),
  public.can_lead_scouting(uuid),
  public.is_scout_member(uuid, uuid),
  public.scout_assignment_club_id(uuid),
  public.create_scout_assignment(uuid, text, text, text, uuid, text, smallint, smallint, text, text[], text, text, text, date, uuid, jsonb),
  public.distribute_scout_assignment(uuid, uuid[], text),
  public.take_scout_assignment(uuid),
  public.set_scout_assignment_part_done(uuid, boolean),
  public.set_scout_assignment_status(uuid, text),
  public.set_scout_area(uuid, uuid, text),
  public.club_scouts(uuid)
to authenticated;
revoke execute on function public.validate_scout_assignment_link() from public, anon, authenticated;

-- Look but don't touch, like every other table that belongs to a team.
create trigger scout_assignments_team_write before insert or update or delete on public.scout_assignments
  for each row execute function public.guard_team_write('team', 'team_id');
