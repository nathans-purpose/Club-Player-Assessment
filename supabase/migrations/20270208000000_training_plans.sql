-- Träningsplan (TJ, 2026-12-26): the coach plans a training session on a
-- pitch instead of on paper. A session is a row of parts in order; each part
-- has its minutes and one or two exercises, and each exercise its own area of
-- the pitch with players, cones, portable goals and arrows drawn in it. The
-- plan is shown on the phone at the pitch and printed as a PDF.
--
-- The parts are kept as one jsonb document (like the tactics board), so later
-- steps can add to it without new tables: a reserve exercise for fewer
-- players, team splits, groups before the next match.
--
-- Everyone in the club reads the plans; those who may write training
-- (coaches and admins, can_write_fitness) change them.

create table public.training_plans (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  held_on date not null,
  starts_at time,
  title text not null default '' check (length(title) <= 80),
  -- How many players the coach expects; suggestions use it.
  expected_players smallint check (expected_players between 0 and 80),
  -- Squad players who are not at the session (player ids); everyone else is
  -- there. The coach ticks them in the plan, so the dots can be filled with
  -- the players who came.
  absent jsonb not null default '[]'::jsonb check (jsonb_typeof(absent) = 'array' and jsonb_array_length(absent) <= 80),
  -- [{ id, minutes, focus, exercises: [{ id, name, area, items, … }] }, …]
  parts jsonb not null default '[]'::jsonb
    check (jsonb_typeof(parts) = 'array' and jsonb_array_length(parts) <= 20 and pg_column_size(parts) <= 262144),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index training_plans_team_held_on_idx on public.training_plans (team_id, held_on);

create trigger set_updated_at before update on public.training_plans
  for each row execute function public.set_updated_at();

-- Who changed it last, and a plan never moves to another team.
create or replace function public.stamp_training_plan()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.team_id <> old.team_id then
    raise exception 'A training plan cannot move to another team';
  end if;
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;

create trigger training_plans_stamp
  before insert or update on public.training_plans
  for each row execute function public.stamp_training_plan();

-- The same team access rule as the other team tables (20261229000000_club_teams.sql).
create trigger training_plans_team_write
  before insert or update or delete on public.training_plans
  for each row execute function public.guard_team_write('team', 'team_id');

alter table public.training_plans enable row level security;

create policy training_plans_select on public.training_plans for select to authenticated
  using (public.is_club_member(public.team_club_id(team_id)));

create policy training_plans_write on public.training_plans for all to authenticated
  using (public.can_write_fitness(public.team_club_id(team_id)))
  with check (public.can_write_fitness(public.team_club_id(team_id)));

grant select, insert, update, delete on public.training_plans to authenticated;
