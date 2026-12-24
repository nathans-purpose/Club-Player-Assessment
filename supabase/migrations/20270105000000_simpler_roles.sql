-- ---------------------------------------------------------------------------
-- Fewer, broader staff roles (TJ, 2026-12-24).
--
--   Hjälptränare      takes in Målvaktstränare, Fystränare and Medicinskt
--                     ansvarig (the built-in Assisterande tränare, renamed).
--                     Coaches now also mark who is available (no reason is
--                     ever stored, as before).
--   Rekryteringsteam  takes in Scout and Analytiker (the built-in Scout,
--                     renamed): scouting, opponents, match evaluations,
--                     tactics, and reads the physical profile.
--   Ekonom            new: keeps the club's budget (Ekonomi) with the board.
--   Marknadsansvarig  new: reads the club's line in the identity.
--
-- People with a merged role move to the new one with their club permissions;
-- nothing they saved is touched (saved work points at people, not roles).
-- Roles a club made itself keep their name; only their area follows the merge.
-- ---------------------------------------------------------------------------

-- 1. Areas: goalkeeping, fitness and medical go into coaching, analysis into scouting.
alter table public.staff_roles drop constraint staff_roles_area_check;
update public.staff_roles set area = 'coaching' where area in ('goalkeeping', 'fitness', 'medical');
update public.staff_roles set area = 'scouting' where area = 'analysis';
alter table public.staff_roles
  add constraint staff_roles_area_check
  check (area in ('board', 'sporting', 'coaching', 'scouting', 'finance', 'marketing', 'other'));

-- 2. Built-in roles: move people, then drop the merged ones.
alter table public.staff_roles drop constraint staff_roles_key_check;
update public.staff_roles set key = 'recruitment' where key = 'scout';
alter table public.staff_roles
  add constraint staff_roles_key_check
  check (key in ('board', 'sporting_director', 'head_coach', 'assistant_coach', 'recruitment', 'finance', 'marketing', 'goalkeeper_coach', 'fitness_coach', 'analyst', 'medical'));

update public.staff_roles set name = 'Hjälptränare' where key = 'assistant_coach' and name = 'Assisterande tränare';
update public.staff_roles set name = 'Rekryteringsteam' where key = 'recruitment' and name = 'Scout';

create temporary table role_moves as
select old.club_id, old.id as old_id, new.id as new_id
from public.staff_roles old
join public.staff_roles new
  on new.club_id = old.club_id
  and new.key = case when old.key = 'analyst' then 'recruitment' else 'assistant_coach' end
where old.key in ('goalkeeper_coach', 'fitness_coach', 'medical', 'analyst');

update public.club_members m set staff_role_id = mv.new_id
from role_moves mv where m.club_id = mv.club_id and m.staff_role_id = mv.old_id;

update public.invites i set staff_role_id = mv.new_id
from role_moves mv where i.club_id = mv.club_id and i.staff_role_id = mv.old_id;

insert into public.club_permissions (club_id, permission, staff_role_id)
select p.club_id, p.permission, mv.new_id
from public.club_permissions p join role_moves mv on mv.old_id = p.staff_role_id
on conflict do nothing;

-- What the merged roles could read, the new role reads (e.g. the analyst's physical profile).
insert into public.visibility_rules (club_id, part, staff_role_id)
select v.club_id, v.part, mv.new_id
from public.visibility_rules v join role_moves mv on mv.old_id = v.staff_role_id
on conflict do nothing;

delete from public.staff_roles r using role_moves mv where r.id = mv.old_id;

alter table public.staff_roles drop constraint staff_roles_key_check;
alter table public.staff_roles
  add constraint staff_roles_key_check
  check (key in ('board', 'sporting_director', 'head_coach', 'assistant_coach', 'recruitment', 'finance', 'marketing'));

-- 3. New clubs get the new set; every existing club gets the two new roles.
create or replace function public.seed_staff_roles(p_club_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.staff_roles (club_id, key, name, level, area, sort_order)
  values
    (p_club_id, 'board', 'Styrelse / ägare', 1, 'board', 1),
    (p_club_id, 'sporting_director', 'Sportchef', 2, 'sporting', 2),
    (p_club_id, 'recruitment', 'Rekryteringsteam', 2, 'scouting', 3),
    (p_club_id, 'head_coach', 'Huvudtränare', 3, 'coaching', 4),
    (p_club_id, 'assistant_coach', 'Hjälptränare', 3, 'coaching', 5),
    (p_club_id, 'finance', 'Ekonom', 3, 'finance', 6),
    (p_club_id, 'marketing', 'Marknadsansvarig', 3, 'marketing', 7)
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

-- Existing clubs: only the new roles and their rules are added; the club's own matrix stays.
insert into public.staff_roles (club_id, key, name, level, area, sort_order)
select c.id, n.key, n.name, 3, n.area, n.sort_order
from public.clubs c
cross join (values ('finance', 'Ekonom', 'finance', 6), ('marketing', 'Marknadsansvarig', 'marketing', 7)) as n (key, name, area, sort_order)
on conflict (club_id, key) do nothing;

-- The keys are new, so every such role was just added.
insert into public.visibility_rules (club_id, part, staff_role_id)
select r.club_id, d.part, r.id
from public.staff_roles r
join (values ('finance', 'club_line'), ('finance', 'finance'), ('marketing', 'club_line')) as d (key, part) on d.key = r.key
on conflict do nothing;

drop table role_moves;

-- 4. Rights that followed the merged areas.
create or replace function public.can_write_availability(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_club_admin(p_club_id)
    or public.has_staff_area(p_club_id, array['coaching']);
$$;

create or replace function public.can_write_matches(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_club_admin(p_club_id)
    or public.has_staff_area(p_club_id, array['scouting', 'coaching']);
$$;

create or replace function public.can_write_tactics(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_club_admin(p_club_id)
    or public.has_staff_area(p_club_id, array['coaching', 'scouting', 'sporting']);
$$;

-- 5. Ekonomi: the board and the club's Ekonom. Being admin alone still gives nothing.
create or replace function public.can_manage_finance(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_staff_area(p_club_id, array['board', 'finance']);
$$;

drop policy board_budget_lines_all on public.board_budget_lines;
drop policy board_budget_years_all on public.board_budget_years;
create policy board_budget_lines_all on public.board_budget_lines for all to authenticated
  using (public.can_manage_finance(club_id)) with check (public.can_manage_finance(club_id));
create policy board_budget_years_all on public.board_budget_years for all to authenticated
  using (public.can_manage_finance(club_id)) with check (public.can_manage_finance(club_id));

revoke execute on function public.can_manage_finance(uuid) from public, anon;
grant execute on function public.can_manage_finance(uuid) to authenticated;
