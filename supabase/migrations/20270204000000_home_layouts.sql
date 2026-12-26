-- Anpassa Hem (TJ, 2026-12-26): everyone may arrange their own Hem, whatever
-- their role, from the cards of the pages they already see. The role's Hem
-- stays the default; a row here only exists once a person changes it, and
-- deleting it brings the role's Hem back. One Hem per person, club and role
-- area, so a person with several roles keeps one arrangement for each.
--
-- Only the person reads or writes their own rows. Which cards may be shown is
-- checked by the app against the menu, and each card's data is still read
-- under that data's own rules.

create table public.home_layouts (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  club_id uuid not null references public.clubs (id) on delete cascade,
  -- The staff area whose Hem this is ('coaching', 'board' …), or 'default' without a role.
  area text not null check (area ~ '^[a-z]{1,20}$'),
  -- [{ "card": "tactics", "size": "tall" }, …], at most six places on a computer.
  slots jsonb not null check (jsonb_typeof(slots) = 'array' and jsonb_array_length(slots) between 1 and 6),
  updated_at timestamptz not null default now(),
  primary key (user_id, club_id, area)
);

alter table public.home_layouts enable row level security;

create policy home_layouts_select on public.home_layouts for select to authenticated
  using (user_id = auth.uid());

create policy home_layouts_insert on public.home_layouts for insert to authenticated
  with check (user_id = auth.uid() and public.is_club_member(club_id));

create policy home_layouts_update on public.home_layouts for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.is_club_member(club_id));

create policy home_layouts_delete on public.home_layouts for delete to authenticated
  using (user_id = auth.uid());

grant select, insert, update, delete on public.home_layouts to authenticated;
