-- Taktik: the team's tactics. A tactic has a formation with and without the
-- ball (starting from the playing idea), a role per position, the starting
-- eleven and the bench, and drawn situations on a tactics board (runs, passes,
-- zones and notes, step by step). A team can keep several tactics, e.g. one
-- for home matches and one against stronger opponents.
--
-- Everyone in the club reads the tactics; coaches, analysts, sporting
-- directors and admins change them. Players are stored by id only; a player
-- who leaves the squad simply drops out of the lineup when it is read.

create or replace function public.can_write_tactics(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_club_admin(p_club_id)
    or public.has_staff_area(p_club_id, array['coaching', 'analysis', 'sporting']);
$$;

create table public.team_tactics (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  formation_in text not null check (length(formation_in) between 3 and 12),
  formation_out text not null check (length(formation_out) between 3 and 12),
  mentality text not null default 'balanced' check (mentality in ('cautious', 'balanced', 'attacking')),
  -- Slot key → player id, e.g. {"gk": "…", "lcb": "…"}.
  lineup jsonb not null default '{}'::jsonb check (jsonb_typeof(lineup) = 'object'),
  -- Slot key → tactical role key, where the tactic differs from the playing idea.
  roles jsonb not null default '{}'::jsonb check (jsonb_typeof(roles) = 'object'),
  -- Player ids in bench order.
  bench jsonb not null default '[]'::jsonb check (jsonb_typeof(bench) = 'array' and jsonb_array_length(bench) <= 9),
  -- The tactics board: situations, each with steps of positions, arrows, zones and notes.
  situations jsonb not null default '[]'::jsonb check (jsonb_typeof(situations) = 'array' and pg_column_size(situations) <= 262144),
  notes text check (length(notes) <= 2000),
  sort_order integer not null default 0,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index team_tactics_team_id_idx on public.team_tactics (team_id, sort_order, created_at);

create trigger set_updated_at before update on public.team_tactics
  for each row execute function public.set_updated_at();

-- Who changed it last, and a tactic never moves to another team.
create or replace function public.stamp_team_tactic()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.team_id <> old.team_id then
    raise exception 'A tactic cannot move to another team';
  end if;
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;

create trigger stamp_team_tactic before insert or update on public.team_tactics
  for each row execute function public.stamp_team_tactic();

alter table public.team_tactics enable row level security;

create policy team_tactics_select on public.team_tactics for select to authenticated
  using (public.is_club_member(public.team_club_id(team_id)));
create policy team_tactics_insert on public.team_tactics for insert to authenticated
  with check (public.can_write_tactics(public.team_club_id(team_id)));
create policy team_tactics_update on public.team_tactics for update to authenticated
  using (public.can_write_tactics(public.team_club_id(team_id)))
  with check (public.can_write_tactics(public.team_club_id(team_id)));
create policy team_tactics_delete on public.team_tactics for delete to authenticated
  using (public.can_write_tactics(public.team_club_id(team_id)));

revoke all on public.team_tactics from anon;
grant select, insert, update, delete on public.team_tactics to authenticated;

revoke execute on function public.can_write_tactics(uuid) from public, anon;
grant execute on function public.can_write_tactics(uuid) to authenticated;

-- Taktik is a part the club can turn off, like Scouting or Match. It is new,
-- so every club gets it turned on; new clubs too, until an admin chooses.
alter table public.clubs drop constraint if exists clubs_features_check;
alter table public.clubs
  add constraint clubs_features_check
    check (features <@ array['scouting', 'training', 'match', 'season', 'tactics']::text[]);
alter table public.clubs
  alter column features set default array['scouting', 'training', 'match', 'season', 'tactics']::text[];
update public.clubs set features = features || array['tactics']::text[] where not ('tactics' = any (features));
