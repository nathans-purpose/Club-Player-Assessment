-- Tabell (TJ, 2026-12-24): the team's league and cup tables, fetched from
-- Svenska Fotbollförbundet's club API (FOGIS) with a key the club applies for
-- itself, or put in by hand. An optional part of the app: it is off until an
-- admin turns it on, at club creation or later, so clubs that don't want it
-- see no Tabell anywhere.
--
-- Nothing about people is fetched or stored here: only team names, numbers and
-- match dates. The API's referee contact details are dropped before saving.

-- 1. The part itself. Off by default: unlike the other parts, existing and new
-- clubs don't get it until an admin chooses it.
alter table public.clubs drop constraint if exists clubs_features_check;
alter table public.clubs
  add constraint clubs_features_check
    check (features <@ array['scouting', 'training', 'match', 'season', 'tactics', 'table']::text[]);

-- 2. Which FOGIS team a team is (the API's teamId), so its tables can be fetched.
alter table public.teams
  add column fogis_team_id integer check (fogis_team_id > 0);
comment on column public.teams.fogis_team_id is
  'The team''s id in Svenska Fotbollförbundet''s FOGIS, for fetching its tables (Inställningar › Tabell).';

-- 3. The club's link to the API. The key itself lives in Supabase Vault,
-- encrypted; this row only points at it. Only admins see the row, and only
-- through the functions below can the key be set, read or removed.
create table public.fogis_links (
  club_id uuid primary key references public.clubs (id) on delete cascade,
  fogis_club_id integer check (fogis_club_id > 0),
  fogis_club_name text check (length(fogis_club_name) <= 120),
  key_secret_id uuid,
  -- The key's last four characters, so the admin can recognise it.
  key_hint text check (length(key_hint) <= 4),
  checked_at timestamptz,
  synced_at timestamptz,
  sync_error text check (length(sync_error) <= 300),
  updated_at timestamptz not null default now()
);

alter table public.fogis_links enable row level security;
create policy fogis_links_select on public.fogis_links for select to authenticated
  using (public.is_club_admin(club_id));
-- After a fetch the server notes when it ran and any error; nothing else changes here.
create policy fogis_links_update on public.fogis_links for update to authenticated
  using (public.is_club_admin(club_id))
  with check (public.is_club_admin(club_id));
-- Never the pointer to the key: it is set only by set_fogis_key().
revoke all on public.fogis_links from public, anon, authenticated;
grant select on public.fogis_links to authenticated;
grant update (synced_at, sync_error, fogis_club_id, fogis_club_name, checked_at) on public.fogis_links to authenticated;

create trigger set_updated_at before update on public.fogis_links
  for each row execute function public.set_updated_at();

/** Saves (or replaces) the club's API key in Vault. Admins only. */
create or replace function public.set_fogis_key(p_club_id uuid, p_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret uuid;
  v_key text := trim(coalesce(p_key, ''));
begin
  if not public.is_club_admin(p_club_id) then
    raise exception 'Only an admin can set the club''s key' using errcode = '42501';
  end if;
  if length(v_key) not between 8 and 200 then
    raise exception 'The key must be 8–200 characters' using errcode = '22023';
  end if;
  select key_secret_id into v_secret from public.fogis_links where club_id = p_club_id;
  if v_secret is null then
    v_secret := vault.create_secret(v_key, 'fogis_' || p_club_id::text, 'FOGIS club API key');
  else
    perform vault.update_secret(v_secret, v_key);
  end if;
  insert into public.fogis_links (club_id, key_secret_id, key_hint, checked_at, sync_error)
  values (p_club_id, v_secret, right(v_key, 4), null, null)
  on conflict (club_id) do update
    set key_secret_id = excluded.key_secret_id, key_hint = excluded.key_hint, checked_at = null, sync_error = null;
end;
$$;

/** The club's API key, for the server to call the API with. Admins only; the app never shows it. */
create or replace function public.fogis_key(p_club_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_key text;
begin
  if not public.is_club_admin(p_club_id) then
    return null;
  end if;
  select s.decrypted_secret into v_key
  from public.fogis_links l
  join vault.decrypted_secrets s on s.id = l.key_secret_id and s.name = 'fogis_' || p_club_id::text
  where l.club_id = p_club_id;
  return v_key;
end;
$$;

/** Removes the key and the link. The tables already fetched stay. Admins only. */
create or replace function public.remove_fogis_key(p_club_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret uuid;
begin
  if not public.is_club_admin(p_club_id) then
    raise exception 'Only an admin can remove the club''s key' using errcode = '42501';
  end if;
  delete from public.fogis_links where club_id = p_club_id returning key_secret_id into v_secret;
  if v_secret is not null then
    delete from vault.secrets where id = v_secret;
  end if;
end;
$$;

revoke execute on function public.set_fogis_key(uuid, text) from public, anon;
revoke execute on function public.fogis_key(uuid) from public, anon;
revoke execute on function public.remove_fogis_key(uuid) from public, anon;
grant execute on function public.set_fogis_key(uuid, text) to authenticated;
grant execute on function public.fogis_key(uuid) to authenticated;
grant execute on function public.remove_fogis_key(uuid) to authenticated;

-- 4. The tables, per team and season. A league or a cup's group has rows; a
-- knockout cup has only its matches (games). Rows are kept as they were
-- fetched or typed in, so a past season keeps its final table.
create table public.league_tables (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  season_id uuid not null references public.seasons (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  kind text not null default 'league' check (kind in ('league', 'cup')),
  source text not null default 'manual' check (source in ('fogis', 'manual')),
  fogis_competition_id integer check (fogis_competition_id > 0),
  -- Shown on Tabell and Hem; the admin picks which of the team's competitions.
  shown boolean not null default true,
  sort_order integer not null default 0,
  -- [{ position, team, played, wins, draws, losses, goalsFor, goalsAgainst, points, own }]
  rows jsonb not null default '[]'::jsonb check (jsonb_typeof(rows) = 'array' and jsonb_array_length(rows) <= 40),
  -- A knockout cup's matches: [{ round, date, home, away, homeGoals, awayGoals }]
  games jsonb not null default '[]'::jsonb check (jsonb_typeof(games) = 'array' and jsonb_array_length(games) <= 40),
  promoted smallint not null default 0 check (promoted between 0 and 20),
  relegated smallint not null default 0 check (relegated between 0 and 20),
  fetched_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (season_id, fogis_competition_id)
);
create index league_tables_team_season_idx on public.league_tables (team_id, season_id, sort_order);

comment on table public.league_tables is
  'Tabell: league and cup tables per team and season, from FOGIS or typed in. Team names and numbers only, no people.';

create trigger set_updated_at before update on public.league_tables
  for each row execute function public.set_updated_at();

-- The season must be the team's own.
create or replace function public.check_league_table_season()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.seasons s where s.id = new.season_id and s.team_id = new.team_id) then
    raise exception 'The season belongs to another team';
  end if;
  return new;
end;
$$;
create trigger check_league_table_season before insert or update on public.league_tables
  for each row execute function public.check_league_table_season();

alter table public.league_tables enable row level security;
-- Everyone in the club reads the tables, the board too (TJ).
create policy league_tables_select on public.league_tables for select to authenticated
  using (public.is_club_member(public.team_club_id(team_id)));
create policy league_tables_insert on public.league_tables for insert to authenticated
  with check (public.is_club_admin(public.team_club_id(team_id)));
create policy league_tables_update on public.league_tables for update to authenticated
  using (public.is_club_admin(public.team_club_id(team_id)))
  with check (public.is_club_admin(public.team_club_id(team_id)));
create policy league_tables_delete on public.league_tables for delete to authenticated
  using (public.is_club_admin(public.team_club_id(team_id)));
grant select, insert, update, delete on public.league_tables to authenticated;
