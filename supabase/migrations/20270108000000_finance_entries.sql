-- ---------------------------------------------------------------------------
-- Ekonomi: entries during the year, with receipts (TJ, 2026-12-24).
--
-- The budget stays as it is. What comes in and goes out during the year is
-- added one entry at a time (a new sponsor, a leader's fee, match kits)
-- without opening the whole budget. Each entry belongs to a budget row; the
-- row's outcome is what was typed in by hand (board_budget_lines.actual)
-- plus its entries, so figures already typed in are kept.
--
-- An entry can carry a receipt: a photo from the phone, a picture or a PDF,
-- kept in the private bucket finance-receipts under <club_id>/. Only the
-- board and the club's Ekonom (can_manage_finance()) read or write entries
-- and receipts, the same people as the budget. Ekonomi is not the club's
-- bookkeeping: the receipts are a help for following up the budget.
-- ---------------------------------------------------------------------------

alter table public.board_budget_lines add constraint board_budget_lines_id_club_key unique (id, club_id);

create table public.board_finance_entries (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  -- A row with entries cannot be removed while they are there (the page
  -- says so), so no receipt is ever left without its row.
  line_id uuid not null,
  entry_date date not null default current_date,
  -- Whole kronor, always positive: the row says whether it came in or went out.
  amount bigint not null check (amount between 1 and 1000000000),
  -- What it was: "Ny sponsor: Byggfirman", "Matchställ 20 st".
  description text not null check (length(trim(description)) between 1 and 120),
  receipt_path text check (receipt_path like club_id::text || '/%'),
  receipt_type text check (receipt_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (line_id, club_id) references public.board_budget_lines (id, club_id) on delete restrict,
  check ((receipt_path is null) = (receipt_type is null))
);
create index board_finance_entries_line_idx on public.board_finance_entries (line_id, entry_date);
create index board_finance_entries_club_idx on public.board_finance_entries (club_id, entry_date desc);

create trigger set_updated_at before update on public.board_finance_entries
  for each row execute function public.set_updated_at();
alter table public.board_finance_entries enable row level security;
revoke all on public.board_finance_entries from anon;
grant select, insert, update, delete on public.board_finance_entries to authenticated;

create policy board_finance_entries_all on public.board_finance_entries for all to authenticated
  using (public.can_manage_finance(club_id)) with check (public.can_manage_finance(club_id));

-- Receipts. Skipped where Supabase Storage is not installed (the RLS test database).
do $$
begin
  if to_regclass('storage.buckets') is null then
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('finance-receipts', 'finance-receipts', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
  on conflict (id) do nothing;

  create policy finance_receipts_insert on storage.objects for insert to authenticated
    with check (bucket_id = 'finance-receipts' and public.can_manage_finance(((storage.foldername(name))[1])::uuid));
  create policy finance_receipts_select on storage.objects for select to authenticated
    using (bucket_id = 'finance-receipts' and public.can_manage_finance(((storage.foldername(name))[1])::uuid));
  create policy finance_receipts_delete on storage.objects for delete to authenticated
    using (bucket_id = 'finance-receipts' and public.can_manage_finance(((storage.foldername(name))[1])::uuid));
end;
$$;

-- Deleting the club removes its files first, as the deleting admin. An admin
-- outside the board cannot read the receipts, so cannot remove them either;
-- this tells the app that there are some (never what they are), and the app
-- asks the board or the Ekonom to remove the entries first.
create or replace function public.club_has_finance_receipts(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_club_admin(p_club_id)
    and exists (select 1 from public.board_finance_entries where club_id = p_club_id and receipt_path is not null);
$$;
revoke execute on function public.club_has_finance_receipts(uuid) from public, anon;
grant execute on function public.club_has_finance_receipts(uuid) to authenticated;
