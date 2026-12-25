-- TJ (2026-12-25): the board role is called just "Styrelse". An owner can sit
-- on the board and a board can include owners, so "Styrelse / ägare" said
-- nothing extra. Clubs that already renamed the role keep their own name.
update public.staff_roles
set name = 'Styrelse'
where key = 'board' and name = 'Styrelse / ägare';

-- New clubs get the new name (same function as 20270105000000_simpler_roles.sql,
-- only the board role's name changed).
create or replace function public.seed_staff_roles(p_club_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.staff_roles (club_id, key, name, level, area, sort_order)
  values
    (p_club_id, 'board', 'Styrelse', 1, 'board', 1),
    (p_club_id, 'sporting_director', 'Sportchef', 2, 'sporting', 2),
    (p_club_id, 'recruitment', 'Rekryteringsteam', 2, 'scouting', 3),
    (p_club_id, 'head_coach', 'Huvudtränare', 3, 'coaching', 4),
    (p_club_id, 'assistant_coach', 'Hjälptränare', 3, 'coaching', 5),
    (p_club_id, 'medical', 'Medicinskt ansvarig', 3, 'medical', 6),
    (p_club_id, 'finance', 'Ekonom', 3, 'finance', 7),
    (p_club_id, 'marketing', 'Marknadsansvarig', 3, 'marketing', 8)
  on conflict (club_id, key) do nothing;

  insert into public.visibility_rules (club_id, part, staff_role_id)
  select p_club_id, d.part, r.id
  from (
    values
      ('club_line', array['board', 'sporting_director', 'head_coach', 'assistant_coach', 'finance', 'marketing']),
      ('goals', array['board', 'sporting_director']),
      ('finance', array['board', 'finance']),
      ('squad', array['board', 'sporting_director', 'recruitment', 'head_coach', 'assistant_coach']),
      ('game', array['board', 'sporting_director', 'recruitment', 'head_coach', 'assistant_coach']),
      ('physical', array['board', 'sporting_director', 'recruitment', 'head_coach', 'assistant_coach'])
  ) as d (part, keys)
  join public.staff_roles r on r.club_id = p_club_id and r.key = any (d.keys)
  on conflict do nothing;

  insert into public.visibility_parts (club_id, part, author_may_restrict)
  select p_club_id, p, p not in ('game', 'finance')
  from unnest(public.playing_idea_parts()) as p
  on conflict do nothing;
end;
$$;
