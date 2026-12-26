-- Anpassa menyn (TJ, 2026-12-26): everyone may order the side menu as they
-- like, sort its items under headings of their own, or keep them all
-- together, and hide items they don't use. The role still decides which items there are; a row here only
-- holds the order and the headings, and exists once a person changes their
-- menu. Deleting it brings the standard menu back. One menu per person and
-- club.
--
-- Only the person reads or writes their own row.

create table public.menu_layouts (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  club_id uuid not null references public.clubs (id) on delete cascade,
  -- [{ "name": "Laget", "items": ["squad", "tactics"] }, …]; an empty name means no heading.
  sections jsonb not null check (jsonb_typeof(sections) = 'array' and jsonb_array_length(sections) between 1 and 10),
  -- Pages hidden from the menu (not removed): ["datahub", …]. They can be shown again.
  hidden jsonb not null default '[]'::jsonb check (jsonb_typeof(hidden) = 'array' and jsonb_array_length(hidden) <= 30),
  updated_at timestamptz not null default now(),
  primary key (user_id, club_id)
);

alter table public.menu_layouts enable row level security;

create policy menu_layouts_select on public.menu_layouts for select to authenticated
  using (user_id = auth.uid());

create policy menu_layouts_insert on public.menu_layouts for insert to authenticated
  with check (user_id = auth.uid() and public.is_club_member(club_id));

create policy menu_layouts_update on public.menu_layouts for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.is_club_member(club_id));

create policy menu_layouts_delete on public.menu_layouts for delete to authenticated
  using (user_id = auth.uid());

grant select, insert, update, delete on public.menu_layouts to authenticated;
