-- An optional short name for the club, such as SFC for Solna FC. Where the app
-- names our side in a match it shows this, or the club's name when it is empty.
-- Admins change it (clubs_update).

alter table public.clubs
  add column short_name text
    check (short_name is null or (char_length(short_name) between 2 and 5 and short_name !~ '[[:space:][:punct:]]'));

comment on column public.clubs.short_name is
  'Optional short name (2–5 letters or digits, e.g. SFC). Shown instead of the club name in match titles.';
