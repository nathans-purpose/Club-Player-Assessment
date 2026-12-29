-- Meddelanden (TJ, 2026-12-28): messages between the club's staff. A
-- conversation has two or more people of the same club; everyone in it reads
-- and writes. A message can name a player (@Adam) or a page (#Laguppställning):
-- the app stores those as links in the text, and each reader only gets the
-- link if they may open it themselves.
--
-- 1. message_threads: one conversation, with an optional subject.
-- 2. message_thread_members: who is in it, and how far each has read.
-- 3. messages: what was written, by whom.
-- 4. start_message_thread(): starts a conversation with its first message in one go.

create table public.message_threads (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  subject text check (length(trim(subject)) between 1 and 80),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);
create index message_threads_club_idx on public.message_threads (club_id, last_message_at desc);

create table public.message_thread_members (
  thread_id uuid not null references public.message_threads (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  last_read_at timestamptz not null default 'epoch',
  primary key (thread_id, user_id)
);
create index message_thread_members_user_idx on public.message_thread_members (user_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.message_threads (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null default auth.uid(),
  body text not null check (length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index messages_thread_idx on public.messages (thread_id, created_at);

-- Is the signed-in person in the conversation, and still in its club?
create or replace function public.is_message_thread_member(p_thread_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.message_thread_members m
    join public.message_threads t on t.id = m.thread_id
    where m.thread_id = p_thread_id
      and m.user_id = auth.uid()
      and public.is_club_member(t.club_id)
  );
$$;

-- A new message moves the conversation to the top of everyone's list, and
-- the author has read their own message.
create or replace function public.touch_message_thread()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.message_threads set last_message_at = new.created_at where id = new.thread_id;
  update public.message_thread_members set last_read_at = new.created_at
    where thread_id = new.thread_id and user_id = new.author_id;
  return new;
end;
$$;
create trigger touch_message_thread after insert on public.messages
  for each row execute function public.touch_message_thread();

alter table public.message_threads enable row level security;
alter table public.message_thread_members enable row level security;
alter table public.messages enable row level security;
revoke all on public.message_threads, public.message_thread_members, public.messages from anon;
grant select on public.message_threads to authenticated;
grant select on public.message_thread_members to authenticated;
grant update (last_read_at) on public.message_thread_members to authenticated;
grant select, insert on public.messages to authenticated;

create policy message_threads_select on public.message_threads for select to authenticated
  using (public.is_message_thread_member(id));
create policy message_thread_members_select on public.message_thread_members for select to authenticated
  using (public.is_message_thread_member(thread_id));
-- Only one's own "read up to here".
create policy message_thread_members_update on public.message_thread_members for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy messages_select on public.messages for select to authenticated
  using (public.is_message_thread_member(thread_id));
create policy messages_insert on public.messages for insert to authenticated
  with check (author_id = auth.uid() and public.is_message_thread_member(thread_id));

-- Starts a conversation with the given people of the club and its first
-- message. Everyone must be in the club; the starter is added. Returns its id.
create or replace function public.start_message_thread(
  p_club_id uuid, p_recipients uuid[], p_subject text, p_body text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_people uuid[];
begin
  if auth.uid() is null or not public.is_club_member(p_club_id) then
    raise exception 'not a member of the club' using errcode = '42501';
  end if;
  select coalesce(array_agg(distinct r), '{}') into v_people
    from unnest(coalesce(p_recipients, '{}')) r where r is not null and r <> auth.uid();
  if cardinality(v_people) = 0 then
    raise exception 'no recipients' using errcode = '22023';
  end if;
  if cardinality(v_people) > 50 then
    raise exception 'too many recipients' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(v_people) r
    where not exists (select 1 from public.club_members c where c.club_id = p_club_id and c.user_id = r)
  ) then
    raise exception 'recipient is not in the club' using errcode = '42501';
  end if;
  insert into public.message_threads (club_id, subject, created_by)
    values (p_club_id, nullif(trim(p_subject), ''), auth.uid())
    returning id into v_id;
  insert into public.message_thread_members (thread_id, user_id)
    select v_id, r from unnest(v_people || auth.uid()) r;
  insert into public.messages (thread_id, author_id, body) values (v_id, auth.uid(), p_body);
  return v_id;
end;
$$;

revoke execute on function public.is_message_thread_member(uuid) from public, anon;
revoke execute on function public.touch_message_thread() from public, anon, authenticated;
revoke execute on function public.start_message_thread(uuid, uuid[], text, text) from public, anon;
grant execute on function public.is_message_thread_member(uuid) to authenticated;
grant execute on function public.start_message_thread(uuid, uuid[], text, text) to authenticated;
