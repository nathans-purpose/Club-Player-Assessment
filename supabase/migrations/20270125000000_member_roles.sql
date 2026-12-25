-- ---------------------------------------------------------------------------
-- More than one role per person (TJ, 2026-12-25).
--
-- In a small club one person is often several things at once: board member
-- and head coach, sporting director and scout, Ekonom and marketing. A member
-- keeps one main role (club_members.staff_role_id), which decides how Hem is
-- laid out and is shown first with the name, and may hold any number of
-- further roles here.
--
-- Rights are the sum of all roles: every check goes through my_staff_role(),
-- which now returns one row per role, and every check asks whether ANY of the
-- rows allows it. Nothing else changes: admin is still a permission and not a
-- role, so an admin outside the board still reads none of the board's hidden
-- answers.
-- ---------------------------------------------------------------------------

create table public.club_member_roles (
  club_id uuid not null,
  user_id uuid not null,
  staff_role_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (club_id, user_id, staff_role_id),
  -- Leaving the club takes the roles with it; a removed role goes from everyone.
  foreign key (club_id, user_id) references public.club_members (club_id, user_id) on delete cascade,
  foreign key (club_id, staff_role_id) references public.staff_roles (club_id, id) on delete cascade
);
create index club_member_roles_role_idx on public.club_member_roles (staff_role_id);
create index club_member_roles_user_idx on public.club_member_roles (user_id);

-- The main role is not stored twice: adding it as a further role does nothing.
create or replace function public.skip_main_member_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.club_members m
    where m.club_id = new.club_id and m.user_id = new.user_id and m.staff_role_id = new.staff_role_id
  ) then
    return null;
  end if;
  return new;
end;
$$;

create trigger club_member_roles_skip_main
  before insert on public.club_member_roles
  for each row execute function public.skip_main_member_role();

-- A further role that becomes the main role leaves the list of further roles.
create or replace function public.drop_extra_role_now_main()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.staff_role_id is not null then
    delete from public.club_member_roles r
    where r.club_id = new.club_id and r.user_id = new.user_id and r.staff_role_id = new.staff_role_id;
  end if;
  return new;
end;
$$;

create trigger club_members_drop_extra_role
  after insert or update of staff_role_id on public.club_members
  for each row execute function public.drop_extra_role_now_main();

alter table public.club_member_roles enable row level security;

-- Everyone in the club sees who has which roles, like club_members; only admins hand them out.
create policy club_member_roles_select on public.club_member_roles for select to authenticated
  using (public.is_club_member(club_id));
create policy club_member_roles_insert on public.club_member_roles for insert to authenticated
  with check (public.is_club_admin(club_id));
create policy club_member_roles_delete on public.club_member_roles for delete to authenticated
  using (public.is_club_admin(club_id));

grant select, insert, delete on public.club_member_roles to authenticated;


-- ---------------------------------------------------------------------------
-- Every role a person holds counts
-- ---------------------------------------------------------------------------

-- Every staff role a member holds in a club: the main role and the further ones.
create or replace function public.member_staff_role_ids(p_club_id uuid, p_user_id uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.staff_role_id from public.club_members m
  where m.club_id = p_club_id and m.user_id = p_user_id and m.staff_role_id is not null
  union
  select r.staff_role_id from public.club_member_roles r
  where r.club_id = p_club_id and r.user_id = p_user_id;
$$;

-- The signed-in member's staff roles in a club, one row per role (none when they have none).
create or replace function public.my_staff_role(p_club_id uuid)
returns table (id uuid, level smallint, area text)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.level, r.area
  from public.staff_roles r
  where r.club_id = p_club_id
    and r.id in (select public.member_staff_role_ids(p_club_id, auth.uid()));
$$;

-- Does anyone in the club hold a role that writes this part, as main or further role?
create or replace function public.part_has_holder(p_club_id uuid, p_part text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.club_members m
    where m.club_id = p_club_id
      and m.staff_role_id is not null
      and public.role_writes_part(m.staff_role_id, p_part)
  )
  or exists (
    select 1
    from public.club_member_roles r
    where r.club_id = p_club_id
      and public.role_writes_part(r.staff_role_id, p_part)
  );
$$;

-- An answer may be kept to the author's highest level (1 is the highest) of all their roles.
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
    select min(r.level) into v_level from public.my_staff_role(v_club_id) r;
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

revoke execute on function public.member_staff_role_ids(uuid, uuid) from public, anon;
grant execute on function public.member_staff_role_ids(uuid, uuid) to authenticated;
revoke execute on function public.skip_main_member_role(), public.drop_extra_role_now_main() from public, anon, authenticated;
