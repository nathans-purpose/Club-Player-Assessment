-- Taktik: positions the coach moved by hand on the pitch, with and without the
-- ball, and what each moved position is called. Slot key → {x, y} / kind.
alter table public.team_tactics
  add column layout jsonb not null default '{}'::jsonb
    check (jsonb_typeof(layout) = 'object' and pg_column_size(layout) <= 16384);
