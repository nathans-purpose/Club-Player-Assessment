-- Adminsidan för hela Regia (TJ, 2026-12-29). The people who run Regia
-- (public.platform_admins) get their own page, apart from the clubs:
--
--   * two levels: admin (day-to-day work) and superadmin (also sees the
--     visitor and usage statistics, every administrator's work and the change
--     log, and adds or removes administrators);
--   * requests and fault reports get a status and an administrator who owns
--     them, and every change to them lands in a log;
--   * invitations for new clubs (sign-up stays closed);
--   * stepping into a club to help, as a temporary club admin. Injuries, the
--     board's parts and private messages stay closed, because a visiting
--     administrator never holds a staff role; the club's admins see each visit;
--   * cookieless counting of the public website's visitors and of how the app
--     is used, shown per role and tab, never per named person.

-- ---------------------------------------------------------------------------
-- Admin and superadmin
-- ---------------------------------------------------------------------------

alter table public.platform_admins
  add column role text not null default 'admin' check (role in ('admin', 'superadmin'));

-- Everyone who runs Regia today (TJ) becomes superadmin.
update public.platform_admins set role = 'superadmin';

create or replace function public.is_platform_superadmin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid() and role = 'superadmin');
$$;

revoke execute on function public.is_platform_superadmin() from public, anon;
grant execute on function public.is_platform_superadmin() to authenticated;

-- Administrators see each other, so a case can be handed to a colleague.
drop policy platform_admins_select on public.platform_admins;
create policy platform_admins_select on public.platform_admins for select to authenticated
  using (user_id = auth.uid() or public.is_platform_admin());

