-- Player card per position: for a team with a requirement profile
-- (position_profiles), the card asks the attributes of the player's position,
-- e.g. heading for a centre-back, instead of the shared categories. Each is a
-- leader's 1–10 score saved with the rest of the assessment.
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

-- save_assessment: as before, plus the attribute scores. A new parameter means
-- a new signature, so the old function is dropped first; callers that leave
-- the parameter out keep working through its default.
drop function public.save_assessment(uuid, uuid, boolean, text, jsonb, jsonb, jsonb);

create or replace function public.save_assessment(
  p_season_id uuid,
  p_player_id uuid,
  p_submit boolean,
  p_comment text,
  p_scores jsonb,
  p_positions jsonb,
  p_attendance jsonb,
  p_attribute_scores jsonb default null
)
returns table (assessment_id uuid, status text)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_status text;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;

  select a.id, a.status into v_id, v_status
  from public.assessments a
  where a.season_id = p_season_id and a.player_id = p_player_id and a.leader_id = auth.uid()
  for update;

  if v_status = 'submitted' and not p_submit then
    raise exception 'A submitted assessment changes only when it is submitted again';
  end if;
  if v_status = 'skipped' and not p_submit then
    raise exception 'A skipped player is not assessed until the skip is undone';
  end if;

  if v_id is null then
    insert into public.assessments (season_id, player_id, leader_id, status, comment)
    values (p_season_id, p_player_id, auth.uid(), 'draft', nullif(trim(p_comment), ''))
    returning id into v_id;
  else
    update public.assessments a set comment = nullif(trim(p_comment), '') where a.id = v_id;
  end if;

  -- Replace the answers on active categories; keep history on inactive ones.
  delete from public.assessment_scores s
  using public.categories c
  where s.assessment_id = v_id
    and c.id = s.category_id
    and c.is_active
    and (
      s.subcategory_id is null
      or exists (select 1 from public.subcategories sc where sc.id = s.subcategory_id and sc.is_active)
    );

  insert into public.assessment_scores (assessment_id, category_id, subcategory_id, score)
  select v_id, (r ->> 'category_id')::uuid, (r ->> 'subcategory_id')::uuid, (r ->> 'score')::smallint
  from jsonb_array_elements(coalesce(p_scores, '[]'::jsonb)) as r
  where exists (select 1 from public.categories c where c.id = (r ->> 'category_id')::uuid and c.is_active)
    and (
      r ->> 'subcategory_id' is null
      or exists (
        select 1 from public.subcategories sc
        where sc.id = (r ->> 'subcategory_id')::uuid and sc.is_active
      )
    );

  delete from public.assessment_positions p where p.assessment_id = v_id;
  insert into public.assessment_positions (assessment_id, position_code, level)
  select v_id, r ->> 'position_code', (r ->> 'level')::smallint
  from jsonb_array_elements(coalesce(p_positions, '[]'::jsonb)) as r;

  delete from public.assessment_attendance aa where aa.assessment_id = v_id;
  insert into public.assessment_attendance (assessment_id, phase_id, value)
  select v_id, (r ->> 'phase_id')::uuid, (r ->> 'value')::smallint
  from jsonb_array_elements(coalesce(p_attendance, '[]'::jsonb)) as r;

  -- Attribute scores: null leaves them as they are (older callers), an array
  -- replaces them all.
  if p_attribute_scores is not null then
    delete from public.assessment_attribute_scores s where s.assessment_id = v_id;
    insert into public.assessment_attribute_scores (assessment_id, attribute_key, score)
    select v_id, r ->> 'attribute_key', (r ->> 'score')::smallint
    from jsonb_array_elements(p_attribute_scores) as r;
  end if;

  if p_submit then
    update public.assessments a set status = 'submitted' where a.id = v_id;
  end if;

  return query
  select a.id, a.status from public.assessments a where a.id = v_id;
end;
$$;

revoke execute on function public.save_assessment(uuid, uuid, boolean, text, jsonb, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.save_assessment(uuid, uuid, boolean, text, jsonb, jsonb, jsonb, jsonb) to authenticated;

revoke all on public.assessment_attribute_scores from anon;
grant select, insert, update, delete on public.assessment_attribute_scores to authenticated;

