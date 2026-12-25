-- Injuries and illness, with an approximate time away (TJ 2026-12-25).
--
-- Until now the app stored only whether a player can play (player_availability).
-- Clubs now may also record why a player is out, so medical staff get help with
-- how long such an injury usually takes. An injury or an illness is health data
-- (GDPR article 9), and many players are under 18, so:
--
--   * Only members whose staff role has the 'medical' area read or write the
--     details. Not admins, not coaches: they see the status and the expected
--     return date on player_availability, never the reason. An admin who also
--     does the medical work gives themselves the medical role, so it is visible
--     in Inställningar who can read injuries.
--   * Nothing is stored before the player has agreed (or a guardian, for
--     players under 16). The legal ground is explicit consent, article 9.2 a.
--     Withdrawing it deletes every injury of that player at once.
--   * An injury is deleted 12 months after the player is back
--     (purge_old_injuries), and at once with the player.

-- ---------------------------------------------------------------------------
-- When the player is expected back: readable by every member, no reason.
-- ---------------------------------------------------------------------------

alter table public.player_availability
  add column expected_back date;

-- ---------------------------------------------------------------------------
-- Access helper
-- ---------------------------------------------------------------------------

create or replace function public.can_read_health(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_staff_area(p_club_id, array['medical']);
$$;

-- Per player: the medical role, and the player's team must be one the member
-- may see (a member limited to U19 does not read Herr's injuries).
create or replace function public.can_read_player_health(p_player_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.can_read_health(t.club_id) and public.can_read_team(t.id)
  from public.players p
  join public.teams t on t.id = p.team_id
  where p.id = p_player_id;
$$;

-- ---------------------------------------------------------------------------
-- Consent
-- ---------------------------------------------------------------------------

create table public.player_health_consents (
  player_id uuid primary key references public.players (id) on delete cascade,
  -- 'player' when the player agreed, 'guardian' when a parent or guardian did.
  given_by text not null check (given_by in ('player', 'guardian')),
  given_on date not null default current_date,
  recorded_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Injuries and illness
-- ---------------------------------------------------------------------------

create table public.player_injuries (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players (id) on delete cascade,
  kind text not null check (kind in ('injury', 'illness')),
  -- A key from the app's list (lib/staff-tabs/injuries.ts), or 'other'.
  type_key text not null check (type_key ~ '^[a-z0-9_]{1,40}$'),
  -- Own name when type_key = 'other'.
  label text check (length(label) between 1 and 80),
  side text check (side in ('left', 'right')),
  note text check (length(note) <= 500),
  started_on date not null default current_date,
  expected_back date,
  -- Back in full training. Null while the player is still out.
  back_on date,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (type_key <> 'other' or label is not null),
  check (expected_back is null or expected_back >= started_on),
  check (back_on is null or back_on >= started_on)
);
create index player_injuries_player_id_idx on public.player_injuries (player_id, started_on desc);

create trigger player_injuries_updated_at before update on public.player_injuries
  for each row execute function public.set_updated_at();

-- No consent, no injury.
create or replace function public.require_health_consent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.player_health_consents c where c.player_id = new.player_id) then
    raise exception 'The player has not agreed to injuries being recorded';
  end if;
  if tg_op = 'UPDATE' and new.player_id <> old.player_id then
    raise exception 'An injury cannot move to another player';
  end if;
  return new;
end;
$$;

create trigger player_injuries_consent before insert or update on public.player_injuries
  for each row execute function public.require_health_consent();

-- Withdrawn consent: the injuries go too.
create or replace function public.drop_injuries_without_consent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.player_injuries where player_id = old.player_id;
  return old;
end;
$$;

create trigger player_health_consents_withdrawn after delete on public.player_health_consents
  for each row execute function public.drop_injuries_without_consent();

-- Injuries 12 months after the player came back are deleted. Called when the
-- medical page opens, like purge_closed_scouted_players.
create or replace function public.purge_old_injuries(p_team_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if not (public.can_read_health(public.team_club_id(p_team_id)) and public.can_read_team(p_team_id)) then
    return 0;
  end if;
  delete from public.player_injuries i
  using public.players p
  where p.id = i.player_id
    and p.team_id = p_team_id
    and i.back_on is not null
    and i.back_on < current_date - interval '12 months';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Read-only team members cannot write here either.
create trigger player_injuries_team_write before insert or update or delete on public.player_injuries
  for each row execute function public.guard_team_write('player', 'player_id');
create trigger player_health_consents_team_write before insert or update or delete on public.player_health_consents
  for each row execute function public.guard_team_write('player', 'player_id');

-- ---------------------------------------------------------------------------
-- Row level security: medical staff only
-- ---------------------------------------------------------------------------

alter table public.player_health_consents enable row level security;
alter table public.player_injuries enable row level security;

create policy player_health_consents_all on public.player_health_consents for all to authenticated
  using (coalesce(public.can_read_player_health(player_id), false))
  with check (coalesce(public.can_read_player_health(player_id), false));

create policy player_injuries_all on public.player_injuries for all to authenticated
  using (coalesce(public.can_read_player_health(player_id), false))
  with check (coalesce(public.can_read_player_health(player_id), false));

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke all on public.player_health_consents, public.player_injuries from anon;
grant select, insert, update, delete on public.player_health_consents, public.player_injuries to authenticated;

revoke execute on function
  public.can_read_health(uuid),
  public.can_read_player_health(uuid),
  public.purge_old_injuries(uuid)
  from public, anon;
grant execute on function
  public.can_read_health(uuid),
  public.can_read_player_health(uuid),
  public.purge_old_injuries(uuid)
  to authenticated;
revoke execute on function
  public.require_health_consent(),
  public.drop_injuries_without_consent()
  from public, anon, authenticated;
