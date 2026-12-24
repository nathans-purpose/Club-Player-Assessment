-- Identitet: an admin stands in for a part nobody in the club holds.
--
-- Each part of the identity is written by one kind of role (board, sporting
-- director, coaches). A small club may not have someone in every role, so
-- until somebody gets the role, the club's admins fill in that part. They
-- write and read only the part's open answers and lines: anything an author
-- kept to higher levels stays hidden from them.

-- Does anyone in the club hold a role that writes this part?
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
    join public.staff_roles r on r.id = m.staff_role_id
    where m.club_id = p_club_id
      and r.area = any (public.part_writer_areas(p_part))
  );
$$;

-- An admin of the club, while nobody holds the part's role.
create or replace function public.is_part_stand_in(p_club_id uuid, p_part text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select cardinality(public.part_writer_areas(p_part)) > 0
    and public.is_club_admin(p_club_id)
    and not public.part_has_holder(p_club_id, p_part);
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
    where r.area = any (public.part_writer_areas(p_part))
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
    where r.area = any (public.part_writer_areas(split_part(p_question_key, '.', 1)))
      and (
        r.area <> 'goalkeeping'
        or p_question_key like 'game.gk\_%'
        or p_question_key = 'game.role.gk'
      )
  )
  or public.is_part_stand_in(p_club_id, split_part(p_question_key, '.', 1));
$$;

-- A stand-in reads the open answers of the part, never hidden ones.
create or replace function public.can_read_part(p_club_id uuid, p_part text, p_max_level smallint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.my_staff_role(p_club_id) r
    where (p_max_level is null or r.level <= p_max_level)
      and (
        r.area = any (public.part_writer_areas(p_part))
        or exists (
          select 1 from public.visibility_rules v
          where v.club_id = p_club_id and v.part = p_part and v.staff_role_id = r.id
        )
      )
  )
  or (p_max_level is null and public.is_part_stand_in(p_club_id, p_part));
$$;

revoke execute on function public.part_has_holder(uuid, text), public.is_part_stand_in(uuid, text) from public, anon;
grant execute on function public.part_has_holder(uuid, text), public.is_part_stand_in(uuid, text) to authenticated;
