-- Staff roles, who sees what, and the club's playing idea (spelidé).
--
-- Every member gets a staff role (Huvudtränare, Sportchef, Styrelse, …). A role
-- has a level (1 board, 2 sporting director and scouts, 3 coaches and
-- specialists) and an area that decides which part of the playing idea it
-- writes. Admin stays a separate permission on club_members.role.
--
-- What a role may read of each part of the playing idea is a per-club matrix
-- (visibility_rules) that admins edit. On top of that, the author of an answer
-- may keep it to higher levels only (max_level), when the part allows it.
-- Hidden answers are filtered here, in the database, so a member who may not
-- read them never receives them.

-- ---------------------------------------------------------------------------
-- Staff roles
-- ---------------------------------------------------------------------------

create table public.staff_roles (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  -- Built-in roles have a key; roles the club adds itself have none.
  key text check (
    key in (
      'board', 'sporting_director', 'head_coach', 'assistant_coach', 'goalkeeper_coach',
      'fitness_coach', 'analyst', 'scout', 'medical'
    )
  ),
  name text not null check (length(trim(name)) between 1 and 40),
  level smallint not null check (level in (1, 2, 3)),
  area text not null check (
    area in ('board', 'sporting', 'coaching', 'goalkeeping', 'fitness', 'analysis', 'scouting', 'medical', 'other')
  ),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (club_id, key),
  unique (club_id, id)
);
create index staff_roles_club_id_idx on public.staff_roles (club_id);

alter table public.club_members
  add column staff_role_id uuid,
  add constraint club_members_staff_role_fk foreign key (club_id, staff_role_id)
    references public.staff_roles (club_id, id) on delete set null (staff_role_id);
create index club_members_staff_role_id_idx on public.club_members (staff_role_id);

alter table public.invites
  add column staff_role_id uuid,
  add constraint invites_staff_role_fk foreign key (club_id, staff_role_id)
    references public.staff_roles (club_id, id) on delete set null (staff_role_id);

-- ---------------------------------------------------------------------------
-- Who sees what
-- ---------------------------------------------------------------------------

-- The parts of the playing idea. Kept in one place so checks and functions agree.
create or replace function public.playing_idea_parts()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['club_line', 'goals', 'finance', 'squad', 'game', 'physical'];
$$;

-- A row means: members with this staff role may read this part.
create table public.visibility_rules (
  club_id uuid not null references public.clubs (id) on delete cascade,
  part text not null check (part = any (public.playing_idea_parts())),
  staff_role_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (club_id, part, staff_role_id),
  foreign key (club_id, staff_role_id) references public.staff_roles (club_id, id) on delete cascade
);

-- Per part: may the author keep single answers to higher levels only?
create table public.visibility_parts (
  club_id uuid not null references public.clubs (id) on delete cascade,
  part text not null check (part = any (public.playing_idea_parts())),
  author_may_restrict boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (club_id, part)
);

-- ---------------------------------------------------------------------------
-- The playing idea
-- ---------------------------------------------------------------------------

