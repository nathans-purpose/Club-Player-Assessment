-- ---------------------------------------------------------------------------
-- Personal: the club's staff in one list, for the board (TJ, 2026-12-24).
--
-- Everyone with an account and a staff role shows by themselves, with their
-- name and role. The board adds what the app does not know: since when the
-- person has been in the club, their commission ("Ordförande", "Materialare"),
-- whether they are a volunteer, paid a fee or employed, and how much. People
-- without an account (common in a small club) are added by hand with a name.
--
--   club_staff      one row per person: a member (user_id) or a hand-added
--                   name. Read by the board and the roles the club lets read
--                   Styrelse ('read_board'); written by the board only.
--   club_staff_pay  the pay, in a table of its own so that only the board
--                   ever reads it: not readers of Styrelse, not an admin
--                   outside the board, not the Ekonom.
--
-- No addresses, phone numbers, personal identity numbers or health details:
-- a person's address is shown only to themselves, and the club's payroll
-- stays in its own bookkeeping.
-- ---------------------------------------------------------------------------

create table public.club_staff (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  -- A member of the club. Their name and role come from their account and
  -- membership; when the account is deleted, so is this row.
  user_id uuid references auth.users (id) on delete cascade,
  -- Hand-added people only: their name and their role in the club.
  name text check (length(trim(name)) between 1 and 80),
  staff_role_id uuid references public.staff_roles (id) on delete set null,
  -- The commission in words, e.g. "Ordförande", "Kassör", "Materialare".
  title text check (length(trim(title)) between 1 and 60),
  started_on date,
  -- Set when the person has left; they move to "Tidigare".
  ended_on date,
  engagement text check (engagement in ('volunteer', 'fee', 'employed')),
  -- How much, in the club's own words: "50 %", "6 h i veckan".
  extent text check (length(extent) <= 40),
  contract_until date,
  note text check (length(note) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (club_id, user_id),
  check (user_id is not null or name is not null)
);
create index club_staff_club_idx on public.club_staff (club_id);
create index club_staff_user_idx on public.club_staff (user_id);
create index club_staff_role_idx on public.club_staff (staff_role_id);

create table public.club_staff_pay (
  staff_id uuid primary key references public.club_staff (id) on delete cascade,
  club_id uuid not null references public.clubs (id) on delete cascade,
  -- Whole kronor before tax, per period.
  amount bigint not null check (amount between 0 and 100000000),
  period text not null default 'month' check (period in ('month', 'year', 'hour', 'match')),
  note text check (length(note) <= 120),
  updated_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index club_staff_pay_club_idx on public.club_staff_pay (club_id);

-- A member must belong to the club; a role must be the club's own.
create or replace function public.validate_club_staff()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.user_id is not null
     and not exists (select 1 from public.club_members m where m.club_id = new.club_id and m.user_id = new.user_id) then
    raise exception 'Not a member of the club';
  end if;
  if new.staff_role_id is not null
     and not exists (select 1 from public.staff_roles r where r.id = new.staff_role_id and r.club_id = new.club_id) then
    raise exception 'Role belongs to another club';
  end if;
  -- A member's name and role live on their account and membership.
  if new.user_id is not null then
    new.name := null;
    new.staff_role_id := null;
  end if;
  if new.ended_on is not null and new.started_on is not null and new.ended_on < new.started_on then
    raise exception 'Ended before started';
  end if;
  return new;
end;
$$;

create trigger validate_club_staff
  before insert or update on public.club_staff
  for each row execute function public.validate_club_staff();

-- The pay row belongs to the same club as the person.
create or replace function public.validate_club_staff_pay()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.club_staff s where s.id = new.staff_id and s.club_id = new.club_id) then
    raise exception 'Staff belongs to another club';
  end if;
  return new;
end;
$$;

create trigger validate_club_staff_pay
  before insert or update on public.club_staff_pay
  for each row execute function public.validate_club_staff_pay();


-- Someone who leaves the club stays in the list as a former member of staff,
-- under the name they had, so the club keeps its history.
create or replace function public.keep_former_staff()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.club_staff s
  set user_id = null,
      name = coalesce(nullif(trim(p.full_name), ''), 'Tidigare ledare'),
      staff_role_id = old.staff_role_id,
      ended_on = coalesce(s.ended_on, current_date)
  from (select old.user_id as id) u
  left join public.profiles p on p.id = u.id
  where s.club_id = old.club_id and s.user_id = old.user_id
    -- Not when the whole club is being deleted.
    and exists (select 1 from public.clubs c where c.id = old.club_id);
  return old;
end;
$$;

create trigger keep_former_staff
  after delete on public.club_members
  for each row execute function public.keep_former_staff();

do $$
declare
  t text;
begin
  foreach t in array array['club_staff', 'club_staff_pay'] loop
    execute format(
      'create trigger set_updated_at before update on public.%I
         for each row execute function public.set_updated_at()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end;
$$;

create policy club_staff_select on public.club_staff for select to authenticated
  using (public.can_read_board(club_id));
create policy club_staff_write on public.club_staff for all to authenticated
  using (public.is_board(club_id)) with check (public.is_board(club_id));

create policy club_staff_pay_all on public.club_staff_pay for all to authenticated
  using (public.is_board(club_id)) with check (public.is_board(club_id));

revoke execute on function public.validate_club_staff() from public, anon;
revoke execute on function public.validate_club_staff_pay() from public, anon;
revoke execute on function public.keep_former_staff() from public, anon;
