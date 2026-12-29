-- Meddelanden från Regia (TJ, 2026-12-29). Regia's administrators can write
-- to any person with an account, in any club: to answer a fault report or a
-- request, or to ask something. The person reads it in Meddelanden, marked as
-- coming from Regia, and can answer while the case is open. When an
-- administrator closes the case the person can still read it, but no longer
-- answer; a new matter goes through Felanmälan.
--
-- Apart from the clubs' own conversations: an administrator never reads the
-- messages between a club's people, and a person can't start a conversation
-- with Regia here themselves.

create table public.support_conversations (
  id uuid primary key default gen_random_uuid(),
  -- The person written to.
  user_id uuid not null references auth.users (id) on delete cascade,
  subject text not null check (char_length(trim(subject)) between 1 and 120),
  -- What it is about, when it started from a case.
  error_report_id uuid references public.error_reports (id) on delete set null,
  contact_request_id uuid references public.contact_requests (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  assigned_to uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  closed_at timestamptz,
  closed_by uuid references auth.users (id) on delete set null,
  -- Something new for the person / for the administrators.
  user_unread boolean not null default false,
  admin_unread boolean not null default false
);

comment on table public.support_conversations is
  'Messages from Regia''s administrators to one person. Read by that person and by platform admins.';

create index support_conversations_user on public.support_conversations (user_id, last_message_at desc);
create index support_conversations_last on public.support_conversations (last_message_at desc);
create index support_conversations_report on public.support_conversations (error_report_id);
create index support_conversations_request on public.support_conversations (contact_request_id);
create index support_conversations_assigned on public.support_conversations (assigned_to);

create table public.support_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.support_conversations (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null default auth.uid(),
  from_admin boolean not null,
  -- The administrator's name as the person sees it, kept if the account goes.
  author_name text check (char_length(author_name) <= 80),
  body text not null check (char_length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);

create index support_messages_conversation on public.support_messages (conversation_id, created_at);
create index support_messages_author on public.support_messages (author_id, created_at desc);

alter table public.support_conversations enable row level security;
alter table public.support_messages enable row level security;

create policy support_conversations_select on public.support_conversations for select to authenticated
  using (user_id = auth.uid() or public.is_platform_admin());
create policy support_messages_select on public.support_messages for select to authenticated
  using (
    public.is_platform_admin()
    or exists (select 1 from public.support_conversations c where c.id = conversation_id and c.user_id = auth.uid())
  );
-- Owner only, like requests and fault reports.
create policy support_conversations_update on public.support_conversations for update to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

-- Writing, closing and "read" go through the functions below.
revoke all on public.support_conversations, public.support_messages from anon, authenticated;
grant select on public.support_conversations, public.support_messages to authenticated;
grant update (assigned_to) on public.support_conversations to authenticated;

-- An owner must be an administrator (same rule as requests and fault reports).
create trigger support_conversations_check_owner before update on public.support_conversations
  for each row execute function public.check_case_owner();

-- ---------------------------------------------------------------------------
-- The change log learns the new kind of case.
-- ---------------------------------------------------------------------------

alter table public.platform_audit_log drop constraint platform_audit_log_subject_type_check;
alter table public.platform_audit_log add constraint platform_audit_log_subject_type_check check (
  subject_type in ('contact_request', 'error_report', 'club_invite', 'admin', 'club_visit', 'conversation')
);

drop policy platform_audit_log_select on public.platform_audit_log;
create policy platform_audit_log_select on public.platform_audit_log for select to authenticated
  using (
    public.is_platform_superadmin()
    or (public.is_platform_admin() and subject_type in ('contact_request', 'error_report', 'club_invite', 'conversation'))
  );

create or replace function public.log_support_conversation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_label text := 'samtalet "' || left(new.subject, 60) || '" med ' || coalesce(public.platform_person_name(new.user_id), 'en användare');
begin
  if tg_op = 'INSERT' then
    perform public.platform_log('conversation.started', 'conversation', new.id, 'skrev till ' ||
      coalesce(public.platform_person_name(new.user_id), 'en användare') || ': "' || left(new.subject, 60) || '"');
  else
    if new.assigned_to is distinct from old.assigned_to then
      perform public.platform_log('conversation.assigned', 'conversation', new.id,
        case when new.assigned_to is null then 'tog bort ansvarig för ' || v_label
             when new.assigned_to = auth.uid() then 'tog ' || v_label
             else 'gav ' || v_label || ' till ' || public.platform_person_name(new.assigned_to) end,
        null, jsonb_build_object('to', new.assigned_to));
    end if;
    if new.closed_at is distinct from old.closed_at then
      perform public.platform_log(
        case when new.closed_at is null then 'conversation.reopened' else 'conversation.closed' end,
        'conversation', new.id,
        case when new.closed_at is null then 'öppnade ' || v_label || ' igen' else 'stängde ' || v_label end);
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function public.log_support_conversation() from public, anon, authenticated;

create trigger support_conversations_log after insert or update on public.support_conversations
  for each row execute function public.log_support_conversation();

-- ---------------------------------------------------------------------------
-- Writing
-- ---------------------------------------------------------------------------

-- An administrator starts a conversation with one person and its first
-- message. The person needs an account; nothing else (no club needed).
create or replace function public.start_support_conversation(
  p_user_id uuid,
  p_subject text,
  p_body text,
  p_error_report_id uuid default null,
  p_contact_request_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_user_id is null or p_user_id = auth.uid() then
    raise exception 'invalid_recipient' using errcode = '22023';
  end if;
  if not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'no_account' using errcode = '22023';
  end if;
  -- Closed conversations go after 12 months, like fault reports.
  delete from public.support_conversations where closed_at < now() - interval '12 months';
  insert into public.support_conversations (user_id, subject, error_report_id, contact_request_id, created_by, assigned_to, user_unread)
    values (p_user_id, trim(p_subject), p_error_report_id, p_contact_request_id, auth.uid(), auth.uid(), true)
    returning id into v_id;
  insert into public.support_messages (conversation_id, author_id, from_admin, author_name, body)
    values (v_id, auth.uid(), true, left(public.platform_person_name(auth.uid()), 80), trim(p_body));
  return v_id;
end;
$$;

-- Writes in a conversation. The person may answer only while it is open, and
-- at most 30 times an hour; administrators may write while it is open.
create or replace function public.send_support_message(p_conversation_id uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conv public.support_conversations;
  v_admin boolean := public.is_platform_admin();
  v_id uuid;
  v_at timestamptz := now();
begin
  select * into v_conv from public.support_conversations where id = p_conversation_id for update;
  if v_conv.id is null or (v_conv.user_id <> auth.uid() and not v_admin) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_conv.closed_at is not null then
    raise exception 'closed' using errcode = '42501';
  end if;
  -- The person themselves answers as themselves, also if they are an administrator.
  if v_conv.user_id = auth.uid() then
    v_admin := false;
    if (select count(*) from public.support_messages
        where author_id = auth.uid() and created_at > now() - interval '1 hour') >= 30 then
      raise exception 'rate_limited' using errcode = '54000';
    end if;
  end if;
  insert into public.support_messages (conversation_id, author_id, from_admin, author_name, body, created_at)
    values (p_conversation_id, auth.uid(), v_admin,
            case when v_admin then left(public.platform_person_name(auth.uid()), 80) end, trim(p_body), v_at)
    returning id into v_id;
  update public.support_conversations
    set last_message_at = v_at,
        user_unread = case when v_admin then true else user_unread end,
        admin_unread = case when v_admin then false else true end
    where id = p_conversation_id;
  return v_id;
end;
$$;

-- Closes the case (the person can then only read it), or opens it again.
create or replace function public.set_support_conversation_closed(p_conversation_id uuid, p_closed boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.support_conversations
    set closed_at = case when p_closed then coalesce(closed_at, now()) end,
        closed_by = case when p_closed then coalesce(closed_by, auth.uid()) end,
        admin_unread = case when p_closed then false else admin_unread end,
        -- The person sees that it was closed.
        user_unread = case when p_closed and closed_at is null then true else user_unread end
    where id = p_conversation_id;
end;
$$;

-- "Read": the person for their own side, an administrator for Regia's side.
create or replace function public.mark_support_conversation_read(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.support_conversations set user_unread = false
    where id = p_conversation_id and user_id = auth.uid() and user_unread;
  if public.is_platform_admin() then
    update public.support_conversations set admin_unread = false
      where id = p_conversation_id and user_id <> auth.uid() and admin_unread;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Finding the person
-- ---------------------------------------------------------------------------

-- Everyone with an account, by name and club, for administrators: a name
-- (never an address) and the clubs the person is in.
create or replace function public.platform_people(p_query text default null)
returns table (user_id uuid, full_name text, clubs text[])
language sql
stable
security definer
set search_path = ''
as $$
  select u.id,
         coalesce(nullif(trim(p.full_name), ''), 'Utan namn'),
         coalesce(array_agg(distinct c.name order by c.name) filter (where c.id is not null), '{}')
  from auth.users u
  left join public.profiles p on p.id = u.id
  left join public.club_members m on m.user_id = u.id and m.support_until is null
  left join public.clubs c on c.id = m.club_id
  where public.is_platform_admin()
    and u.id <> auth.uid()
    and (
      coalesce(trim(p_query), '') = ''
      or p.full_name ilike '%' || trim(p_query) || '%'
      or exists (
        select 1 from public.club_members m2 join public.clubs c2 on c2.id = m2.club_id
        where m2.user_id = u.id and m2.support_until is null and c2.name ilike '%' || trim(p_query) || '%'
      )
    )
  group by u.id, p.full_name
  order by coalesce(nullif(trim(p.full_name), ''), 'Utan namn')
  limit 40;
$$;

-- Given people's names and clubs (for the conversations' headings).
create or replace function public.platform_people_by_id(p_user_ids uuid[])
returns table (user_id uuid, full_name text, clubs text[])
language sql
stable
security definer
set search_path = ''
as $$
  select u.id,
         coalesce(nullif(trim(p.full_name), ''), 'Utan namn'),
         coalesce(array_agg(distinct c.name order by c.name) filter (where c.id is not null), '{}')
  from auth.users u
  left join public.profiles p on p.id = u.id
  left join public.club_members m on m.user_id = u.id and m.support_until is null
  left join public.clubs c on c.id = m.club_id
  where public.is_platform_admin() and u.id = any (p_user_ids)
  group by u.id, p.full_name;
$$;

-- Which requests from the website came from an address that has an account
-- in Regia, so the administrator can answer inside Regia. Only the account
-- is returned, never the address.
create or replace function public.platform_request_accounts()
returns table (request_id uuid, user_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, u.id
  from public.contact_requests r
  join auth.users u on lower(u.email) = lower(trim(r.email))
  where public.is_platform_admin();
$$;

revoke execute on function
  public.start_support_conversation(uuid, text, text, uuid, uuid),
  public.send_support_message(uuid, text),
  public.set_support_conversation_closed(uuid, boolean),
  public.mark_support_conversation_read(uuid),
  public.platform_people(text),
  public.platform_people_by_id(uuid[]),
  public.platform_request_accounts()
from public, anon;
grant execute on function
  public.start_support_conversation(uuid, text, text, uuid, uuid),
  public.send_support_message(uuid, text),
  public.set_support_conversation_closed(uuid, boolean),
  public.mark_support_conversation_read(uuid),
  public.platform_people(text),
  public.platform_people_by_id(uuid[]),
  public.platform_request_accounts()
to authenticated;
