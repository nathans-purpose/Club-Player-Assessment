-- Send reports internally (TJ, 2026-12-26). "Skicka till sportchefen"
-- becomes "Skicka internt": the recruitment team picks who gets a report or
-- an analysis, among the departments at the recruitment team's level and
-- above (the board, the sporting director, roles the club has made at those
-- levels) plus the head coach and the coaching team. A receiver can answer
-- the sender and pass the report on, for example the sporting director to
-- the head coach. Every receiver has a read mark of their own.
--
-- A recipient is a staff role: everyone who holds it gets the report.

-- Roles a report can go to.
create or replace function public.scout_recipient_role_ids(p_club_id uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select r.id from public.staff_roles r
  where r.club_id = p_club_id
    and r.area <> 'scouting'
    and (r.level <= 2 or r.area = 'coaching');
$$;

create table public.scout_submission_recipients (
  submission_id uuid not null references public.scout_submissions (id) on delete cascade,
  staff_role_id uuid not null references public.staff_roles (id) on delete cascade,
  -- The sender, or whoever passed the report on.
  added_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (submission_id, staff_role_id)
);
create index scout_submission_recipients_role_idx on public.scout_submission_recipients (staff_role_id);

create table public.scout_submission_reads (
  submission_id uuid not null references public.scout_submissions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (submission_id, user_id)
);

-- Reports sent so far went to the sporting director (or, without one, the board).
insert into public.scout_submission_recipients (submission_id, staff_role_id, added_by, created_at)
select s.id, r.id, s.sent_by, s.created_at
from public.scout_submissions s
join public.teams t on t.id = s.team_id
join public.staff_roles r on r.club_id = t.club_id
where r.area = 'sporting'
   or (r.area = 'board' and not exists (select 1 from public.staff_roles x where x.club_id = t.club_id and x.area = 'sporting'))
on conflict do nothing;
insert into public.scout_submission_reads (submission_id, user_id, read_at)
select id, read_by, read_at from public.scout_submissions where read_by is not null
on conflict do nothing;

-- Whether the signed-in person got a report: it went to a role they hold.
create or replace function public.receives_scout_submission(p_submission_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.scout_submission_recipients x
    join public.scout_submissions s on s.id = x.submission_id
    where x.submission_id = p_submission_id
      and public.can_read_team(s.team_id)
      and x.staff_role_id in (select public.member_staff_role_ids(public.team_club_id(s.team_id), auth.uid()))
  );
$$;

-- The signed-in person's inbox in a team: reports sent to them, and whether
-- they have read each. Never what they sent themselves.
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
    and s.sent_by is distinct from auth.uid()
    and public.receives_scout_submission(s.id);
$$;

-- Whether the signed-in member holds a role reports can go to.
create or replace function public.can_receive_scout_submissions(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.scout_recipient_role_ids(p_club_id) x
    where x in (select public.member_staff_role_ids(p_club_id, auth.uid()))
  );
$$;

-- The roles a report can go to, with how many people hold each.
create or replace function public.scout_recipient_options(p_club_id uuid)
returns table (id uuid, key text, name text, level smallint, area text, members integer)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.key, r.name, r.level, r.area,
    (select count(distinct m.user_id)::integer from (
       select user_id from public.club_members where club_id = p_club_id and staff_role_id = r.id
       union
       select user_id from public.club_member_roles where club_id = p_club_id and staff_role_id = r.id
     ) m)
  from public.staff_roles r
  where r.id in (select public.scout_recipient_role_ids(p_club_id))
    and public.is_club_member(p_club_id)
  order by r.level, r.sort_order, r.name;
$$;

-- Who sees a report: those who lead scouting, the sender, the receivers, and
-- the recruitment team when the answer went to the whole team.
drop policy scout_submissions_select on public.scout_submissions;
create policy scout_submissions_select on public.scout_submissions for select to authenticated
  using (
    public.can_lead_scouting(public.team_club_id(team_id))
    or (sent_by = auth.uid() and public.can_read_team(team_id))
    or public.receives_scout_submission(id)
    or public.scout_submission_shared_with_me(id)
  );

-- Receivers also see the answers on a report they got.
drop policy scout_submission_replies_select on public.scout_submission_replies;
create policy scout_submission_replies_select on public.scout_submission_replies for select to authenticated
  using (
    public.can_lead_scouting(public.team_club_id(team_id))
    or public.receives_scout_reply(id)
    or public.receives_scout_submission(submission_id)
  );

alter table public.scout_submission_recipients enable row level security;
alter table public.scout_submission_reads enable row level security;

-- Recipients are seen by everyone who sees the report.
create policy scout_submission_recipients_select on public.scout_submission_recipients for select to authenticated
  using (exists (select 1 from public.scout_submissions s where s.id = submission_id));
-- Read marks: your own, and the sender sees who has read their report.
create policy scout_submission_reads_select on public.scout_submission_reads for select to authenticated
  using (
    user_id = auth.uid()
    or exists (select 1 from public.scout_submissions s where s.id = submission_id and s.sent_by = auth.uid())
    or exists (select 1 from public.scout_submissions s where s.id = submission_id and public.can_lead_scouting(public.team_club_id(s.team_id)))
  );

revoke all on public.scout_submission_recipients, public.scout_submission_reads from anon;
grant select on public.scout_submission_recipients, public.scout_submission_reads to authenticated;

-- Send a report internally, to one or more roles.
drop function public.send_scout_submission(uuid, text, text, text, uuid, uuid, uuid);
create or replace function public.send_scout_submission(
  p_team_id uuid,
  p_kind text,
  p_title text,
  p_message text default null,
  p_scouted_player_id uuid default null,
  p_scout_report_id uuid default null,
  p_opponent_report_id uuid default null,
  p_recipient_role_ids uuid[] default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_club uuid := public.team_club_id(p_team_id);
  v_roles uuid[];
  v_id uuid;
begin
  if v_club is null
    or not (public.can_scout(v_club) or public.can_scout_opponents(v_club))
    or not public.can_write_team(p_team_id) then
    raise exception 'Not allowed';
  end if;
  if p_kind not in ('player', 'opponent', 'analysis') then
    raise exception 'Unknown kind';
  end if;
  if p_kind = 'opponent' and p_opponent_report_id is null and length(trim(coalesce(p_message, ''))) = 0 then
    raise exception 'Pick a report or write the analysis';
  end if;
  if p_scouted_player_id is not null
    and not exists (select 1 from public.scouted_players where id = p_scouted_player_id and team_id = p_team_id) then
    raise exception 'The player belongs to another team';
  end if;
  if p_scout_report_id is not null and not exists (
    select 1 from public.scout_reports r
    join public.scouted_players p on p.id = r.scouted_player_id
    where r.id = p_scout_report_id and p.team_id = p_team_id
      and (p_scouted_player_id is null or p.id = p_scouted_player_id)
  ) then
    raise exception 'The report belongs to another player';
  end if;
  if p_opponent_report_id is not null
    and not exists (select 1 from public.opponent_reports where id = p_opponent_report_id and team_id = p_team_id) then
    raise exception 'The report belongs to another team';
  end if;
  -- Without a choice the report goes to the sporting director, as before.
  v_roles := coalesce(
    p_recipient_role_ids,
    array(select id from public.staff_roles where club_id = v_club and area = 'sporting')
  );
  if coalesce(array_length(v_roles, 1), 0) = 0 then
    raise exception 'Pick who gets it';
  end if;
  if exists (select 1 from unnest(v_roles) x where x not in (select public.scout_recipient_role_ids(v_club))) then
    raise exception 'A report cannot go there';
  end if;
  insert into public.scout_submissions (team_id, kind, title, message, scouted_player_id, scout_report_id, opponent_report_id, sent_by)
  values (
    p_team_id,
    p_kind,
    trim(p_title),
    nullif(trim(coalesce(p_message, '')), ''),
    case when p_kind = 'player' then p_scouted_player_id end,
    case when p_kind = 'player' then p_scout_report_id end,
    case when p_kind = 'opponent' then p_opponent_report_id end,
    auth.uid()
  )
  returning id into v_id;
  insert into public.scout_submission_recipients (submission_id, staff_role_id, added_by)
  select v_id, x, auth.uid() from unnest(v_roles) x
  on conflict do nothing;
  return v_id;
end;
$$;

-- A receiver (or someone who leads scouting) passes a report on to more roles.
create or replace function public.forward_scout_submission(p_team_id uuid, p_submission_id uuid, p_recipient_role_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_club uuid := public.team_club_id(p_team_id);
begin
  if v_club is null or not public.can_write_team(p_team_id)
    or not exists (select 1 from public.scout_submissions where id = p_submission_id and team_id = p_team_id)
    or (public.receives_scout_submission(p_submission_id) or public.can_lead_scouting(v_club)) is not true then
    raise exception 'Not allowed';
  end if;
  if coalesce(array_length(p_recipient_role_ids, 1), 0) = 0 then
    raise exception 'Pick who gets it';
  end if;
  if exists (select 1 from unnest(p_recipient_role_ids) x where x not in (select public.scout_recipient_role_ids(v_club))) then
    raise exception 'A report cannot go there';
  end if;
  insert into public.scout_submission_recipients (submission_id, staff_role_id, added_by)
  select p_submission_id, x, auth.uid() from unnest(p_recipient_role_ids) x
  on conflict do nothing;
end;
$$;

-- A receiver marks a report read (or unread again), for themselves. p_id
-- null marks everything in their inbox read. The first read also shows the
-- sender who read it.
drop function public.set_scout_submission_read(uuid, uuid, boolean);
create or replace function public.set_scout_submission_read(p_team_id uuid, p_id uuid, p_read boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.team_club_id(p_team_id) is null or not public.can_read_team(p_team_id) then
    raise exception 'Not allowed';
  end if;
  if p_id is not null and not (
    public.receives_scout_submission(p_id)
    and exists (select 1 from public.scout_submissions where id = p_id and team_id = p_team_id)
  ) then
    raise exception 'Not allowed';
  end if;
  if not p_read then
    delete from public.scout_submission_reads where submission_id = p_id and user_id = auth.uid();
    return;
  end if;
  insert into public.scout_submission_reads (submission_id, user_id)
  select i.submission_id, auth.uid() from public.my_scout_inbox(p_team_id) i
  where (p_id is null or i.submission_id = p_id)
  on conflict do nothing;
  update public.scout_submissions
  set read_at = now(), read_by = auth.uid()
  where team_id = p_team_id and read_at is null
    and id in (select i.submission_id from public.my_scout_inbox(p_team_id) i where p_id is null or i.submission_id = p_id);
end;
$$;

-- Everyone who got a report may answer it; answering marks it read for you.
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
  insert into public.scout_submission_reply_reads (reply_id, user_id) values (v_id, auth.uid());
  insert into public.scout_submission_reads (submission_id, user_id) values (p_submission_id, auth.uid())
  on conflict do nothing;
  update public.scout_submissions
  set read_at = coalesce(read_at, now()), read_by = coalesce(read_by, auth.uid())
  where id = p_submission_id;
  return v_id;
end;
$$;

revoke execute on function
  public.scout_recipient_role_ids(uuid),
  public.receives_scout_submission(uuid),
  public.my_scout_inbox(uuid),
  public.can_receive_scout_submissions(uuid),
  public.scout_recipient_options(uuid),
  public.send_scout_submission(uuid, text, text, text, uuid, uuid, uuid, uuid[]),
  public.forward_scout_submission(uuid, uuid, uuid[]),
  public.set_scout_submission_read(uuid, uuid, boolean)
from public, anon;
grant execute on function
  public.scout_recipient_role_ids(uuid),
  public.receives_scout_submission(uuid),
  public.my_scout_inbox(uuid),
  public.can_receive_scout_submissions(uuid),
  public.scout_recipient_options(uuid),
  public.send_scout_submission(uuid, text, text, text, uuid, uuid, uuid, uuid[]),
  public.forward_scout_submission(uuid, uuid, uuid[]),
  public.set_scout_submission_read(uuid, uuid, boolean)
to authenticated;
