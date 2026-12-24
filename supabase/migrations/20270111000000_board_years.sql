-- ---------------------------------------------------------------------------
-- Styrelsens verksamhetsår (TJ, 2026-12-24).
--
-- Until now the board's part had no years: meetings and decisions were one
-- long list, and the year wheel was the same every year, so changing it for
-- next year changed it for this year too. Now:
--
--   * The board has a year of its own, apart from the team's season. It
--     starts in January unless the board picks another month
--     (clubs.board_year_start_month). A year is named by the calendar year
--     it starts in: 2027, or 2026/27 when it starts in, say, July.
--   * board_years lists the years the board has started. The newest one is
--     the current year. From a month before a new year begins, the board is
--     asked to start it with a review (start_board_year()): which open
--     decisions follow, which are done or dropped, the new year's wheel.
--     If nobody does, ensure_board_year() starts it by itself on its first
--     day and everything open follows along; the review can still be done.
--   * Every year-wheel item and decision belongs to a year. Decisions that
--     follow into a new year keep the year they were first taken in
--     (carried_from). Nothing is deleted; old years can still be read.
--   * board_goal_reviews keeps how the board's goals went each year, since
--     the goals themselves live on in Identitet and may be rewritten.
-- ---------------------------------------------------------------------------

alter table public.clubs
  add column board_year_start_month smallint not null default 1 check (board_year_start_month between 1 and 12);

-- The board year a date falls in, named by the calendar year it starts in.
create or replace function public.board_year_of(p_club_id uuid, p_date date)
returns smallint
language sql
stable
security definer
set search_path = ''
as $$
  select (extract(year from p_date)::int
          - case when extract(month from p_date)::int >= coalesce(c.board_year_start_month, 1) then 0 else 1 end)::smallint
  from public.clubs c
  where c.id = p_club_id;
$$;

create table public.board_years (
  club_id uuid not null references public.clubs (id) on delete cascade,
  year smallint not null check (year between 2000 and 2100),
  started_at timestamptz not null default now(),
  -- Null when the year started by itself on its first day.
  started_by uuid references auth.users (id) on delete set null,
  -- The board has gone through what follows from the year before.
  reviewed boolean not null default false,
  primary key (club_id, year)
);

alter table public.board_years enable row level security;
revoke all on public.board_years from anon;
grant select on public.board_years to authenticated;
-- Written only by the functions below.
create policy board_years_select on public.board_years for select to authenticated
  using (public.can_read_board(club_id));

-- ---------------------------------------------------------------------------
-- Year-wheel items and decisions get their year
-- ---------------------------------------------------------------------------

alter table public.board_calendar_items add column year smallint check (year between 2000 and 2100);
update public.board_calendar_items set year = public.board_year_of(club_id, current_date);
alter table public.board_calendar_items alter column year set not null;
drop index if exists public.board_calendar_items_club_idx;
create index board_calendar_items_club_idx on public.board_calendar_items (club_id, year, month, day);

alter table public.board_decisions
  add column year smallint check (year between 2000 and 2100),
  -- The year it was first taken in, when it has followed into later years.
  add column carried_from smallint check (carried_from between 2000 and 2100),
  -- Set when the board drops it at a year's review; it then stays in its year.
  add column dropped_on date;
update public.board_decisions d
set year = public.board_year_of(d.club_id, coalesce((select m.held_on from public.board_meetings m where m.id = d.meeting_id), d.created_at::date));
alter table public.board_decisions alter column year set not null;
create index board_decisions_club_year_idx on public.board_decisions (club_id, year);

-- Every club starts with the year it is in now, already gone through.
insert into public.board_years (club_id, year, reviewed)
select id, public.board_year_of(id, current_date), true from public.clubs
on conflict do nothing;

-- The year new rows belong to: the current board year, or the year of the
-- meeting when that is later. A decision taken at an old year's meeting
-- still lands in the current year, so nothing open is left behind.
create or replace function public.current_board_year(p_club_id uuid)
returns smallint
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(
    (select max(y.year) from public.board_years y where y.club_id = p_club_id),
    public.board_year_of(p_club_id, current_date)
  )::smallint;
$$;

