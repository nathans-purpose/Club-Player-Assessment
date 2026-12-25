-- ---------------------------------------------------------------------------
-- Organisation chart in Personal (TJ, 2026-12-25).
--
-- The board builds the club's structure as a tree of groups: Styrelse at the
-- top, under it e.g. Sportsligt, under that A-laget and Rekrytering. Each
-- group can have a leader (the person card above the group) and members, all
-- taken from the club's people: members with an account (user_id) or people
-- the board added by hand in Personal (staff_id).
--
-- This is the base for TJ's next step: letting people in certain groups or
-- roles do certain things. Nothing here grants any right yet.
--
--   club_org_units    the groups, a tree (parent_id) within one club, each
--                     optionally under one person of the group above.
--   club_org_members  who sits in which group, and who leads it.
--
-- Read like Personal (the board and the roles the club lets read Styrelse);
-- written by the board only.
-- ---------------------------------------------------------------------------

create table public.club_org_units (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  parent_id uuid references public.club_org_units (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index club_org_units_club_idx on public.club_org_units (club_id);
create index club_org_units_parent_idx on public.club_org_units (parent_id);

create table public.club_org_members (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  unit_id uuid not null references public.club_org_units (id) on delete cascade,
  user_id uuid references auth.users (id) on delete cascade,
  staff_id uuid references public.club_staff (id) on delete cascade,
  -- The group's leader is shown as the person card above the group.
  is_lead boolean not null default false,
  -- The person's task in this group, e.g. "Ordförande", "Ansvarig U19".
  title text check (length(trim(title)) between 1 and 60),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  check ((user_id is null) <> (staff_id is null)),
  unique (unit_id, user_id),
  unique (unit_id, staff_id)
);
create index club_org_members_club_idx on public.club_org_members (club_id);
create index club_org_members_unit_idx on public.club_org_members (unit_id);
create index club_org_members_user_idx on public.club_org_members (user_id);
create index club_org_members_staff_idx on public.club_org_members (staff_id);
-- One leader per group.
create unique index club_org_members_one_lead on public.club_org_members (unit_id) where is_lead;

-- A group can hang under one person in the group above, e.g. Ekonomi under the
-- board's CFO, so that person shows as responsible for that whole branch.
alter table public.club_org_units
  add column parent_member_id uuid references public.club_org_members (id) on delete set null;
create index club_org_units_parent_member_idx on public.club_org_units (parent_member_id);

-- A parent is in the same club, and a group is never placed under itself.
create or replace function public.validate_club_org_unit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.parent_id is not null then
    if not exists (select 1 from public.club_org_units u where u.id = new.parent_id and u.club_id = new.club_id) then
      raise exception 'Parent belongs to another club';
    end if;
    if tg_op = 'UPDATE' and exists (
      with recursive up as (
        select u.id, u.parent_id from public.club_org_units u where u.id = new.parent_id
        union all
        select u.id, u.parent_id from public.club_org_units u join up on u.id = up.parent_id
      )
      select 1 from up where up.id = new.id
    ) then
      raise exception 'A group cannot be placed under itself';
    end if;
  end if;
  if new.parent_member_id is not null
     and not exists (select 1 from public.club_org_members m where m.id = new.parent_member_id and m.unit_id = new.parent_id) then
    raise exception 'Responsible person is not in the group above';
  end if;
  return new;
end;
$$;

create trigger validate_club_org_unit
  before insert or update on public.club_org_units
  for each row execute function public.validate_club_org_unit();

-- The group, the member and the hand-added person all belong to the club.
create or replace function public.validate_club_org_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.club_org_units u where u.id = new.unit_id and u.club_id = new.club_id) then
    raise exception 'Group belongs to another club';
  end if;
  if new.user_id is not null
     and not exists (select 1 from public.club_members m where m.club_id = new.club_id and m.user_id = new.user_id) then
    raise exception 'Not a member of the club';
  end if;
  if new.staff_id is not null
     and not exists (select 1 from public.club_staff s where s.id = new.staff_id and s.club_id = new.club_id and s.user_id is null) then
    raise exception 'Person belongs to another club';
  end if;
  return new;
end;
$$;

create trigger validate_club_org_member
  before insert or update on public.club_org_members
  for each row execute function public.validate_club_org_member();

-- Someone who leaves the club leaves its chart too.
create or replace function public.leave_club_org()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.club_org_members o where o.club_id = old.club_id and o.user_id = old.user_id;
  return old;
end;
$$;

create trigger leave_club_org
  after delete on public.club_members
  for each row execute function public.leave_club_org();

create trigger set_updated_at before update on public.club_org_units
  for each row execute function public.set_updated_at();

do $$
declare
  t text;
begin
  foreach t in array array['club_org_units', 'club_org_members'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end;
$$;

create policy club_org_units_select on public.club_org_units for select to authenticated
  using (public.can_read_board(club_id));
create policy club_org_units_write on public.club_org_units for all to authenticated
  using (public.is_board(club_id)) with check (public.is_board(club_id));

create policy club_org_members_select on public.club_org_members for select to authenticated
  using (public.can_read_board(club_id));
create policy club_org_members_write on public.club_org_members for all to authenticated
  using (public.is_board(club_id)) with check (public.is_board(club_id));

revoke execute on function public.validate_club_org_unit() from public, anon;
revoke execute on function public.validate_club_org_member() from public, anon;
revoke execute on function public.leave_club_org() from public, anon;
