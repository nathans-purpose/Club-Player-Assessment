-- ---------------------------------------------------------------------------
-- Styrelse: the board's own part of the app (TJ, 2026-12-23).
--
--   Möten    meetings with an agenda; notes and decisions per item; the
--            minutes are printed to a plain PDF (no signing).
--   Beslut   every decision with who does it, by when and how far it is.
--   Årshjul  what comes back every year (annual meeting, budget, grants).
--   Ekonomi  budget against actual, row by row, filled in by hand.
--
-- Only the board (staff area 'board') reads and writes it. The club's admins
-- may let other roles read it, e.g. the sporting director (club_permissions
-- 'read_board'); those readers never see lines marked board-only, nor the
-- finances. Being admin alone gives no access, like the board's hidden goals
-- in the playing idea. Nothing here holds personal numbers, wages or member
-- data: membership and bookkeeping stay in the club's own systems.
-- ---------------------------------------------------------------------------

alter table public.club_permissions drop constraint club_permissions_permission_check;
alter table public.club_permissions
  add constraint club_permissions_permission_check check (permission in ('confirm_squad', 'start_season', 'read_board'));

create or replace function public.is_board(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_staff_area(p_club_id, array['board']);
$$;

create or replace function public.can_read_board(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_board(p_club_id)
    or exists (
      select 1
      from public.my_staff_role(p_club_id) r
      join public.club_permissions p
        on p.club_id = p_club_id and p.permission = 'read_board' and p.staff_role_id = r.id
    );
$$;

-- A row a reader may see: everything for the board, the rest unless it is board-only.
create or replace function public.can_read_board_row(p_club_id uuid, p_board_only boolean)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_board(p_club_id) or (not p_board_only and public.can_read_board(p_club_id));
$$;

-- ---------------------------------------------------------------------------
-- Meetings and their agenda
-- ---------------------------------------------------------------------------

create table public.board_meetings (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  title text not null default 'Styrelsemöte' check (length(trim(title)) between 1 and 80),
  held_on date not null,
  starts_at time,
  place text check (length(place) <= 80),
  -- Plain names, comma separated: not everyone on a board uses the app.
  attendees text check (length(attendees) <= 400),
  absent text check (length(absent) <= 400),
  adjusters text check (length(adjusters) <= 160),
  -- The minutes are written up and ready to share.
  minutes_done boolean not null default false,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index board_meetings_club_idx on public.board_meetings (club_id, held_on);

create table public.board_agenda_items (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.board_meetings (id) on delete cascade,
  position smallint not null default 0,
  title text not null check (length(trim(title)) between 1 and 120),
  notes text check (length(notes) <= 4000),
  board_only boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index board_agenda_items_meeting_idx on public.board_agenda_items (meeting_id, position);

create or replace function public.board_meeting_club_id(p_meeting_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select club_id from public.board_meetings where id = p_meeting_id;
$$;

-- ---------------------------------------------------------------------------
-- Decisions
-- ---------------------------------------------------------------------------

create table public.board_decisions (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  meeting_id uuid references public.board_meetings (id) on delete set null,
  agenda_item_id uuid references public.board_agenda_items (id) on delete set null,
  text text not null check (length(trim(text)) between 1 and 300),
  -- A member of the club; their name shows, never their address.
  owner_id uuid references auth.users (id) on delete set null,
  due_on date,
  status text not null default 'not_started' check (status in ('not_started', 'in_progress', 'done')),
  done_on date,
  -- What in the sporting side it follows up, shown as a link.
  linked_to text check (linked_to in ('goals', 'club_line', 'recruitment', 'finance')),
  board_only boolean not null default false,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index board_decisions_club_idx on public.board_decisions (club_id, status, due_on);
create index board_decisions_meeting_idx on public.board_decisions (meeting_id);
create index board_decisions_item_idx on public.board_decisions (agenda_item_id);
create index board_decisions_owner_idx on public.board_decisions (owner_id);

-- The owner must belong to the club, and the meeting and item to this club.
create or replace function public.validate_board_decision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.owner_id is not null
     and not exists (select 1 from public.club_members m where m.club_id = new.club_id and m.user_id = new.owner_id) then
    raise exception 'Owner is not a member of the club';
  end if;
  if new.meeting_id is not null and public.board_meeting_club_id(new.meeting_id) is distinct from new.club_id then
    raise exception 'Meeting belongs to another club';
  end if;
  if new.agenda_item_id is not null and not exists (
    select 1 from public.board_agenda_items i
    where i.id = new.agenda_item_id and i.meeting_id is not distinct from new.meeting_id
  ) then
    raise exception 'Agenda item belongs to another meeting';
  end if;
  if new.status = 'done' and new.done_on is null then
    new.done_on := current_date;
  elsif new.status <> 'done' then
    new.done_on := null;
  end if;
  return new;
end;
$$;

create trigger validate_board_decision
  before insert or update on public.board_decisions
  for each row execute function public.validate_board_decision();

-- The person a decision is given to may move it along, even when they are a
-- reader and not on the board.
create or replace function public.set_board_decision_status(p_decision_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_decision public.board_decisions%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if p_status not in ('not_started', 'in_progress', 'done') then
    raise exception 'Unknown status';
  end if;
  select * into v_decision from public.board_decisions where id = p_decision_id;
  if v_decision.id is null
     or not (
       public.is_board(v_decision.club_id)
       or (v_decision.owner_id = auth.uid() and public.can_read_board_row(v_decision.club_id, v_decision.board_only))
     ) then
    raise exception 'Not allowed';
  end if;
  update public.board_decisions set status = p_status where id = p_decision_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Årshjul: what comes back every year. Meetings, decisions' due dates and the
-- season's dates are shown beside these without being stored again.
-- ---------------------------------------------------------------------------

create table public.board_calendar_items (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 80),
  month smallint not null check (month between 1 and 12),
  -- Null when only the month matters.
  day smallint check (day between 1 and 31),
  kind text not null default 'board' check (kind in ('board', 'finance')),
  note text check (length(note) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index board_calendar_items_club_idx on public.board_calendar_items (club_id, month, day);

-- ---------------------------------------------------------------------------
-- Ekonomi: budget against actual per row and year. Board only, also when
-- others may read the rest.
-- ---------------------------------------------------------------------------

create table public.board_budget_lines (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  year smallint not null check (year between 2000 and 2100),
  kind text not null check (kind in ('income', 'expense')),
  name text not null check (length(trim(name)) between 1 and 60),
  -- Whole kronor.
  budget bigint not null default 0 check (budget between 0 and 1000000000),
  actual bigint check (actual between 0 and 1000000000),
  position smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index board_budget_lines_club_year_idx on public.board_budget_lines (club_id, year, kind, position);

create table public.board_budget_years (
  club_id uuid not null references public.clubs (id) on delete cascade,
  year smallint not null check (year between 2000 and 2100),
  -- The actual figures are counted up to and including this month (1–12).
  actual_through smallint check (actual_through between 1 and 12),
  updated_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (club_id, year)
);

-- ---------------------------------------------------------------------------
-- updated_at, row level security, grants
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['board_meetings', 'board_agenda_items', 'board_decisions', 'board_calendar_items', 'board_budget_lines', 'board_budget_years'] loop
    execute format(
      'create trigger set_updated_at before update on public.%I
         for each row execute function public.set_updated_at()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end;
$$;

create policy board_meetings_select on public.board_meetings for select to authenticated
  using (public.can_read_board(club_id));
create policy board_meetings_write on public.board_meetings for all to authenticated
  using (public.is_board(club_id)) with check (public.is_board(club_id));

create policy board_agenda_items_select on public.board_agenda_items for select to authenticated
  using (public.can_read_board_row(public.board_meeting_club_id(meeting_id), board_only));
create policy board_agenda_items_write on public.board_agenda_items for all to authenticated
  using (public.is_board(public.board_meeting_club_id(meeting_id)))
  with check (public.is_board(public.board_meeting_club_id(meeting_id)));

create policy board_decisions_select on public.board_decisions for select to authenticated
  using (public.can_read_board_row(club_id, board_only));
create policy board_decisions_write on public.board_decisions for all to authenticated
  using (public.is_board(club_id)) with check (public.is_board(club_id));

create policy board_calendar_items_select on public.board_calendar_items for select to authenticated
  using (public.can_read_board_row(club_id, kind = 'finance'));
create policy board_calendar_items_write on public.board_calendar_items for all to authenticated
  using (public.is_board(club_id)) with check (public.is_board(club_id));

create policy board_budget_lines_all on public.board_budget_lines for all to authenticated
  using (public.is_board(club_id)) with check (public.is_board(club_id));
create policy board_budget_years_all on public.board_budget_years for all to authenticated
  using (public.is_board(club_id)) with check (public.is_board(club_id));

revoke execute on function public.is_board(uuid) from public, anon;
revoke execute on function public.can_read_board(uuid) from public, anon;
revoke execute on function public.can_read_board_row(uuid, boolean) from public, anon;
revoke execute on function public.board_meeting_club_id(uuid) from public, anon;
revoke execute on function public.set_board_decision_status(uuid, text) from public, anon;
revoke execute on function public.validate_board_decision() from public, anon;
grant execute on function public.is_board(uuid) to authenticated;
grant execute on function public.can_read_board(uuid) to authenticated;
grant execute on function public.can_read_board_row(uuid, boolean) to authenticated;
grant execute on function public.board_meeting_club_id(uuid) to authenticated;
grant execute on function public.set_board_decision_status(uuid, text) to authenticated;
