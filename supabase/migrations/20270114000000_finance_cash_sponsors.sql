-- ---------------------------------------------------------------------------
-- Ekonomi: Kassan, Sponsorer and Prognos (TJ, 2026-12-25).
--
-- Kassan follows the money month by month from the entries. The year may
-- start with what was in the bank (opening_balance), typed in once by the
-- board or the Ekonom; without it the curve starts at zero.
--
-- Sponsorer: the club's sponsor agreements, each with a yearly amount and
-- the period it runs. A payment from a sponsor is an entry like any other
-- and can point at its sponsor, so "paid" and "still to come" add up from
-- the entries. Only the board and the Ekonom read or write (can_manage_finance).
-- ---------------------------------------------------------------------------

alter table public.board_budget_years
  add column opening_balance bigint check (opening_balance between -1000000000 and 1000000000);

create table public.board_sponsors (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  -- Huvudsponsor, Partner, Supporter … as the club calls it.
  level text check (level is null or length(trim(level)) between 1 and 40),
  -- Whole kronor agreed per year.
  yearly_amount bigint not null default 0 check (yearly_amount between 0 and 1000000000),
  starts_on date,
  ends_on date,
  note text check (note is null or length(note) <= 300),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, club_id),
  check (ends_on is null or starts_on is null or ends_on >= starts_on)
);
create index board_sponsors_club_idx on public.board_sponsors (club_id, name);

create trigger set_updated_at before update on public.board_sponsors
  for each row execute function public.set_updated_at();
alter table public.board_sponsors enable row level security;
revoke all on public.board_sponsors from anon;
grant select, insert, update, delete on public.board_sponsors to authenticated;

create policy board_sponsors_all on public.board_sponsors for all to authenticated
  using (public.can_manage_finance(club_id)) with check (public.can_manage_finance(club_id));

-- A payment can name its sponsor, always one of the same club. Removing the
-- sponsor keeps the entry (and its money) and only drops the link.
alter table public.board_finance_entries add column sponsor_id uuid;
alter table public.board_finance_entries
  add constraint board_finance_entries_sponsor_fkey
  foreign key (sponsor_id, club_id) references public.board_sponsors (id, club_id) on delete set null (sponsor_id);
create index board_finance_entries_sponsor_idx on public.board_finance_entries (sponsor_id) where sponsor_id is not null;
