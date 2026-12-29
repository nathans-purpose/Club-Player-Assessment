-- Rensa notiser (TJ, 2026-12-29): a person may remove a notice they have read,
-- one at a time or all at once. Notices are still worked out from what the
-- app stores (lib/navigation/notices.ts); a row here only remembers that this
-- person removed a notice and what it said then. The notice comes back when
-- something new happens: its number goes up, or its text changes.
--
-- Only the person reads or writes their own rows.

create table public.notice_dismissals (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  club_id uuid not null references public.clubs (id) on delete cascade,
  -- The notice's key, e.g. "assess" or "scout-reports".
  notice_key text not null check (char_length(notice_key) between 1 and 60),
  -- The number the notice was about when removed (players left, new reports, …), if it has one.
  notice_count integer check (notice_count >= 0),
  -- The notice's text when removed; a notice without a number comes back when its text changes.
  notice_text text not null check (char_length(notice_text) <= 500),
  dismissed_at timestamptz not null default now(),
  primary key (user_id, club_id, notice_key)
);

alter table public.notice_dismissals enable row level security;

create policy notice_dismissals_select on public.notice_dismissals for select to authenticated
  using (user_id = auth.uid());

create policy notice_dismissals_insert on public.notice_dismissals for insert to authenticated
  with check (user_id = auth.uid() and public.is_club_member(club_id));

create policy notice_dismissals_update on public.notice_dismissals for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.is_club_member(club_id));

create policy notice_dismissals_delete on public.notice_dismissals for delete to authenticated
  using (user_id = auth.uid());

grant select, insert, update, delete on public.notice_dismissals to authenticated;
