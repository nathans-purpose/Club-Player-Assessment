-- Replies to reports (TJ, 2026-12-26): the sporting director answers a report
-- the recruitment team sent under Scouting › Rapporter, and picks whether the
-- answer goes only to the one who sent the report or to the whole recruitment
-- team. The answer shows up under Nya for each receiver and moves to Lästa
-- when that person has read it, so every receiver has a read mark of their
-- own.

create table public.scout_submission_replies (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.scout_submissions (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  audience text not null check (audience in ('sender', 'team')),
  message text not null check (length(trim(message)) between 1 and 2000),
  sent_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index scout_submission_replies_submission_idx on public.scout_submission_replies (submission_id, created_at);
create index scout_submission_replies_team_idx on public.scout_submission_replies (team_id, created_at desc);

create table public.scout_submission_reply_reads (
  reply_id uuid not null references public.scout_submission_replies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (reply_id, user_id)
);

-- Whether the signed-in person receives a reply: the one who sent the report
-- always, the whole recruitment team when the reply went to the team.
create or replace function public.receives_scout_reply(p_reply_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.scout_submission_replies r
    join public.scout_submissions s on s.id = r.submission_id
    where r.id = p_reply_id
      and public.can_read_team(r.team_id)
      and (
        s.sent_by = auth.uid()
        or (r.audience = 'team' and public.is_scout_member(public.team_club_id(r.team_id), auth.uid()))
      )
  );
$$;

-- A report the sporting director answered to the whole team is shown to the
-- team with the answer, so they know what it is about.
create or replace function public.scout_submission_shared_with_me(p_submission_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.scout_submission_replies r
    where r.submission_id = p_submission_id and r.audience = 'team'
      and public.can_read_team(r.team_id)
      and public.is_scout_member(public.team_club_id(r.team_id), auth.uid())
  );
$$;

drop policy scout_submissions_select on public.scout_submissions;
create policy scout_submissions_select on public.scout_submissions for select to authenticated
  using (
    public.can_lead_scouting(public.team_club_id(team_id))
    or (sent_by = auth.uid() and public.can_read_team(team_id))
    or public.scout_submission_shared_with_me(id)
  );

alter table public.scout_submission_replies enable row level security;
alter table public.scout_submission_reply_reads enable row level security;

-- Those who read the reports (sporting director, board, admins, head scout)
-- see every reply; others see the replies they receive.
create policy scout_submission_replies_select on public.scout_submission_replies for select to authenticated
  using (
    public.can_lead_scouting(public.team_club_id(team_id))
    or public.receives_scout_reply(id)
  );

create policy scout_submission_reply_reads_select on public.scout_submission_reply_reads for select to authenticated
  using (user_id = auth.uid());

revoke all on public.scout_submission_replies, public.scout_submission_reply_reads from anon;
grant select on public.scout_submission_replies, public.scout_submission_reply_reads to authenticated;

-- The sporting director answers a report. Answering also marks the report read.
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
  if v_club is null or not public.can_direct_scouting(v_club) or not public.can_write_team(p_team_id) then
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
  -- The one who writes the reply has read it.
  insert into public.scout_submission_reply_reads (reply_id, user_id) values (v_id, auth.uid());
  update public.scout_submissions
  set read_at = coalesce(read_at, now()), read_by = coalesce(read_by, auth.uid())
  where id = p_submission_id;
  return v_id;
end;
$$;

-- A receiver marks a reply read (or unread again). p_id null marks every
-- reply the person receives in the team read.
create or replace function public.set_scout_reply_read(p_team_id uuid, p_id uuid, p_read boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.team_club_id(p_team_id) is null or not public.can_read_team(p_team_id) then
    raise exception 'Not allowed';
  end if;
  if p_id is not null and not public.receives_scout_reply(p_id) then
    raise exception 'Not allowed';
  end if;
  if not p_read then
    delete from public.scout_submission_reply_reads where reply_id = p_id and user_id = auth.uid();
    return;
  end if;
  insert into public.scout_submission_reply_reads (reply_id, user_id)
  select r.id, auth.uid()
  from public.scout_submission_replies r
  where r.team_id = p_team_id
    and (p_id is null or r.id = p_id)
    and public.receives_scout_reply(r.id)
  on conflict do nothing;
end;
$$;

revoke execute on function
  public.scout_submission_shared_with_me(uuid),
  public.receives_scout_reply(uuid),
  public.reply_scout_submission(uuid, uuid, text, text),
  public.set_scout_reply_read(uuid, uuid, boolean)
from public, anon;
grant execute on function
  public.scout_submission_shared_with_me(uuid),
  public.receives_scout_reply(uuid),
  public.reply_scout_submission(uuid, uuid, text, text),
  public.set_scout_reply_read(uuid, uuid, boolean)
to authenticated;
