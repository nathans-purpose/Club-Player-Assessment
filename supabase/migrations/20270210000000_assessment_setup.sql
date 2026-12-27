-- Bedömning (TJ 2026-12-27): each team chooses how its players are assessed,
--   'position': per position, from the requirement profile (Identitet › Kravprofil);
--   'all':      every player on every attribute (goalkeeping ones for goalkeepers);
--   'custom':   every player on the team's own list of attributes (assessment_list).
-- Null keeps the earlier behaviour: per position once a profile is saved,
-- otherwise the team's categories.
--
-- Only the head coach and the sporting director change how players are
-- assessed: the way, the profile, the own list and the categories. In a club
-- where nobody holds either role, the club's admins do it instead.
--
-- The tables' write policies still let admins in as well, because creating a
-- club or a team (create_club, create_team) fills in the first categories and
-- copies a profile as the admin. Every edit afterwards goes through the
-- functions below, which check can_edit_assessment().

alter table public.teams
  add column assessment_mode text check (assessment_mode in ('position', 'all', 'custom')),
  -- The own list: {"passing_short": 3, "speed": 2, …}, 3 = Viktigt, 2 = Bra.
  add column assessment_list jsonb check (assessment_list is null or jsonb_typeof(assessment_list) = 'object');

-- Does anyone in the club hold the head coach or sporting director role, as main or further role?
create or replace function public.assessment_has_holder(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.staff_roles r
    where r.club_id = p_club_id
      and r.key in ('head_coach', 'sporting_director')
      and (
        exists (select 1 from public.club_members m where m.club_id = p_club_id and m.staff_role_id = r.id)
        or exists (select 1 from public.club_member_roles x where x.club_id = p_club_id and x.staff_role_id = r.id)
      )
  );
$$;

-- May the signed-in member change how the club's players are assessed?
create or replace function public.can_edit_assessment(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.my_staff_role(p_club_id) m
    join public.staff_roles r on r.id = m.id
    where r.key in ('head_coach', 'sporting_director')
  )
  or (public.is_club_admin(p_club_id) and not public.assessment_has_holder(p_club_id));
$$;

