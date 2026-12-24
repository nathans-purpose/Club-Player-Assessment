-- Identitet: who fills in which part (TJ 2026-12-24).
--   Klubbens linje, Mål, Ekonomi: the board only.
--   Truppen: the sporting director and the coaches.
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
