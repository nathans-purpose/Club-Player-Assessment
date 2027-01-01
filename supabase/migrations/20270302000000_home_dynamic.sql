-- Dynamiskt Hem (TJ, 2027-01-01): Hem can follow the situation (preseason,
-- the day before a match, a week with two matches …). Each person is asked
-- once, in a pop-up on Hem, whether they want it; the answer is kept here and
-- can be changed under Inställningar > Anpassa Hem. No row = not asked yet.
--
-- A person may also arrange the Hem of each situation. Those arrangements are
-- kept in home_layouts under the role's area and the situation, such as
-- 'coaching-daybefore', so the area check is widened to allow that one suffix.
-- Nothing already saved changes.

create table public.home_settings (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  club_id uuid not null references public.clubs (id) on delete cascade,
  dynamic boolean not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, club_id)
);

alter table public.home_settings enable row level security;

create policy home_settings_select on public.home_settings for select to authenticated
  using (user_id = auth.uid());

create policy home_settings_insert on public.home_settings for insert to authenticated
  with check (user_id = auth.uid() and public.is_club_member(club_id));

create policy home_settings_update on public.home_settings for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.is_club_member(club_id));

create policy home_settings_delete on public.home_settings for delete to authenticated
  using (user_id = auth.uid());

grant select, insert, update, delete on public.home_settings to authenticated;

alter table public.home_layouts drop constraint home_layouts_area_check;
alter table public.home_layouts add constraint home_layouts_area_check
  check (area ~ '^[a-z]{1,20}(-[a-z]{1,20})?$');
