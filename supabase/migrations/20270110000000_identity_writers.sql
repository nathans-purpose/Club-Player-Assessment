-- Identitet: who fills in which part (TJ 2026-12-24).
--   Klubbens linje, Mål, Ekonomi: the board only.
--   Truppen: the sporting director and the head coach. Other coaches read it.
--   Spelet (and with it the requirement profile) and Fysisk profil: the coaches
--   and the sporting director.
-- Roles that share a part edit the same answers. 'goalkeeping' and 'fitness'
-- are kept for clubs that still have such custom roles.

create or replace function public.part_writer_areas(p_part text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select case p_part
    when 'club_line' then array['board']
    when 'goals' then array['board']
    when 'finance' then array['board']
    when 'squad' then array['sporting', 'coaching']
    when 'game' then array['coaching', 'sporting', 'goalkeeping']
    when 'physical' then array['coaching', 'sporting', 'fitness']
    else array[]::text[]
  end;
$$;

-- Does a role write a part? Its area must be one of the part's writers, and of
-- the coaches only the head coach writes Truppen.
create or replace function public.role_writes_part(p_role_id uuid, p_part text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.staff_roles r
    where r.id = p_role_id
      and r.area = any (public.part_writer_areas(p_part))
      and not (p_part = 'squad' and r.area = 'coaching' and r.key is distinct from 'head_coach')
  );
$$;

create or replace function public.part_has_holder(p_club_id uuid, p_part text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.club_members m
    where m.club_id = p_club_id
      and m.staff_role_id is not null
      and public.role_writes_part(m.staff_role_id, p_part)
  );
$$;

create or replace function public.can_write_part(p_club_id uuid, p_part text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.my_staff_role(p_club_id) r
    where public.role_writes_part(r.id, p_part)
  )
  or public.is_part_stand_in(p_club_id, p_part);
$$;

create or replace function public.can_write_answer(p_club_id uuid, p_question_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.my_staff_role(p_club_id) r
    where public.role_writes_part(r.id, split_part(p_question_key, '.', 1))
      and (
        r.area <> 'goalkeeping'
        or p_question_key like 'game.gk\_%'
        or p_question_key = 'game.role.gk'
      )
  )
  or public.is_part_stand_in(p_club_id, split_part(p_question_key, '.', 1));
$$;

revoke execute on function public.role_writes_part(uuid, text) from public, anon;
grant execute on function public.role_writes_part(uuid, text) to authenticated;