create or replace function public.set_assessment_mode(p_team_id uuid, p_mode text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if p_mode is null or p_mode not in ('position', 'all', 'custom') then
    raise exception 'Unknown assessment mode';
  end if;
  if not public.can_edit_assessment(public.team_club_id(p_team_id)) then
    raise exception 'Only the head coach and the sporting director can change how players are assessed';
  end if;
  update public.teams set assessment_mode = p_mode where id = p_team_id;
end;
$$;

-- The own list, saved whole. Keys are attribute keys (checked by the app
-- against its list), values 2 or 3.
create or replace function public.save_assessment_list(p_team_id uuid, p_list jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if not public.can_edit_assessment(public.team_club_id(p_team_id)) then
    raise exception 'Only the head coach and the sporting director can change how players are assessed';
  end if;
  if jsonb_typeof(p_list) is distinct from 'object' then
    raise exception 'The list must be an object';
  end if;
  if exists (
    select 1 from jsonb_each(p_list) e
    where e.key !~ '^[a-z_]{1,40}$' or e.value not in ('2'::jsonb, '3'::jsonb)
  ) then
    raise exception 'Unknown attribute or importance';
  end if;
  if (select count(*) from jsonb_object_keys(p_list)) > 60 then
    raise exception 'Too many attributes';
  end if;
  update public.teams set assessment_list = p_list where id = p_team_id;
end;
$$;

-- The requirement profile: head coach and sporting director (admins as above).
drop policy position_profiles_write on public.position_profiles;
create policy position_profiles_write on public.position_profiles for all to authenticated
  using (
    public.is_club_admin(public.team_club_id(team_id))
    or public.can_edit_assessment(public.team_club_id(team_id))
  )
  with check (
    public.is_club_admin(public.team_club_id(team_id))
    or public.can_edit_assessment(public.team_club_id(team_id))
  );

create or replace function public.save_position_profile(p_team_id uuid, p_rows jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if not public.can_edit_assessment(public.team_club_id(p_team_id)) then
    raise exception 'Only the head coach and the sporting director can change the requirement profile';
  end if;
  delete from public.position_profiles pp where pp.team_id = p_team_id;
  insert into public.position_profiles (team_id, position_group, attribute_key, importance)
  select p_team_id, r ->> 'position_group', r ->> 'attribute_key', (r ->> 'importance')::smallint
  from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) as r;
end;
$$;

-- The categories (teams that have not chosen yet): head coach and sporting director too.
drop policy categories_write on public.categories;
create policy categories_write on public.categories for all to authenticated
  using (
    public.is_club_admin(public.team_club_id(team_id))
    or public.can_edit_assessment(public.team_club_id(team_id))
  )
  with check (
    public.is_club_admin(public.team_club_id(team_id))
    or public.can_edit_assessment(public.team_club_id(team_id))
  );

drop policy subcategories_write on public.subcategories;
create policy subcategories_write on public.subcategories for all to authenticated
  using (
    public.is_club_admin(public.category_club_id(category_id))
    or public.can_edit_assessment(public.category_club_id(category_id))
  )
  with check (
    public.is_club_admin(public.category_club_id(category_id))
    or public.can_edit_assessment(public.category_club_id(category_id))
  );

create or replace function public.save_categories(p_team_id uuid, p_categories jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_category jsonb;
  v_sub jsonb;
  v_category_id uuid;
  v_sub_id uuid;
  v_kept uuid[] := '{}';
  v_kept_subs uuid[];
  v_order int := 0;
  v_sub_order int;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if not public.can_edit_assessment(public.team_club_id(p_team_id)) then
    raise exception 'Only the head coach and the sporting director can change categories';
  end if;
  if jsonb_typeof(p_categories) is distinct from 'array' then
    raise exception 'Categories must be a list';
  end if;

  for v_category in select value from jsonb_array_elements(p_categories) loop
    v_order := v_order + 1;
    v_category_id := nullif(v_category ->> 'id', '')::uuid;

    if v_category_id is null then
      insert into public.categories (team_id, name, question, sort_order, is_active)
      values (
        p_team_id,
        trim(v_category ->> 'name'),
        nullif(trim(v_category ->> 'question'), ''),
        v_order,
        true
      )
      returning id into v_category_id;
    else
      update public.categories c
      set name = trim(v_category ->> 'name'),
          question = nullif(trim(v_category ->> 'question'), ''),
          sort_order = v_order,
          is_active = true
      where c.id = v_category_id and c.team_id = p_team_id;
      if not found then
        raise exception 'Category does not belong to the team';
      end if;
    end if;
    v_kept := v_kept || v_category_id;

    v_kept_subs := '{}';
    v_sub_order := 0;
    for v_sub in select value from jsonb_array_elements(coalesce(v_category -> 'subcategories', '[]'::jsonb)) loop
      v_sub_order := v_sub_order + 1;
      v_sub_id := nullif(v_sub ->> 'id', '')::uuid;
      if v_sub_id is null then
        insert into public.subcategories (category_id, name, sort_order, is_active)
        values (v_category_id, trim(v_sub ->> 'name'), v_sub_order, true)
        returning id into v_sub_id;
      else
        update public.subcategories s
        set name = trim(v_sub ->> 'name'), sort_order = v_sub_order, is_active = true
        where s.id = v_sub_id and s.category_id = v_category_id;
        if not found then
          raise exception 'Subcategory does not belong to the category';
        end if;
      end if;
      v_kept_subs := v_kept_subs || v_sub_id;
    end loop;

    update public.subcategories s
    set is_active = false
    where s.category_id = v_category_id and s.is_active and not (s.id = any (v_kept_subs));
  end loop;

  update public.categories c
  set is_active = false
  where c.team_id = p_team_id and c.is_active and not (c.id = any (v_kept));
end;
$$;

revoke execute on function
  public.assessment_has_holder(uuid),
  public.can_edit_assessment(uuid),
  public.set_assessment_mode(uuid, text),
  public.save_assessment_list(uuid, jsonb)
from public, anon;
grant execute on function
  public.assessment_has_holder(uuid),
  public.can_edit_assessment(uuid),
  public.set_assessment_mode(uuid, text),
  public.save_assessment_list(uuid, jsonb)
to authenticated;