create or replace function public.set_board_row_year()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meeting date;
begin
  if new.year is null then
    new.year := public.current_board_year(new.club_id);
    -- Read the meeting through jsonb: the wheel's rows have no meeting.
    if tg_table_name = 'board_decisions' then
      select held_on into v_meeting from public.board_meetings where id = (to_jsonb(new) ->> 'meeting_id')::uuid;
      if v_meeting is not null then
        new.year := greatest(new.year, public.board_year_of(new.club_id, v_meeting));
      end if;
    end if;
  end if;
  return new;
end;
$$;

create trigger set_board_row_year before insert on public.board_calendar_items
  for each row execute function public.set_board_row_year();
create trigger set_board_row_year before insert on public.board_decisions
  for each row execute function public.set_board_row_year();

-- ---------------------------------------------------------------------------
-- Goals: how each went, per year
-- ---------------------------------------------------------------------------

create table public.board_goal_reviews (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  year smallint not null check (year between 2000 and 2100),
  team_id uuid references public.teams (id) on delete set null,
  text text not null check (length(trim(text)) between 1 and 500),
  outcome text check (outcome in ('reached', 'partly', 'missed')),
  -- What the board did with it for the next year.
  next text not null check (next in ('keep', 'rewrite', 'end')),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index board_goal_reviews_club_idx on public.board_goal_reviews (club_id, year);

alter table public.board_goal_reviews enable row level security;
revoke all on public.board_goal_reviews from anon;
grant select, insert, update, delete on public.board_goal_reviews to authenticated;
-- The goals can be hidden from everyone but the board, so their review is too.
create policy board_goal_reviews_all on public.board_goal_reviews for all to authenticated
  using (public.is_board(club_id)) with check (public.is_board(club_id));

-- ---------------------------------------------------------------------------
-- Moving into a new year
-- ---------------------------------------------------------------------------

-- What follows by itself: the newest earlier year's wheel (unless the new
-- year has one) and every decision still open. Not callable from outside.
create or replace function public.carry_board_year(p_club_id uuid, p_to smallint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from smallint;
begin
  if not exists (select 1 from public.board_calendar_items where club_id = p_club_id and year = p_to) then
    select max(year) into v_from from public.board_calendar_items where club_id = p_club_id and year < p_to;
    if v_from is not null then
      insert into public.board_calendar_items (club_id, year, title, month, day, kind, note)
      select club_id, p_to, title, month, day, kind, note
      from public.board_calendar_items
      where club_id = p_club_id and year = v_from;
    end if;
  end if;
  update public.board_decisions
  set carried_from = coalesce(carried_from, year), year = p_to
  where club_id = p_club_id and year < p_to and status <> 'done' and dropped_on is null;
end;
$$;

-- The current board year, starting it by itself when its first day has come
-- and nobody has started it. Anyone who may read Styrelse can trigger it.
create or replace function public.ensure_board_year(p_club_id uuid)
returns smallint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now smallint;
  v_max smallint;
begin
  if not public.can_read_board(p_club_id) then
    return null;
  end if;
  v_now := public.board_year_of(p_club_id, current_date);
  select max(year) into v_max from public.board_years where club_id = p_club_id;
  if v_max is not null and v_max >= v_now then
    return v_max;
  end if;
  perform public.carry_board_year(p_club_id, v_now);
  -- A club's very first year has nothing to go through.
  insert into public.board_years (club_id, year, reviewed) values (p_club_id, v_now, v_max is null)
  on conflict do nothing;
  return v_now;
end;
$$;

-- The board's review of a new year. p_decisions: [{id, action: carry|done|drop,
-- due_on}] for the decisions it went through; anything open it left out
-- follows along. p_calendar: the new year's whole wheel [{title, month, day,
-- kind, note}]. May be done from a month before the year begins, or for the
-- current year while it has not been gone through.
create or replace function public.start_board_year(p_club_id uuid, p_year smallint, p_decisions jsonb, p_calendar jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current smallint;
  v_start smallint;
  v_first date;
  v_item jsonb;
  v_action text;
  v_due date;
begin
  if not public.is_board(p_club_id) then
    raise exception 'Not allowed';
  end if;
  v_current := public.ensure_board_year(p_club_id);
  select board_year_start_month into v_start from public.clubs where id = p_club_id;
  v_first := make_date(p_year, v_start, 1);
  if not (
    (p_year = v_current and not coalesce((select reviewed from public.board_years where club_id = p_club_id and year = p_year), false))
    or (p_year = v_current + 1 and current_date >= v_first - interval '1 month')
  ) then
    raise exception 'This year cannot be started now';
  end if;

  for v_item in select * from jsonb_array_elements(coalesce(p_decisions, '[]'::jsonb)) loop
    v_action := v_item ->> 'action';
    v_due := case when coalesce(v_item ->> 'due_on', '') ~ '^\d{4}-\d{2}-\d{2}$' then (v_item ->> 'due_on')::date end;
    if v_action = 'carry' then
      update public.board_decisions
      set carried_from = case when year < p_year then coalesce(carried_from, year) else carried_from end,
          year = p_year,
          due_on = coalesce(v_due, due_on)
      where id = (v_item ->> 'id')::uuid and club_id = p_club_id and status <> 'done' and dropped_on is null;
    elsif v_action in ('done', 'drop') then
      -- It stays in the year before, also when it had already followed along by itself.
      update public.board_decisions
      set status = case when v_action = 'done' then 'done' else status end,
          dropped_on = case when v_action = 'drop' then current_date end,
          year = least(year, p_year - 1),
          carried_from = case when carried_from < least(year, p_year - 1) then carried_from end
      where id = (v_item ->> 'id')::uuid and club_id = p_club_id and status <> 'done' and dropped_on is null;
    end if;
  end loop;

  delete from public.board_calendar_items where club_id = p_club_id and year = p_year;
  insert into public.board_calendar_items (club_id, year, title, month, day, kind, note)
  select p_club_id, p_year, left(trim(i ->> 'title'), 80), (i ->> 'month')::smallint, nullif(i ->> 'day', '')::smallint,
         case when i ->> 'kind' = 'finance' then 'finance' else 'board' end, nullif(left(trim(coalesce(i ->> 'note', '')), 120), '')
  from jsonb_array_elements(coalesce(p_calendar, '[]'::jsonb)) i
  where length(trim(coalesce(i ->> 'title', ''))) > 0;

  -- What the review left out follows along, the wheel only if none was given.
  update public.board_decisions
  set carried_from = coalesce(carried_from, year), year = p_year
  where club_id = p_club_id and year < p_year and status <> 'done' and dropped_on is null;

  insert into public.board_years (club_id, year, started_by, reviewed)
  values (p_club_id, p_year, auth.uid(), true)
  on conflict (club_id, year) do update set reviewed = true, started_by = auth.uid(), started_at = now();
end;
$$;

-- The board chooses when its year starts. Takes effect from the next year.
create or replace function public.set_board_year_start(p_club_id uuid, p_month smallint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_board(p_club_id) then
    raise exception 'Not allowed';
  end if;
  if p_month not between 1 and 12 then
    raise exception 'Unknown month';
  end if;
  update public.clubs set board_year_start_month = p_month where id = p_club_id;
end;
$$;

revoke execute on function public.board_year_of(uuid, date) from public, anon;
revoke execute on function public.current_board_year(uuid) from public, anon;
revoke execute on function public.set_board_row_year() from public, anon;
revoke execute on function public.carry_board_year(uuid, smallint) from public, anon, authenticated;
revoke execute on function public.ensure_board_year(uuid) from public, anon;
revoke execute on function public.start_board_year(uuid, smallint, jsonb, jsonb) from public, anon;
revoke execute on function public.set_board_year_start(uuid, smallint) from public, anon;
grant execute on function public.board_year_of(uuid, date) to authenticated;
grant execute on function public.current_board_year(uuid) to authenticated;
grant execute on function public.ensure_board_year(uuid) to authenticated;
grant execute on function public.start_board_year(uuid, smallint, jsonb, jsonb) to authenticated;
grant execute on function public.set_board_year_start(uuid, smallint) to authenticated;

-- A decision whose owner has since left the club must still be able to follow
-- into a new year: the owner is checked only when it is set or changed.
create or replace function public.validate_board_decision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.owner_id is not null
     and (tg_op = 'INSERT' or new.owner_id is distinct from old.owner_id)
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
