-- Which parts of the app a club uses. A club without a scout can turn
-- Scouting off, one without a fitness coach Träning, and so on. Turning a part
-- off only hides it (menu, Hem, notices, its pages); everything already saved
-- stays and comes back when the part is turned on again.
--
-- Trupp, Hem, Notiser and Spelidé are the core and always on. Existing clubs,
-- and new clubs until an admin chooses, have every part on, as before.

alter table public.clubs
  add column features text[] not null
    default array['scouting', 'training', 'match', 'season']::text[]
    check (features <@ array['scouting', 'training', 'match', 'season']::text[]);

comment on column public.clubs.features is
  'Optional parts of the app the club uses: scouting, training, match, season. Admins change it (clubs_update).';
