-- One person, several roles (TJ, 2026-12-26): a report sent from the
-- recruitment team to the sporting director must reach the sporting
-- director's inbox even when the same person holds both roles. The inbox
-- follows the roles a report went to, not who sent it; the recruitment
-- team's side still lists what you sent under "Du har skickat".

create or replace function public.my_scout_inbox(p_team_id uuid)
returns table (submission_id uuid, read boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, exists (select 1 from public.scout_submission_reads r where r.submission_id = s.id and r.user_id = auth.uid())
  from public.scout_submissions s
  where s.team_id = p_team_id
    and public.receives_scout_submission(s.id);
$$;

-- Answering marks the answer read for the one who wrote it, unless they
-- answer a report they sent themselves (in another role): then the answer
-- waits for them as new on the recruitment team's side.
create or replace function public.reply_scout_submission(p_team_id uuid, p_submission_id uuid, p_audience text, p_message text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_club uuid := public.team_club_id(p_team_id);
  v_id uuid;
begin
  if v_club is null or not public.can_write_team(p_team_id)
    or not (public.can_direct_scouting(v_club) or public.receives_scout_submission(p_submission_id)) then
    raise exception 'Not allowed';
  end if;
  if p_audience not in ('sender', 'team') then
    raise exception 'Unknown receiver';
  end if;
  if length(trim(coalesce(p_message, ''))) = 0 then
    raise exception 'Write a reply';
  end if;
  if not exists (select 1 from public.scout_submissions where id = p_submission_id and team_id = p_team_id) then
    raise exception 'The report belongs to another team';
  end if;
  insert into public.scout_submission_replies (submission_id, team_id, audience, message, sent_by)
  values (p_submission_id, p_team_id, p_audience, trim(p_message), auth.uid())
  returning id into v_id;
  if not exists (select 1 from public.scout_submissions where id = p_submission_id and sent_by = auth.uid()) then
    insert into public.scout_submission_reply_reads (reply_id, user_id) values (v_id, auth.uid());
  end if;
  insert into public.scout_submission_reads (submission_id, user_id) values (p_submission_id, auth.uid())
  on conflict do nothing;
  update public.scout_submissions
  set read_at = coalesce(read_at, now()), read_by = coalesce(read_by, auth.uid())
  where id = p_submission_id;
  return v_id;
end;
$$;
