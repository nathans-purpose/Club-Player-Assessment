-- Hem for the Marknadsansvarig (TJ, 2026-12-25): the club's sponsors, so the
-- person knows whom to show in posts. Only the names, level and agreement
-- dates: never the amounts, the note or the payments. The sponsors table
-- itself stays closed to everyone but the board and the Ekonom
-- (can_manage_finance()); this function is the only way in for marketing.

create or replace function public.sponsor_names(p_club_id uuid)
returns table (id uuid, name text, level text, starts_on date, ends_on date)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.name, s.level, s.starts_on, s.ends_on
  from public.board_sponsors s
  where s.club_id = p_club_id
    and public.can_manage_marketing(p_club_id)
  order by s.name;
$$;
revoke execute on function public.sponsor_names(uuid) from public, anon;
grant execute on function public.sponsor_names(uuid) to authenticated;
