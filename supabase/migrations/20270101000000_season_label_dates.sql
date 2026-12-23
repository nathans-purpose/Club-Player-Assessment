-- ---------------------------------------------------------------------------
-- A season's dates follow its name. Renaming the current season (for example
-- "2026" to "2027" in the season step of Kom igång) used to keep the old
-- dates, so a season called 2027 could end on 2026-12-31 and be started over
-- on new year's day. Now a new name brings matching dates, unless the same
-- change sets the dates too, and seasons that already disagree are put right.
-- ---------------------------------------------------------------------------

-- The dates a season name stands for in a team's club, or nulls for a name
-- that is not a year ("2027") or a split season ("2026/27").
create or replace function public.season_dates_for_label(p_team_id uuid, p_label text)
returns table (starts_on date, ends_on date)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_format text;
  v_month smallint;
  v_start date;
begin
  select c.season_format, c.season_start_month into v_format, v_month
  from public.clubs c join public.teams t on t.club_id = c.id where t.id = p_team_id;
  if p_label ~ '^\d{4}$' then
    -- "2027" in a split club is read as 2027/28.
    v_start := make_date(p_label::int, case when v_format = 'split' then v_month else 1 end, 1);
  elsif p_label ~ '^\d{4}/\d{2}$' then
    v_start := make_date(substr(p_label, 1, 4)::int, case when v_format = 'split' then v_month else 7 end, 1);
  else
    return;
  end if;
  return query select v_start, (v_start + interval '1 year' - interval '1 day')::date;
end;
$$;

revoke execute on function public.season_dates_for_label(uuid, text) from public, anon, authenticated;

create or replace function public.set_season_dates_from_label()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_starts date;
  v_ends date;
begin
  if tg_op = 'INSERT' then
    if new.starts_on is not null then
      return new;
    end if;
  elsif new.label is not distinct from old.label
     or new.starts_on is distinct from old.starts_on
     or new.ends_on is distinct from old.ends_on then
    -- Same name, or the dates were set on purpose in the same change.
    return new;
  end if;
  select d.starts_on, d.ends_on into v_starts, v_ends from public.season_dates_for_label(new.team_id, new.label) d;
  if v_starts is not null then
    new.starts_on := v_starts;
    new.ends_on := v_ends;
  end if;
  return new;
end;
$$;

drop trigger if exists seasons_dates_from_label on public.seasons;
create trigger seasons_dates_from_label
  before insert or update of label on public.seasons
  for each row execute function public.set_season_dates_from_label();

-- Open seasons whose name and dates disagree get the dates of their name.
update public.seasons s
set starts_on = d.starts_on, ends_on = d.ends_on
from public.seasons x
cross join lateral public.season_dates_for_label(x.team_id, x.label) d
where x.id = s.id
  and s.closed_at is null
  and s.starts_on is not null
  and s.starts_on <> d.starts_on;
