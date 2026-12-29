-- Tightening from a review of the database's functions (2026-12-29).

-- Only the triggers that create a club run this; nobody calls it directly.
revoke execute on function public.seed_staff_roles(uuid) from public, anon, authenticated;

-- A visit from Regia's administrators ends at support_until, also before
-- the visit row has been cleared away.
create or replace function public.team_access_level(p_team_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when m.role = 'admin' then 'admin'
    when m.all_teams then 'member'
    else (select a.level from public.team_access a where a.team_id = t.id and a.user_id = m.user_id)
  end
  from public.teams t
  join public.club_members m on m.club_id = t.club_id and m.user_id = auth.uid()
  where t.id = p_team_id
    and (m.support_until is null or m.support_until > now());
$$;

alter function public.set_updated_at() set search_path = '';
alter function public.keep_season_id() set search_path = '';
alter function public.keep_area_team_id() set search_path = '';

-- Names can't hide invisible characters or ones that turn the text around
-- (the app removes them too; this also covers writes made past the app).
alter table public.profiles add constraint profiles_full_name_visible check (
  full_name !~ '[\u0000-\u001f\u007f\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]'
) not valid;

-- A name from the sign-in provider with such characters is left out (the
-- person is asked for a name instead), so signing up never fails on it.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := left(trim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')), 80);
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    case
      when v_name = '' or v_name like '%@%'
        or v_name ~ '[\u0000-\u001f\u007f\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]' then null
      else trim(v_name)
    end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