-- The administrators with their names, for every administrator.
create or replace function public.platform_admin_list()
returns table (user_id uuid, full_name text, role text, created_at timestamptz, last_sign_in_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select a.user_id, coalesce(nullif(trim(p.full_name), ''), 'Utan namn'), a.role, a.created_at, u.last_sign_in_at
  from public.platform_admins a
  join auth.users u on u.id = a.user_id
  left join public.profiles p on p.id = a.user_id
  where public.is_platform_admin()
  order by a.role desc, p.full_name;
$$;

-- Superadmin only: adds a person who already has an account in Regia.
create or replace function public.add_platform_admin(p_email text, p_role text default 'admin')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  if not public.is_platform_superadmin() then
    raise exception 'not_allowed';
  end if;
  if p_role not in ('admin', 'superadmin') then
    raise exception 'invalid_role';
  end if;
  select id into v_user from auth.users where lower(email) = lower(trim(p_email));
  if v_user is null then
    raise exception 'no_account';
  end if;
  insert into public.platform_admins (user_id, role) values (v_user, p_role)
  on conflict (user_id) do update set role = excluded.role;
  return v_user;
end;
$$;

create or replace function public.remove_platform_admin(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_superadmin() then
    raise exception 'not_allowed';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'not_yourself';
  end if;
  delete from public.platform_admins where user_id = p_user_id;
  update public.contact_requests set assigned_to = null where assigned_to = p_user_id;
  update public.error_reports set assigned_to = null where assigned_to = p_user_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Cases: status and owner
-- ---------------------------------------------------------------------------

alter table public.contact_requests
  add column status text not null default 'new' check (status in ('new', 'contacted', 'invited', 'declined')),
  add column assigned_to uuid references auth.users (id) on delete set null;

update public.contact_requests set status = 'contacted' where handled_at is not null;

alter table public.error_reports
  add column assigned_to uuid references auth.users (id) on delete set null;

create index contact_requests_assigned_to on public.contact_requests (assigned_to);
create index error_reports_assigned_to on public.error_reports (assigned_to);

grant update (status, assigned_to) on public.contact_requests to authenticated;
grant update (assigned_to) on public.error_reports to authenticated;

-- A case can only be given to an administrator; a request's "handled" time
-- follows its status.
create or replace function public.check_case_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.assigned_to is not null
     and new.assigned_to is distinct from old.assigned_to
     and not exists (select 1 from public.platform_admins where user_id = new.assigned_to) then
    raise exception 'not_an_admin';
  end if;
  if tg_table_name = 'contact_requests' then
    if new.status is distinct from old.status then
      new.handled_at := case when new.status = 'new' then null else coalesce(new.handled_at, now()) end;
    end if;
  end if;
  return new;
end;
$$;

create trigger contact_requests_check_owner before update on public.contact_requests
  for each row execute function public.check_case_owner();
create trigger error_reports_check_owner before update on public.error_reports
  for each row execute function public.check_case_owner();

-- ---------------------------------------------------------------------------
-- Change log
-- ---------------------------------------------------------------------------

create table public.platform_audit_log (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  actor_id uuid references auth.users (id) on delete set null,
  -- Kept as text: the account may later be removed.
  actor_name text,
  action text not null check (action ~ '^[a-z_]+\.[a-z_]+$'),
  subject_type text not null check (
    subject_type in ('contact_request', 'error_report', 'club_invite', 'admin', 'club_visit')
  ),
  subject_id uuid,
  club_id uuid references public.clubs (id) on delete set null,
  -- A short Swedish description for the page, written when it happens.
  summary text not null check (char_length(summary) <= 500),
  detail jsonb not null default '{}'::jsonb
);

comment on table public.platform_audit_log is
  'What administrators of Regia have done. Superadmins read it all; admins read case history.';

create index platform_audit_log_at on public.platform_audit_log (at desc);
create index platform_audit_log_subject on public.platform_audit_log (subject_type, subject_id, at);
create index platform_audit_log_actor on public.platform_audit_log (actor_id, at desc);

alter table public.platform_audit_log enable row level security;

create policy platform_audit_log_select on public.platform_audit_log for select to authenticated
  using (
    public.is_platform_superadmin()
    or (public.is_platform_admin() and subject_type in ('contact_request', 'error_report', 'club_invite'))
  );

revoke all on public.platform_audit_log from anon, authenticated;
grant select on public.platform_audit_log to authenticated;

create or replace function public.platform_person_name(p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(nullif(trim(full_name), ''), 'Utan namn') from public.profiles where id = p_user;
$$;

revoke execute on function public.platform_person_name(uuid) from public, anon, authenticated;

create or replace function public.platform_log(
  p_action text,
  p_subject_type text,
  p_subject_id uuid,
  p_summary text,
  p_club_id uuid default null,
  p_detail jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.platform_audit_log (actor_id, actor_name, action, subject_type, subject_id, club_id, summary, detail)
  values (auth.uid(), public.platform_person_name(auth.uid()), p_action, p_subject_type, p_subject_id, p_club_id,
          left(p_summary, 500), coalesce(p_detail, '{}'::jsonb));
$$;

revoke execute on function public.platform_log(text, text, uuid, text, uuid, jsonb) from public, anon, authenticated;

create or replace function public.log_contact_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_label text := 'förfrågan från ' || coalesce(new.club, old.club);
begin
  if tg_op = 'INSERT' then
    perform public.platform_log('request.created', 'contact_request', new.id, 'Ny ' || v_label);
  elsif tg_op = 'DELETE' then
    -- Old requests cleared by the system are not an administrator's doing.
    if auth.uid() is null or not public.is_platform_admin() then return old; end if;
    perform public.platform_log('request.deleted', 'contact_request', old.id, 'raderade ' || v_label);
    return old;
  else
    if new.assigned_to is distinct from old.assigned_to then
      perform public.platform_log('request.assigned', 'contact_request', new.id,
        case when new.assigned_to is null then 'tog bort ansvarig för ' || v_label
             when new.assigned_to = auth.uid() then 'tog ' || v_label
             else 'gav ' || v_label || ' till ' || public.platform_person_name(new.assigned_to) end,
        null, jsonb_build_object('to', new.assigned_to));
    end if;
    if new.status is distinct from old.status then
      perform public.platform_log('request.status', 'contact_request', new.id,
        'markerade ' || v_label || ' som ' ||
          case new.status when 'new' then 'ny' when 'contacted' then 'kontaktad'
                          when 'invited' then 'inbjuden' else 'nej tack' end,
        null, jsonb_build_object('status', new.status));
    end if;
  end if;
  return new;
end;
$$;

create trigger contact_requests_log after insert or update or delete on public.contact_requests
  for each row execute function public.log_contact_request();

create or replace function public.log_error_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_label text := 'felanmälan "' || left(coalesce(nullif(trim(coalesce(new.message, old.message)), ''), 'utan text'), 60) || '"';
begin
  if tg_op = 'INSERT' then
    perform public.platform_log('report.created', 'error_report', new.id, 'Ny ' || v_label, new.club_id);
  elsif tg_op = 'DELETE' then
    if auth.uid() is null or not public.is_platform_admin() then return old; end if;
    perform public.platform_log('report.deleted', 'error_report', old.id, 'raderade ' || v_label);
    return old;
  else
    if new.assigned_to is distinct from old.assigned_to then
      perform public.platform_log('report.assigned', 'error_report', new.id,
        case when new.assigned_to is null then 'tog bort ansvarig för ' || v_label
             when new.assigned_to = auth.uid() then 'tog ' || v_label
             else 'gav ' || v_label || ' till ' || public.platform_person_name(new.assigned_to) end,
        new.club_id, jsonb_build_object('to', new.assigned_to));
    end if;
    if new.handled_at is distinct from old.handled_at then
      perform public.platform_log('report.handled', 'error_report', new.id,
        case when new.handled_at is null then 'öppnade ' || v_label || ' igen'
             else 'markerade ' || v_label || ' som åtgärdad' end, new.club_id);
    end if;
  end if;
  return new;
end;
$$;

create trigger error_reports_log after insert or update or delete on public.error_reports
  for each row execute function public.log_error_report();

create or replace function public.log_platform_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.platform_log('admin.added', 'admin', new.user_id,
      'lade till ' || public.platform_person_name(new.user_id) || ' som ' ||
        case new.role when 'superadmin' then 'superadmin' else 'administratör' end);
  elsif tg_op = 'DELETE' then
    perform public.platform_log('admin.removed', 'admin', old.user_id,
      'tog bort ' || public.platform_person_name(old.user_id) || ' som administratör');
    return old;
  elsif new.role is distinct from old.role then
    perform public.platform_log('admin.role', 'admin', new.user_id,
      'gjorde ' || public.platform_person_name(new.user_id) || ' till ' ||
        case new.role when 'superadmin' then 'superadmin' else 'administratör' end);
  end if;
  return new;
end;
$$;

create trigger platform_admins_log after insert or update or delete on public.platform_admins
  for each row execute function public.log_platform_admin();

-- ---------------------------------------------------------------------------
-- Invitations for new clubs
-- ---------------------------------------------------------------------------

create table public.platform_club_invites (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  club_name text not null check (char_length(trim(club_name)) between 1 and 120),
  contact_name text not null check (char_length(trim(contact_name)) between 1 and 80),
  email text not null check (char_length(email) between 3 and 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  expires_at timestamptz not null default now() + interval '14 days',
  request_id uuid references public.contact_requests (id) on delete set null,
  accepted_by uuid references auth.users (id) on delete set null,
  accepted_at timestamptz,
  club_id uuid references public.clubs (id) on delete set null,
  revoked_at timestamptz
);

comment on table public.platform_club_invites is
  'Invitations from Regia''s administrators to start a new club. Read only by platform admins.';

create index platform_club_invites_created_at on public.platform_club_invites (created_at desc);
create index platform_club_invites_accepted_by on public.platform_club_invites (accepted_by) where club_id is null;

alter table public.platform_club_invites enable row level security;

create policy platform_club_invites_select on public.platform_club_invites for select to authenticated
  using (public.is_platform_admin());
create policy platform_club_invites_insert on public.platform_club_invites for insert to authenticated
  with check (public.is_platform_admin() and created_by = auth.uid());
create policy platform_club_invites_update on public.platform_club_invites for update to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

revoke all on public.platform_club_invites from anon, authenticated;
grant select, insert (club_name, contact_name, email, expires_at, request_id, created_by),
  update (expires_at, revoked_at) on public.platform_club_invites to authenticated;

create or replace function public.log_club_invite()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.platform_log('invite.created', 'club_invite', new.id, 'skapade inbjudan till ' || new.club_name);
    if new.request_id is not null then
      update public.contact_requests set status = 'invited' where id = new.request_id and status <> 'invited';
    end if;
  elsif new.revoked_at is distinct from old.revoked_at and new.revoked_at is not null then
    perform public.platform_log('invite.revoked', 'club_invite', new.id, 'drog tillbaka inbjudan till ' || new.club_name);
  elsif new.expires_at is distinct from old.expires_at then
    perform public.platform_log('invite.renewed', 'club_invite', new.id, 'förnyade inbjudan till ' || new.club_name);
  elsif new.accepted_at is distinct from old.accepted_at and new.accepted_at is not null then
    perform public.platform_log('invite.accepted', 'club_invite', new.id, new.contact_name || ' tackade ja för ' || new.club_name);
  elsif new.club_id is distinct from old.club_id and new.club_id is not null then
    perform public.platform_log('invite.club_created', 'club_invite', new.id, new.club_name || ' skapades i Regia', new.club_id);
  end if;
  return new;
end;
$$;

create trigger platform_club_invites_log after insert or update on public.platform_club_invites
  for each row execute function public.log_club_invite();

-- What the invitation page shows. Signed in only (the proxy sends others to log in).
create or replace function public.club_invite_preview(p_token text)
returns table (club_name text, contact_name text, state text)
language sql
stable
security definer
set search_path = ''
as $$
  select i.club_name, i.contact_name,
    case
      when i.club_id is not null or (i.accepted_by is not null and i.accepted_by <> auth.uid()) then 'used'
      when i.accepted_by = auth.uid() then 'accepted'
      when i.revoked_at is not null or i.expires_at < now() then 'expired'
      when lower(i.email) <> lower(coalesce((select email from auth.users where id = auth.uid()), '')) then 'wrong_email'
      else 'ok'
    end
  from public.platform_club_invites i
  where i.token = p_token and auth.uid() is not null;
$$;

create or replace function public.claim_club_invite(p_token text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invite public.platform_club_invites;
begin
  select * into v_invite from public.platform_club_invites where token = p_token for update;
  if v_invite.id is null or auth.uid() is null then
    raise exception 'not_found';
  end if;
  if v_invite.accepted_by = auth.uid() and v_invite.club_id is null then
    return v_invite.club_name;
  end if;
  if v_invite.club_id is not null or v_invite.accepted_by is not null then
    raise exception 'used';
  end if;
  if v_invite.revoked_at is not null or v_invite.expires_at < now() then
    raise exception 'expired';
  end if;
  if lower(v_invite.email) <> lower(coalesce((select email from auth.users where id = auth.uid()), '')) then
    raise exception 'wrong_email';
  end if;
  update public.platform_club_invites set accepted_by = auth.uid(), accepted_at = now() where id = v_invite.id;
  return v_invite.club_name;
end;
$$;

revoke execute on function public.club_invite_preview(text), public.claim_club_invite(text) from public, anon;
grant execute on function public.club_invite_preview(text), public.claim_club_invite(text) to authenticated;

-- Someone who has accepted an invitation may create one club while sign-up is closed.
create or replace function public.can_create_club()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and (
      coalesce((select club_signup_open from public.platform_settings), false)
      or exists (select 1 from public.platform_admins where user_id = auth.uid())
      or exists (select 1 from public.platform_club_invites where accepted_by = auth.uid() and club_id is null)
    );
$$;

-- The first club an invited person creates uses up their invitation.
create or replace function public.link_club_invite()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.platform_club_invites
  set club_id = new.id
  where id = (
    select id from public.platform_club_invites
    where accepted_by = new.created_by and club_id is null
    order by accepted_at
    limit 1
  );
  return new;
end;
$$;

create trigger clubs_link_invite after insert on public.clubs
  for each row execute function public.link_club_invite();

-- ---------------------------------------------------------------------------
-- Stepping into a club to help
-- ---------------------------------------------------------------------------

-- A visiting administrator is a temporary club admin: support_until is set and
-- the membership stops counting when it passes. They never hold a staff role,
-- so everything behind staff areas (injury causes, the board, medical) and
-- message threads they are not in stay closed.
alter table public.club_members add column support_until timestamptz;

create table public.club_support_visits (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  admin_id uuid references auth.users (id) on delete set null,
  admin_name text not null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  -- What the administrator did, written when they leave.
  note text check (char_length(note) <= 500)
);

comment on table public.club_support_visits is
  'When someone from Regia stepped into a club to help. The club''s admins and platform admins read it.';

create index club_support_visits_club on public.club_support_visits (club_id, started_at desc);

alter table public.club_support_visits enable row level security;

create policy club_support_visits_select on public.club_support_visits for select to authenticated
  using (public.is_club_admin(club_id) or public.is_platform_admin());

revoke all on public.club_support_visits from anon, authenticated;
grant select on public.club_support_visits to authenticated;

create or replace function public.is_club_member(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.club_members
    where club_id = p_club_id and user_id = auth.uid()
      and (support_until is null or support_until > now())
  );
$$;

create or replace function public.is_club_admin(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.club_members
    where club_id = p_club_id and user_id = auth.uid() and role = 'admin'
      and (support_until is null or support_until > now())
  );
$$;

-- A visiting administrator never gets a staff role, whatever is set.
create or replace function public.member_staff_role_ids(p_club_id uuid, p_user_id uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.staff_role_id from public.club_members m
  where m.club_id = p_club_id and m.user_id = p_user_id and m.staff_role_id is not null
    and m.support_until is null
  union
  select r.staff_role_id from public.club_member_roles r
  where r.club_id = p_club_id and r.user_id = p_user_id
    and not exists (
      select 1 from public.club_members m
      where m.club_id = p_club_id and m.user_id = p_user_id and m.support_until is not null
    );
$$;

-- The club's own people don't see the visitor in their member lists.
drop policy club_members_select on public.club_members;
create policy club_members_select on public.club_members for select to authenticated
  using (public.is_club_member(club_id) and (support_until is null or user_id = auth.uid()));

-- Only the visit functions set or change a visit.
create or replace function public.guard_support_member()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(current_setting('regia.support_visit', true), '') = 'on' then
    return coalesce(new, old);
  end if;
  if tg_op = 'INSERT' and new.support_until is not null then
    raise exception 'support_visit_only';
  end if;
  if tg_op = 'UPDATE' and (
       new.support_until is distinct from old.support_until
       or (old.support_until is not null and (new.role is distinct from old.role or new.staff_role_id is not null))
     ) then
    raise exception 'support_visit_only';
  end if;
  return new;
end;
$$;

create trigger club_members_guard_support before insert or update on public.club_members
  for each row execute function public.guard_support_member();

create or replace function public.start_support_visit(p_club_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_visit uuid;
  v_member public.club_members;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed';
  end if;
  select * into v_member from public.club_members where club_id = p_club_id and user_id = auth.uid();
  if v_member.user_id is not null and v_member.support_until is null then
    raise exception 'already_member';
  end if;
  if not exists (select 1 from public.clubs where id = p_club_id) then
    raise exception 'not_found';
  end if;

  perform set_config('regia.support_visit', 'on', true);
  insert into public.club_members (club_id, user_id, role, support_until, all_teams)
  values (p_club_id, auth.uid(), 'admin', now() + interval '2 hours', true)
  on conflict (club_id, user_id) do update set support_until = excluded.support_until;
  perform set_config('regia.support_visit', 'off', true);

  -- An open visit is carried on; otherwise a new one starts.
  select id into v_visit from public.club_support_visits
  where club_id = p_club_id and admin_id = auth.uid() and ended_at is null
  order by started_at desc limit 1;
  if v_visit is null then
    insert into public.club_support_visits (club_id, admin_id, admin_name)
    values (p_club_id, auth.uid(), public.platform_person_name(auth.uid()))
    returning id into v_visit;
    perform public.platform_log('visit.started', 'club_visit', v_visit,
      'gick in i ' || (select name from public.clubs where id = p_club_id), p_club_id);
  end if;
  return v_visit;
end;
$$;

create or replace function public.end_support_visit(p_club_id uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_visit uuid;
  v_note text := nullif(left(trim(coalesce(p_note, '')), 500), '');
begin
  perform set_config('regia.support_visit', 'on', true);
  delete from public.club_members
  where club_id = p_club_id and user_id = auth.uid() and support_until is not null;
  perform set_config('regia.support_visit', 'off', true);

  update public.club_support_visits set ended_at = now(), note = coalesce(v_note, note)
  where club_id = p_club_id and admin_id = auth.uid() and ended_at is null
  returning id into v_visit;
  if v_visit is not null then
    perform public.platform_log('visit.ended', 'club_visit', v_visit,
      'lämnade ' || (select name from public.clubs where id = p_club_id), p_club_id,
      case when v_note is null then '{}'::jsonb else jsonb_build_object('note', v_note) end);
  end if;
end;
$$;

revoke execute on function public.start_support_visit(uuid), public.end_support_visit(uuid, text) from public, anon;
grant execute on function public.start_support_visit(uuid), public.end_support_visit(uuid, text) to authenticated;

-- Visits that ran out without "Lämna föreningen": membership rows go, visits close.
create or replace function public.close_expired_support_visits()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('regia.support_visit', 'on', true);
  update public.club_support_visits v set ended_at = m.support_until
  from public.club_members m
  where m.club_id = v.club_id and m.user_id = v.admin_id and v.ended_at is null
    and m.support_until is not null and m.support_until <= now();
  delete from public.club_members where support_until is not null and support_until <= now();
  perform set_config('regia.support_visit', 'off', true);
end;
$$;

revoke execute on function public.close_expired_support_visits() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Clubs at a glance (platform admins)
-- ---------------------------------------------------------------------------

create or replace function public.platform_clubs()
returns table (
  id uuid,
  name text,
  created_at timestamptz,
  teams int,
  members int,
  last_active timestamptz,
  has_players boolean,
  has_leaders boolean,
  has_identity boolean,
  has_assessment boolean,
  visiting_until timestamptz,
  team_names text[]
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    return;
  end if;
  perform public.close_expired_support_visits();
  return query
  select c.id, c.name, c.created_at,
    (select count(*)::int from public.teams t where t.club_id = c.id),
    (select count(*)::int from public.club_members m where m.club_id = c.id and m.support_until is null),
    greatest(
      (select max(u.last_sign_in_at) from public.club_members m join auth.users u on u.id = m.user_id
        where m.club_id = c.id and m.support_until is null),
      (select max(v.at) from public.app_views v where v.club_id = c.id)
    ),
    exists (select 1 from public.players p join public.teams t on t.id = p.team_id where t.club_id = c.id),
    (select count(*) from public.club_members m where m.club_id = c.id and m.support_until is null) > 1,
    exists (select 1 from public.playing_idea_answers a join public.teams t on t.id = a.team_id where t.club_id = c.id),
    exists (select 1 from public.assessments a join public.players p on p.id = a.player_id
              join public.teams t on t.id = p.team_id where t.club_id = c.id),
    (select m.support_until from public.club_members m
      where m.club_id = c.id and m.user_id = auth.uid() and m.support_until > now()),
    array(select t.name from public.teams t where t.club_id = c.id order by t.sort_order, t.created_at)
  from public.clubs c
  order by c.name;
end;
$$;

-- ---------------------------------------------------------------------------
-- Measuring: website visitors and use of the app
-- ---------------------------------------------------------------------------

-- A new random salt each day, so a visitor's code can't be followed across
-- days and nothing is stored on their device (no cookies, no consent needed).
create table public.site_salts (
  day date primary key,
  salt bytea not null default extensions.gen_random_bytes(32)
);

alter table public.site_salts enable row level security;
revoke all on public.site_salts from anon, authenticated;

create table public.site_views (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  day date not null default (now() at time zone 'Europe/Stockholm')::date,
  visitor text not null,
  path text not null check (char_length(path) <= 200),
  referrer text check (char_length(referrer) <= 120),
  device text not null check (device in ('mobile', 'tablet', 'desktop')),
  country text check (char_length(country) <= 2),
  duration_ms int check (duration_ms between 0 and 7200000)
);

create index site_views_at on public.site_views (at);
create index site_views_day_visitor on public.site_views (day, visitor);

create table public.site_events (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  day date not null default (now() at time zone 'Europe/Stockholm')::date,
  visitor text not null,
  name text not null check (name in ('contact_open', 'contact_sent', 'login_open'))
);

create index site_events_at on public.site_events (at);

create table public.app_views (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  user_id uuid not null references auth.users (id) on delete cascade,
  club_id uuid not null references public.clubs (id) on delete cascade,
  role text not null check (char_length(role) <= 40),
  section text not null check (char_length(section) <= 40),
  page text not null check (char_length(page) <= 120),
  device text not null check (device in ('mobile', 'tablet', 'desktop')),
  duration_ms int check (duration_ms between 0 and 7200000)
);

create index app_views_at on public.app_views (at);
create index app_views_user on public.app_views (user_id, at);
create index app_views_club on public.app_views (club_id, at);

create table public.info_opens (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  user_id uuid not null references auth.users (id) on delete cascade,
  club_id uuid references public.clubs (id) on delete cascade,
  role text check (char_length(role) <= 40),
  tip text not null check (char_length(tip) <= 80)
);

create index info_opens_at on public.info_opens (at);

comment on table public.site_views is 'Public website page views, cookieless (daily salted visitor code). Superadmin sees totals only.';
comment on table public.app_views is 'Pages viewed in the app, per role and tab. Superadmin sees totals only, never per person.';
comment on table public.info_opens is 'How often each i-text is opened. Superadmin sees totals only.';

-- Nobody reads these tables directly; the statistics functions below add them up.
alter table public.site_views enable row level security;
alter table public.site_events enable row level security;
alter table public.app_views enable row level security;
alter table public.info_opens enable row level security;
revoke all on public.site_views, public.site_events, public.app_views, public.info_opens from anon, authenticated;

create or replace function public.site_visitor(p_ip text, p_ua text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day date := (now() at time zone 'Europe/Stockholm')::date;
  v_salt bytea;
begin
  select salt into v_salt from public.site_salts where day = v_day;
  if v_salt is null then
    insert into public.site_salts (day) values (v_day) on conflict (day) do nothing;
    select salt into v_salt from public.site_salts where day = v_day;
    delete from public.site_salts where day < v_day - 1;
  end if;
  return encode(extensions.digest(v_salt || convert_to(coalesce(p_ip, '') || '|' || coalesce(p_ua, ''), 'UTF8'), 'sha256'), 'hex');
end;
$$;

revoke execute on function public.site_visitor(text, text) from public, anon, authenticated;

create or replace function public.record_site_view(
  p_ip text, p_ua text, p_path text, p_referrer text, p_device text, p_country text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_visitor text := public.site_visitor(p_ip, p_ua);
  v_id uuid;
begin
  if p_device not in ('mobile', 'tablet', 'desktop') or coalesce(p_path, '') !~ '^/' then
    return null;
  end if;
  -- One visitor can't flood the numbers.
  if (select count(*) from public.site_views where day = (now() at time zone 'Europe/Stockholm')::date and visitor = v_visitor) >= 300 then
    return null;
  end if;
  insert into public.site_views (visitor, path, referrer, device, country)
  values (v_visitor, left(p_path, 200), nullif(left(lower(p_referrer), 120), ''), p_device,
          case when p_country ~ '^[A-Z]{2}$' then p_country end)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.record_site_event(p_ip text, p_ua text, p_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_name not in ('contact_open', 'contact_sent', 'login_open') then
    return;
  end if;
  insert into public.site_events (visitor, name) values (public.site_visitor(p_ip, p_ua), p_name);
end;
$$;

-- Time on a page, sent when the visitor leaves it. Only once, only soon after.
create or replace function public.record_site_duration(p_id uuid, p_ms int)
returns void
language sql
security definer
set search_path = ''
as $$
  -- Sent again when the tab is hidden and when the page is left; keeps the
  -- longest, never more than the time since the view began.
  update public.site_views
  set duration_ms = greatest(coalesce(duration_ms, 0),
    least(greatest(p_ms, 0), 7200000, (extract(epoch from now() - at) * 1000)::int))
  where id = p_id and at > now() - interval '3 hours';
$$;

revoke execute on function public.record_site_view(text, text, text, text, text, text),
  public.record_site_event(text, text, text), public.record_site_duration(uuid, int) from public;
grant execute on function public.record_site_view(text, text, text, text, text, text),
  public.record_site_event(text, text, text), public.record_site_duration(uuid, int) to anon, authenticated;

-- The role a person is counted under in a club: their main staff role's name,
-- otherwise Admin or Ledare.
create or replace function public.usage_role(p_club_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(r.name, case m.role when 'admin' then 'Admin' else 'Ledare' end)
  from public.club_members m
  left join public.staff_roles r on r.id = m.staff_role_id
  where m.club_id = p_club_id and m.user_id = auth.uid() and m.support_until is null;
$$;

revoke execute on function public.usage_role(uuid) from public, anon, authenticated;

create or replace function public.record_app_view(p_club_id uuid, p_section text, p_page text, p_device text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := public.usage_role(p_club_id);
  v_id uuid;
begin
  -- Only the club's own people count; visits from Regia's administrators don't.
  if v_role is null or p_device not in ('mobile', 'tablet', 'desktop') then
    return null;
  end if;
  insert into public.app_views (user_id, club_id, role, section, page, device)
  values (auth.uid(), p_club_id, v_role, left(coalesce(nullif(p_section, ''), 'hem'), 40),
          left(coalesce(nullif(p_page, ''), 'hem'), 120), p_device)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.record_app_duration(p_id uuid, p_ms int)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.app_views
  set duration_ms = greatest(coalesce(duration_ms, 0),
    least(greatest(p_ms, 0), 7200000, (extract(epoch from now() - at) * 1000)::int))
  where id = p_id and user_id = auth.uid() and at > now() - interval '3 hours';
$$;

create or replace function public.record_info_open(p_club_id uuid, p_tip text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or coalesce(trim(p_tip), '') = '' then
    return;
  end if;
  insert into public.info_opens (user_id, club_id, role, tip)
  values (auth.uid(),
          case when public.usage_role(p_club_id) is not null then p_club_id end,
          public.usage_role(p_club_id),
          left(trim(p_tip), 80));
end;
$$;

revoke execute on function public.record_app_view(uuid, text, text, text), public.record_app_duration(uuid, int),
  public.record_info_open(uuid, text) from public, anon;
grant execute on function public.record_app_view(uuid, text, text, text), public.record_app_duration(uuid, int),
  public.record_info_open(uuid, text) to authenticated;

-- Website statistics since a time, for the superadmin.
create or replace function public.site_stats(p_since timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_len interval := now() - p_since;
  v jsonb;
begin
  if not public.is_platform_superadmin() then
    return null;
  end if;
  delete from public.site_views where at < now() - interval '25 months';
  delete from public.site_events where at < now() - interval '25 months';

  with views as (select * from public.site_views where at >= p_since),
  prev as (select * from public.site_views where at >= p_since - v_len and at < p_since),
  visits as (
    select day, visitor, count(*) as pages, sum(duration_ms) as ms
    from views group by day, visitor
  )
  select jsonb_build_object(
    'visitors', (select count(*) from visits),
    'visitors_before', (select count(*) from (select distinct day, visitor from prev) x),
    'views', (select count(*) from views),
    'median_ms', (select percentile_cont(0.5) within group (order by ms) from visits where ms is not null),
    'bounce', (select avg(case when pages = 1 then 1.0 else 0 end) from visits),
    'per_day', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'n', n) order by day), '[]')
                from (select day, count(distinct visitor) as n from views group by day) d),
    'per_hour', (select coalesce(jsonb_agg(jsonb_build_object('hour', h, 'n', n) order by h), '[]')
                 from (select extract(hour from at at time zone 'Europe/Stockholm')::int as h, count(*) as n
                       from views group by 1) d),
    'referrers', (select coalesce(jsonb_agg(jsonb_build_object('host', host, 'n', n) order by n desc), '[]')
                  from (select coalesce(referrer, '') as host, count(distinct (day, visitor)) as n
                        from views group by 1 order by 2 desc limit 8) d),
    'pages', (select coalesce(jsonb_agg(jsonb_build_object('path', path, 'n', n) order by n desc), '[]')
              from (select path, count(*) as n from views group by 1 order by 2 desc limit 8) d),
    'devices', (select coalesce(jsonb_object_agg(device, n), '{}')
                from (select device, count(distinct (day, visitor)) as n from views group by 1) d),
    'countries', (select coalesce(jsonb_agg(jsonb_build_object('country', country, 'n', n) order by n desc), '[]')
                  from (select coalesce(country, '') as country, count(distinct (day, visitor)) as n
                        from views group by 1 order by 2 desc limit 5) d),
    'contact_open', (select count(distinct (day, visitor)) from public.site_events where at >= p_since and name = 'contact_open'),
    'contact_sent', (select count(*) from public.contact_requests where created_at >= p_since),
    'login_open', (select count(distinct (day, visitor)) from public.site_events where at >= p_since and name = 'login_open'),
    'first_day', (select min(day) from public.site_views)
  ) into v;
  return v;
end;
$$;

-- Use of the app since a time, per role and tab, for the superadmin.
create or replace function public.app_usage_stats(p_since timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb;
begin
  if not public.is_platform_superadmin() then
    return null;
  end if;
  delete from public.app_views where at < now() - interval '25 months';
  delete from public.info_opens where at < now() - interval '25 months';

  with views as (select * from public.app_views where at >= p_since),
  -- A visit is a run of pages with less than 30 minutes between them.
  marked as (
    select *, case when lag(at) over (partition by user_id order by at) > at - interval '30 minutes' then 0 else 1 end as new_visit
    from views
  ),
  numbered as (select *, sum(new_visit) over (partition by user_id order by at) as visit_no from marked),
  visits as (
    select user_id, visit_no, count(*) as pages, sum(duration_ms) as ms from numbered group by user_id, visit_no
  )
  select jsonb_build_object(
    'active_users', (select count(distinct user_id) from views),
    'all_users', (select count(distinct m.user_id) from public.club_members m where m.support_until is null),
    'visits', (select count(*) from visits),
    'views', (select count(*) from views),
    'median_ms', (select percentile_cont(0.5) within group (order by ms) from visits where ms is not null),
    'devices', (select coalesce(jsonb_object_agg(device, n), '{}')
                from (select device, count(*) as n from views group by 1) d),
    'sections', (select coalesce(jsonb_agg(jsonb_build_object('section', section, 'n', n, 'users', u) order by n desc), '[]')
                 from (select section, count(*) as n, count(distinct user_id) as u from views group by 1) d),
    'pages', (select coalesce(jsonb_agg(jsonb_build_object('page', page, 'n', n) order by n desc), '[]')
              from (select page, count(*) as n from views group by 1) d),
    'roles', (select coalesce(jsonb_agg(jsonb_build_object('role', role, 'section', section, 'n', n)), '[]')
              from (select role, section, count(*) as n from views group by 1, 2) d),
    'role_devices', (select coalesce(jsonb_agg(jsonb_build_object('role', role, 'device', device, 'n', n)), '[]')
                     from (select role, device, count(*) as n from views group by 1, 2) d),
    'week_hours', (select coalesce(jsonb_agg(jsonb_build_object('dow', dow, 'hour', h, 'n', n)), '[]')
                   from (select extract(isodow from at at time zone 'Europe/Stockholm')::int as dow,
                                extract(hour from at at time zone 'Europe/Stockholm')::int as h, count(*) as n
                         from views group by 1, 2) d),
    'info', (select coalesce(jsonb_agg(jsonb_build_object('tip', tip, 'n', n) order by n desc), '[]')
             from (select tip, count(*) as n from public.info_opens where at >= p_since group by 1 order by 2 desc limit 12) d),
    'first_day', (select min(at) from public.app_views)
  ) into v;
  return v;
end;
$$;

-- People in the clubs, and how many used the app each of the last eight
-- weeks (totals only), for every administrator's overview.
create or replace function public.platform_activity()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.is_platform_admin() then jsonb_build_object(
    'users', (select count(distinct user_id) from public.club_members where support_until is null),
    'active_7d', (
      select count(distinct m.user_id) from public.club_members m
      join auth.users u on u.id = m.user_id
      where m.support_until is null
        and (u.last_sign_in_at > now() - interval '7 days'
             or exists (select 1 from public.app_views v where v.user_id = m.user_id and v.at > now() - interval '7 days'))
    ),
    'weeks', (
      select coalesce(jsonb_agg(jsonb_build_object('week', w.week, 'users', coalesce(n.users, 0)) order by w.week), '[]')
      from generate_series(date_trunc('week', now()) - interval '7 weeks', date_trunc('week', now()), interval '1 week') as w (week)
      left join (
        select date_trunc('week', at) as week, count(distinct user_id) as users
        from public.app_views where at > date_trunc('week', now()) - interval '7 weeks' group by 1
      ) n on n.week = w.week
    )
  ) end;
$$;

-- What each administrator has on their plate, for the superadmin.
create or replace function public.platform_admin_workload()
returns table (user_id uuid, open_cases int, done_30d int, last_action timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select a.user_id,
    ((select count(*) from public.contact_requests r where r.assigned_to = a.user_id and r.status in ('new', 'contacted'))
     + (select count(*) from public.error_reports e where e.assigned_to = a.user_id and e.handled_at is null))::int,
    (select count(*) from public.platform_audit_log l
      where l.actor_id = a.user_id and l.at > now() - interval '30 days'
        and l.action in ('request.status', 'report.handled', 'invite.created', 'visit.ended'))::int,
    (select max(l.at) from public.platform_audit_log l where l.actor_id = a.user_id)
  from public.platform_admins a
  where public.is_platform_superadmin();
$$;

revoke execute on function public.platform_admin_list(), public.add_platform_admin(text, text),
  public.remove_platform_admin(uuid), public.platform_clubs(), public.site_stats(timestamptz),
  public.app_usage_stats(timestamptz), public.platform_admin_workload(), public.platform_activity() from public, anon;
grant execute on function public.platform_admin_list(), public.add_platform_admin(text, text),
  public.remove_platform_admin(uuid), public.platform_clubs(), public.site_stats(timestamptz),
  public.app_usage_stats(timestamptz), public.platform_admin_workload(), public.platform_activity() to authenticated;

revoke execute on function public.check_case_owner(), public.log_contact_request(), public.log_error_report(),
  public.log_platform_admin(), public.log_club_invite(), public.link_club_invite(), public.guard_support_member()
  from public, anon, authenticated;
