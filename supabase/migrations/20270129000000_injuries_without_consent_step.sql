-- TJ 2026-12-25: no "Fråga först" step in the app. Medical staff record an
-- injury straight away; how the club informs players and on what legal ground
-- it keeps health data is the club's own business, outside the app.
--
-- Unchanged: only the medical role (with access to the player's team) reads
-- or writes injuries, injuries go 12 months after the player is back
-- (purge_old_injuries), and medical staff can delete all of a player's
-- injuries at once (a plain delete under the same RLS policy).

drop trigger player_injuries_consent on public.player_injuries;
drop trigger player_health_consents_withdrawn on public.player_health_consents;
drop function public.require_health_consent();
drop function public.drop_injuries_without_consent();
drop table public.player_health_consents;

-- An injury still cannot move to another player.
create or replace function public.keep_injury_player()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.player_id <> old.player_id then
    raise exception 'An injury cannot move to another player';
  end if;
  return new;
end;
$$;

create trigger player_injuries_keep_player before update on public.player_injuries
  for each row execute function public.keep_injury_player();

revoke execute on function public.keep_injury_player() from public, anon, authenticated;
