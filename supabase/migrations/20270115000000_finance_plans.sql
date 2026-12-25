-- ---------------------------------------------------------------------------
-- Ekonomi: recurring payments (TJ, 2026-12-25).
--
-- A payment in or out that comes back (every month, every third month, once
-- a year …) is a plan. Its first payment is an ordinary entry, made together
-- with the plan in "Ny post"; the ones still to come are worked out from the
-- plan, so Prognos and Kassan can count on them, and the board books each
-- one when the money moves.
--
-- The amount is either the same every time (amount, for `times` payments or
-- until further notice when times is null), or a total split into parts the
-- board chose (parts, one amount per payment; times = number of parts).
--
-- A plan names its budget row by kind and name, not by id, because rows
-- belong to one year and a plan can run over several: the payment in a new
-- year lands on that year's row with the same name.
--
-- Only the board and the Ekonom read or write (can_manage_finance).
-- ---------------------------------------------------------------------------

create table public.board_finance_plans (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  kind text not null check (kind in ('income', 'expense')),
  line_name text not null check (length(trim(line_name)) between 1 and 60),
  description text not null check (length(trim(description)) between 1 and 120),
  sponsor_id uuid,
  every_unit text not null check (every_unit in ('day', 'week', 'month', 'year')),
  every_count smallint not null default 1 check (every_count between 1 and 60),
  first_date date not null,
  -- Same amount each time.
  amount bigint check (amount between 1 and 1000000000),
  -- Or a total in parts, one amount per payment.
  parts bigint[] check (parts is null or (cardinality(parts) between 2 and 120 and 0 < all (parts))),
  -- How many payments; null = until further notice.
  times smallint check (times is null or times between 1 and 1000),
  -- Ended by the board: nothing comes after this day.
  ended_on date,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, club_id),
  foreign key (sponsor_id, club_id) references public.board_sponsors (id, club_id) on delete set null (sponsor_id),
  check ((amount is null) <> (parts is null)),
  check (parts is null or times = cardinality(parts)),
  check (sponsor_id is null or kind = 'income'),
  check (ended_on is null or ended_on >= first_date)
);
create index board_finance_plans_club_idx on public.board_finance_plans (club_id, first_date);

create trigger set_updated_at before update on public.board_finance_plans
  for each row execute function public.set_updated_at();
alter table public.board_finance_plans enable row level security;
revoke all on public.board_finance_plans from anon;
grant select, insert, update, delete on public.board_finance_plans to authenticated;

create policy board_finance_plans_all on public.board_finance_plans for all to authenticated
  using (public.can_manage_finance(club_id)) with check (public.can_manage_finance(club_id));

-- A booked payment points at its plan and says which payment it was (0 is the
-- first), so the same payment is never booked twice. Removing the plan keeps
-- the entries and their money (plan_index then just stays behind).
alter table public.board_finance_entries add column plan_id uuid, add column plan_index smallint check (plan_index >= 0);
alter table public.board_finance_entries
  add constraint board_finance_entries_plan_fkey
  foreign key (plan_id, club_id) references public.board_finance_plans (id, club_id) on delete set null (plan_id),
  add constraint board_finance_entries_plan_index check (plan_id is null or plan_index is not null);
create unique index board_finance_entries_plan_idx on public.board_finance_entries (plan_id, plan_index) where plan_id is not null;