-- One answer per question and team. Questions live in code
-- (lib/playing-idea/questions.ts); the key starts with its part, e.g.
-- 'game.build_up'. Roles per position are 'game.role.<slot>' (lib/playing-idea/formations.ts).
create table public.playing_idea_answers (
  team_id uuid not null references public.teams (id) on delete cascade,
  question_key text not null check (question_key ~ '^[a-z_]+\.[a-z0-9_.]+$' and length(question_key) <= 80),
  part text not null check (part = any (public.playing_idea_parts())),
  value text not null check (length(value) between 1 and 2000),
  author_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- null = as the matrix says; 1 = board only; 2 = board and level 2.
  max_level smallint check (max_level in (1, 2)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (team_id, question_key),
  check (split_part(question_key, '.', 1) = part)
);

-- Free-text goals and notes, e.g. the board's "Topp 3 2027".
create table public.playing_idea_notes (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  part text not null check (part = any (public.playing_idea_parts())),
  body text not null check (length(trim(body)) between 1 and 500),
  author_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  max_level smallint check (max_level in (1, 2)),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index playing_idea_notes_team_id_idx on public.playing_idea_notes (team_id);

-- The requirement profile (kravprofil): which attributes matter on each
-- position group, built from the playing idea and adjustable. No row = not
-- assessed on that position. 3 = Viktigt, 2 = Bra att ha.
create table public.position_profiles (
  team_id uuid not null references public.teams (id) on delete cascade,
  position_group text not null check (position_group in ('GK', 'CB', 'FB', 'CM', 'W', 'ST')),
  attribute_key text not null check (attribute_key ~ '^[a-z_]+$' and length(attribute_key) <= 40),
  importance smallint not null check (importance in (2, 3)),
  updated_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (team_id, position_group, attribute_key)
);

do $$
declare
  t text;
begin
  foreach t in array array[
    'staff_roles', 'visibility_rules', 'visibility_parts', 'playing_idea_answers',
    'playing_idea_notes', 'position_profiles'
  ] loop
    execute format(
      'create trigger set_updated_at before update on public.%I
         for each row execute function public.set_updated_at()', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Access helpers
-- ---------------------------------------------------------------------------

-- The signed-in member's staff role in a club (no row when none).
create or replace function public.my_staff_role(p_club_id uuid)
returns table (id uuid, level smallint, area text)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.level, r.area
  from public.club_members m
  join public.staff_roles r on r.id = m.staff_role_id
  where m.club_id = p_club_id and m.user_id = auth.uid();
$$;

-- Which staff areas write which part.
create or replace function public.part_writer_areas(p_part text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select case p_part
    when 'club_line' then array['board']
    when 'goals' then array['board']
    when 'finance' then array['board']
    when 'squad' then array['sporting']
    when 'game' then array['coaching', 'goalkeeping']
    when 'physical' then array['fitness', 'coaching']
    else array[]::text[]
  end;
$$;

create or replace function public.can_write_part(p_club_id uuid, p_part text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.my_staff_role(p_club_id) r
    where r.area = any (public.part_writer_areas(p_part))
  );
$$;

-- The goalkeeper coach answers only the goalkeeper's questions of the game.
create or replace function public.can_write_answer(p_club_id uuid, p_question_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.my_staff_role(p_club_id) r
    where r.area = any (public.part_writer_areas(split_part(p_question_key, '.', 1)))
      and (
        r.area <> 'goalkeeping'
        or p_question_key like 'game.gk\_%'
        or p_question_key = 'game.role.gk'
      )
  );
$$;

-- May the signed-in member read an answer of this part, kept to max_level?
-- Writers of a part always read it; everyone else needs a rule for their role,
-- and a level at or above max_level (1 is the highest).
create or replace function public.can_read_part(p_club_id uuid, p_part text, p_max_level smallint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.my_staff_role(p_club_id) r
    where (p_max_level is null or r.level <= p_max_level)
      and (
        r.area = any (public.part_writer_areas(p_part))
        or exists (
          select 1 from public.visibility_rules v
          where v.club_id = p_club_id and v.part = p_part and v.staff_role_id = r.id
        )
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- Defaults for a club: built-in roles and the default matrix
-- ---------------------------------------------------------------------------

create or replace function public.seed_staff_roles(p_club_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.staff_roles (club_id, key, name, level, area, sort_order)
  values
    (p_club_id, 'board', 'Styrelse / ägare', 1, 'board', 1),
    (p_club_id, 'sporting_director', 'Sportchef', 2, 'sporting', 2),
    (p_club_id, 'scout', 'Scout', 2, 'scouting', 3),
    (p_club_id, 'head_coach', 'Huvudtränare', 3, 'coaching', 4),
    (p_club_id, 'assistant_coach', 'Assisterande tränare', 3, 'coaching', 5),
    (p_club_id, 'goalkeeper_coach', 'Målvaktstränare', 3, 'goalkeeping', 6),
    (p_club_id, 'fitness_coach', 'Fystränare', 3, 'fitness', 7),
    (p_club_id, 'analyst', 'Analytiker', 3, 'analysis', 8),
    (p_club_id, 'medical', 'Medicinskt ansvarig', 3, 'medical', 9)
  on conflict (club_id, key) do nothing;

  insert into public.visibility_rules (club_id, part, staff_role_id)
  select p_club_id, d.part, r.id
  from (
    values
      ('club_line', array['board', 'sporting_director', 'head_coach', 'assistant_coach']),
      ('goals', array['board', 'sporting_director']),
      ('finance', array['board']),
      ('squad', array['board', 'sporting_director', 'scout', 'head_coach', 'assistant_coach']),
      ('game', array[
        'board', 'sporting_director', 'scout', 'head_coach', 'assistant_coach', 'goalkeeper_coach',
        'fitness_coach', 'analyst'
      ]),
      ('physical', array['board', 'sporting_director', 'head_coach', 'assistant_coach', 'fitness_coach', 'analyst'])
  ) as d (part, keys)
  join public.staff_roles r on r.club_id = p_club_id and r.key = any (d.keys)
  on conflict do nothing;

  insert into public.visibility_parts (club_id, part, author_may_restrict)
  select p_club_id, p, p not in ('game', 'finance')
  from unnest(public.playing_idea_parts()) as p
  on conflict do nothing;
end;
$$;

create or replace function public.handle_new_club_staff_roles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.seed_staff_roles(new.id);
  -- The creator (added by on_club_created) starts as head coach.
  update public.club_members m
  set staff_role_id = (select r.id from public.staff_roles r where r.club_id = new.id and r.key = 'head_coach')
  where m.club_id = new.id and m.staff_role_id is null;
  return new;
end;
$$;

-- Runs after on_club_created (triggers fire in name order).
create trigger on_club_created_staff_roles
  after insert on public.clubs
  for each row execute function public.handle_new_club_staff_roles();

-- A member added without a staff role (older invites, the demo seed) starts
-- as head coach, which reads what every leader read before roles existed.
create or replace function public.default_member_staff_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.staff_role_id is null and tg_op = 'INSERT' then
    select r.id into new.staff_role_id
    from public.staff_roles r
    where r.club_id = new.club_id and r.key = 'head_coach';
  end if;
  return new;
end;
$$;

create trigger club_members_default_staff_role
  before insert on public.club_members
  for each row execute function public.default_member_staff_role();

-- Existing clubs and members.
do $$
declare
  c record;
begin
  for c in select id from public.clubs loop
    perform public.seed_staff_roles(c.id);
  end loop;
end;
$$;

update public.club_members m
set staff_role_id = r.id
from public.staff_roles r
where r.club_id = m.club_id and r.key = 'head_coach' and m.staff_role_id is null;

-- ---------------------------------------------------------------------------
-- accept_invite: the member gets the invite's staff role too.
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

  -- Never downgrade an existing admin through an invite. An existing member
  -- keeps their staff role unless the invite names one.
  insert into public.club_members (club_id, user_id, role, invited_by, staff_role_id)
  values (v_invite.club_id, auth.uid(), v_invite.role, v_invite.created_by, v_invite.staff_role_id)
  on conflict (club_id, user_id) do update
    set role = case
      when public.club_members.role = 'admin' then 'admin'
      else excluded.role
    end,
    staff_role_id = coalesce(excluded.staff_role_id, public.club_members.staff_role_id);

  return v_invite.club_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Integrity: who may set what on an answer
-- ---------------------------------------------------------------------------

-- The author is always the one saving; an answer may be kept only to levels
-- at or above the author's own (they must still read it), and only where the
-- part allows it.
create or replace function public.validate_playing_idea_entry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_club_id uuid := public.team_club_id(new.team_id);
  v_level smallint;
  v_may_restrict boolean;
begin
  if auth.uid() is null then
    return new; -- migrations and the demo seed
  end if;
  new.author_id := auth.uid();
  if new.max_level is not null then
    select r.level into v_level from public.my_staff_role(v_club_id) r;
    select p.author_may_restrict into v_may_restrict
    from public.visibility_parts p
    where p.club_id = v_club_id and p.part = new.part;
    if not coalesce(v_may_restrict, false) then
      raise exception 'This part cannot be hidden further';
    end if;
    if v_level is null or new.max_level < v_level then
      raise exception 'An answer cannot be hidden from its own author';
    end if;
  end if;
  return new;
end;
$$;

create trigger playing_idea_answers_validate
  before insert or update on public.playing_idea_answers
  for each row execute function public.validate_playing_idea_entry();
create trigger playing_idea_notes_validate
  before insert or update on public.playing_idea_notes
  for each row execute function public.validate_playing_idea_entry();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.staff_roles enable row level security;
alter table public.visibility_rules enable row level security;
alter table public.visibility_parts enable row level security;
alter table public.playing_idea_answers enable row level security;
alter table public.playing_idea_notes enable row level security;
alter table public.position_profiles enable row level security;

-- Roles and the matrix itself say nothing secret: members read, admins write.
-- Built-in roles can be renamed but not removed.
create policy staff_roles_select on public.staff_roles for select to authenticated
  using (public.is_club_member(club_id));
create policy staff_roles_insert on public.staff_roles for insert to authenticated
  with check (public.is_club_admin(club_id) and key is null);
create policy staff_roles_update on public.staff_roles for update to authenticated
  using (public.is_club_admin(club_id)) with check (public.is_club_admin(club_id));
create policy staff_roles_delete on public.staff_roles for delete to authenticated
  using (public.is_club_admin(club_id) and key is null);

create policy visibility_rules_select on public.visibility_rules for select to authenticated
  using (public.is_club_member(club_id));
create policy visibility_rules_write on public.visibility_rules for all to authenticated
  using (public.is_club_admin(club_id)) with check (public.is_club_admin(club_id));

create policy visibility_parts_select on public.visibility_parts for select to authenticated
  using (public.is_club_member(club_id));
create policy visibility_parts_write on public.visibility_parts for all to authenticated
  using (public.is_club_admin(club_id)) with check (public.is_club_admin(club_id));

-- Answers and notes: read as the matrix and max_level allow, write as the
-- staff area allows. Admin rights do not open anything here.
create policy playing_idea_answers_select on public.playing_idea_answers for select to authenticated
  using (
    author_id = auth.uid() and public.is_club_member(public.team_club_id(team_id))
    or public.can_read_part(public.team_club_id(team_id), part, max_level)
  );
create policy playing_idea_answers_insert on public.playing_idea_answers for insert to authenticated
  with check (public.can_write_answer(public.team_club_id(team_id), question_key));
create policy playing_idea_answers_update on public.playing_idea_answers for update to authenticated
  using (
    public.can_write_answer(public.team_club_id(team_id), question_key)
    and public.can_read_part(public.team_club_id(team_id), part, max_level)
  )
  with check (public.can_write_answer(public.team_club_id(team_id), question_key));
create policy playing_idea_answers_delete on public.playing_idea_answers for delete to authenticated
  using (
    public.can_write_answer(public.team_club_id(team_id), question_key)
    and public.can_read_part(public.team_club_id(team_id), part, max_level)
  );

create policy playing_idea_notes_select on public.playing_idea_notes for select to authenticated
  using (
    author_id = auth.uid() and public.is_club_member(public.team_club_id(team_id))
    or public.can_read_part(public.team_club_id(team_id), part, max_level)
  );
create policy playing_idea_notes_insert on public.playing_idea_notes for insert to authenticated
  with check (public.can_write_part(public.team_club_id(team_id), part));
create policy playing_idea_notes_update on public.playing_idea_notes for update to authenticated
  using (
    public.can_write_part(public.team_club_id(team_id), part)
    and public.can_read_part(public.team_club_id(team_id), part, max_level)
  )
  with check (public.can_write_part(public.team_club_id(team_id), part));
create policy playing_idea_notes_delete on public.playing_idea_notes for delete to authenticated
  using (
    public.can_write_part(public.team_club_id(team_id), part)
    and public.can_read_part(public.team_club_id(team_id), part, max_level)
  );

-- The requirement profile steers every assessment, so all members read it.
-- Coaches and admins change it.
create policy position_profiles_select on public.position_profiles for select to authenticated
  using (public.is_club_member(public.team_club_id(team_id)));
create policy position_profiles_write on public.position_profiles for all to authenticated
  using (
    public.is_club_admin(public.team_club_id(team_id))
    or public.can_write_part(public.team_club_id(team_id), 'game')
  )
  with check (
    public.is_club_admin(public.team_club_id(team_id))
    or public.can_write_part(public.team_club_id(team_id), 'game')
  );

-- ---------------------------------------------------------------------------
-- save_position_profile: replaces the team's requirement profile in one go.
-- p_rows: [{"position_group": "CB", "attribute_key": "heading", "importance": 3}, …]
-- ---------------------------------------------------------------------------

create or replace function public.save_position_profile(p_team_id uuid, p_rows jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if not (
    public.is_club_admin(public.team_club_id(p_team_id))
    or public.can_write_part(public.team_club_id(p_team_id), 'game')
  ) then
    raise exception 'Only coaches and admins can change the requirement profile';
  end if;
  delete from public.position_profiles pp where pp.team_id = p_team_id;
  insert into public.position_profiles (team_id, position_group, attribute_key, importance)
  select p_team_id, r ->> 'position_group', r ->> 'attribute_key', (r ->> 'importance')::smallint
  from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) as r;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke all on
  public.staff_roles, public.visibility_rules, public.visibility_parts,
  public.playing_idea_answers, public.playing_idea_notes, public.position_profiles
  from anon;
grant select, insert, update, delete on
  public.staff_roles, public.visibility_rules, public.visibility_parts,
  public.playing_idea_answers, public.playing_idea_notes, public.position_profiles
  to authenticated;

revoke execute on function
  public.my_staff_role(uuid),
  public.can_write_part(uuid, text),
  public.can_write_answer(uuid, text),
  public.can_read_part(uuid, text, smallint),
  public.save_position_profile(uuid, jsonb),
  public.seed_staff_roles(uuid)
from public, anon;
grant execute on function
  public.my_staff_role(uuid),
  public.can_write_part(uuid, text),
  public.can_write_answer(uuid, text),
  public.can_read_part(uuid, text, smallint),
  public.save_position_profile(uuid, jsonb)
to authenticated;
