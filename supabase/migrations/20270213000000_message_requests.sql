-- Meddelanden, round 1 of "send a specific thing" (TJ, 2026-12-29).
--
-- 1. message_requests: a message can be a förfrågan, a request to one person
--    in the conversation: what to do, by when, and a Klar button. Only the
--    conversation's people see it. The one asked, or the one asking, marks it
--    done (or open again).
-- 2. message_people_reach(): before sending a match, an assessment or an
--    opponent report, the app tells the writer who in the conversation can't
--    open it. That needs each recipient's roles and whether they reach the
--    team, which a member can't read about others (team_access shows only
--    one's own rows); this returns just that, for people of the caller's club.

create table public.message_requests (
  -- Made by the app, so the message's text can point to it.
  id uuid primary key,
  message_id uuid not null unique references public.messages (id) on delete cascade,
  thread_id uuid not null references public.message_threads (id) on delete cascade,
  assignee_id uuid references auth.users (id) on delete set null,
  task text not null check (length(trim(task)) between 1 and 200),
  due_on date,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  done_at timestamptz,
  done_by uuid references auth.users (id) on delete set null
);
create index message_requests_thread_idx on public.message_requests (thread_id);
create index message_requests_assignee_idx on public.message_requests (assignee_id) where done_at is null;
create index message_requests_created_by_idx on public.message_requests (created_by) where done_at is null;

alter table public.message_requests enable row level security;
revoke all on public.message_requests from anon;
grant select on public.message_requests to authenticated;

create policy message_requests_select on public.message_requests for select to authenticated
  using (public.is_message_thread_member(thread_id));

-- Turns one's own message into a request to someone in the conversation.
create or replace function public.add_message_request(
  p_id uuid, p_message_id uuid, p_assignee uuid, p_task text, p_due_on date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_thread uuid;
begin
  select m.thread_id into v_thread
    from public.messages m
    where m.id = p_message_id and m.author_id = auth.uid();
  if v_thread is null or not public.is_message_thread_member(v_thread) then
    raise exception 'not your message' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.message_thread_members where thread_id = v_thread and user_id = p_assignee
  ) then
    raise exception 'assignee is not in the conversation' using errcode = '22023';
  end if;
  insert into public.message_requests (id, message_id, thread_id, assignee_id, task, due_on, created_by)
    values (p_id, p_message_id, v_thread, p_assignee, trim(p_task), p_due_on, auth.uid());
end;
$$;

-- Klar, or open again: the one asked or the one asking.
create or replace function public.set_message_request_done(p_id uuid, p_done boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.message_requests%rowtype;
begin
  select * into v_row from public.message_requests where id = p_id;
  if v_row.id is null
    or not public.is_message_thread_member(v_row.thread_id)
    or auth.uid() not in (coalesce(v_row.assignee_id, '00000000-0000-0000-0000-000000000000'::uuid),
                          coalesce(v_row.created_by, '00000000-0000-0000-0000-000000000000'::uuid)) then
    raise exception 'not yours to mark' using errcode = '42501';
  end if;
  update public.message_requests
    set done_at = case when p_done then coalesce(done_at, now()) end,
        done_by = case when p_done then coalesce(done_by, auth.uid()) end
    where id = p_id;
end;
$$;

-- For each given person of the caller's club: admin or not, the areas of
-- their staff roles, and whether they reach the team. People outside the
-- club are left out.
create or replace function public.message_people_reach(p_club_id uuid, p_team_id uuid, p_user_ids uuid[])
returns table (user_id uuid, is_admin boolean, areas text[], reaches_team boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    m.user_id,
    m.role = 'admin',
    coalesce((
      select array_agg(distinct r.area)
      from public.staff_roles r
      where r.club_id = p_club_id
        and r.id in (select public.member_staff_role_ids(p_club_id, m.user_id))
    ), '{}'),
    p_team_id is not null and exists (
      select 1 from public.teams t
      where t.id = p_team_id and t.club_id = p_club_id
        and (m.role = 'admin' or m.all_teams
             or exists (select 1 from public.team_access a where a.team_id = t.id and a.user_id = m.user_id))
    )
  from public.club_members m
  where public.is_club_member(p_club_id)
    and m.club_id = p_club_id
    and m.user_id = any (coalesce(p_user_ids, '{}'));
$$;

revoke execute on function public.add_message_request(uuid, uuid, uuid, text, date) from public, anon;
revoke execute on function public.set_message_request_done(uuid, boolean) from public, anon;
revoke execute on function public.message_people_reach(uuid, uuid, uuid[]) from public, anon;
grant execute on function public.add_message_request(uuid, uuid, uuid, text, date) to authenticated;
grant execute on function public.set_message_request_done(uuid, boolean) to authenticated;
grant execute on function public.message_people_reach(uuid, uuid, uuid[]) to authenticated;
