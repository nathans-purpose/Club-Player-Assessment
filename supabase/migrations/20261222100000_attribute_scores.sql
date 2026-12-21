-- Player card per position: a leader's 1–10 score of one attribute of the
-- requirement profile (position_profiles), e.g. heading for a centre-back.
-- Attribute keys are defined in the app (lib/playing-idea/attributes.ts).
-- Scores belong to the leader's assessment of the player, so the same rules
-- apply: drafts are private, submitted assessments are read by the club.

create table public.assessment_attribute_scores (
  assessment_id uuid not null references public.assessments (id) on delete cascade,
  attribute_key text not null check (attribute_key ~ '^[a-z0-9_]{1,40}$'),
  score smallint not null check (score between 1 and 10),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (assessment_id, attribute_key)
);

create trigger set_updated_at before update on public.assessment_attribute_scores
  for each row execute function public.set_updated_at();

alter table public.assessment_attribute_scores enable row level security;

create policy assessment_attribute_scores_select on public.assessment_attribute_scores
  for select to authenticated
  using (public.can_read_assessment(assessment_id));
create policy assessment_attribute_scores_write on public.assessment_attribute_scores
  for all to authenticated
  using (public.owns_assessment(assessment_id))
  with check (public.owns_assessment(assessment_id));

-- Sets (or with a null score, clears) one attribute score on the caller's
-- assessment of a player, creating a draft assessment when there is none.
-- A submitted assessment keeps its status: attribute scores are added to it.
create or replace function public.save_attribute_score(
  p_season_id uuid,
  p_player_id uuid,
  p_attribute_key text,
  p_score smallint
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_status text;
begin
  select a.id, a.status into v_id, v_status
  from public.assessments a
  where a.season_id = p_season_id and a.player_id = p_player_id and a.leader_id = auth.uid();

  if v_id is null then
    if p_score is null then
      return;
    end if;
    insert into public.assessments (season_id, player_id)
    values (p_season_id, p_player_id)
    returning id into v_id;
  elsif v_status = 'skipped' then
    raise exception 'The player is skipped';
  end if;

  if p_score is null then
    delete from public.assessment_attribute_scores
    where assessment_id = v_id and attribute_key = p_attribute_key;
  else
    insert into public.assessment_attribute_scores (assessment_id, attribute_key, score)
    values (v_id, p_attribute_key, p_score)
    on conflict (assessment_id, attribute_key) do update set score = excluded.score;
  end if;
end;
$$;

revoke all on public.assessment_attribute_scores from anon;
grant select, insert, update, delete on public.assessment_attribute_scores to authenticated;

revoke execute on function public.save_attribute_score(uuid, uuid, text, smallint) from public, anon;
grant execute on function public.save_attribute_score(uuid, uuid, text, smallint) to authenticated;
