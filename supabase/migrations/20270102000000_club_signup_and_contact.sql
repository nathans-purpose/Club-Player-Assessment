-- Clubs by invitation, and a contact form on the start page (TJ, 2026-12-23).
--
-- For now the platform picks which clubs become clients, so creating a club is
-- closed to everyone except the platform's admins. It is one switch:
--
--   update public.platform_settings set club_signup_open = true;
--
-- opens it to every signed-in user again (the app follows can_create_club()).
-- Clubs that platform admins create are run by invited people as before:
-- inviting, joining and signing in are not affected.
--
-- Visitors who want their club in describe it in contact_requests through
-- submit_contact_request(); only platform admins read those.

-- ---------------------------------------------------------------------------
-- Platform settings: one row.
-- ---------------------------------------------------------------------------

create table public.platform_settings (
  id boolean primary key default true check (id),
  club_signup_open boolean not null default false
);

comment on table public.platform_settings is
  'Platform-wide switches (one row). club_signup_open: may every signed-in user create a club?';

insert into public.platform_settings (id) values (true);

alter table public.platform_settings enable row level security;

-- ---------------------------------------------------------------------------
-- Platform admins: the people who run Regia itself (not a club role). Added by
-- SQL only; nobody can add themselves. The people who have created clubs so far
-- are the platform's own accounts, so they start as platform admins.
-- ---------------------------------------------------------------------------

create table public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

comment on table public.platform_admins is
  'People who run the platform: may create clubs while sign-up is closed and read contact requests.';

insert into public.platform_admins (user_id)
select distinct c.created_by
from public.clubs c
join auth.users u on u.id = c.created_by
on conflict do nothing;

alter table public.platform_admins enable row level security;

create policy platform_admins_select on public.platform_admins for select to authenticated
  using (user_id = auth.uid());

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid());
$$;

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
    );
$$;

revoke execute on function public.is_platform_admin(), public.can_create_club() from public, anon;
grant execute on function public.is_platform_admin(), public.can_create_club() to authenticated;

-- The switch itself is not secret: the public pages read it too.
create policy platform_settings_select on public.platform_settings for select to anon, authenticated
  using (true);
create policy platform_settings_update on public.platform_settings for update to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

revoke all on public.platform_settings, public.platform_admins from anon, authenticated;
grant select on public.platform_settings to anon;
grant select, update (club_signup_open) on public.platform_settings to authenticated;
grant select on public.platform_admins to authenticated;

-- Creating a club (directly or through create_club(), which runs as the
-- caller) now also needs can_create_club().
drop policy clubs_insert on public.clubs;
create policy clubs_insert on public.clubs for insert to authenticated
  with check (created_by = auth.uid() and public.can_create_club());

-- ---------------------------------------------------------------------------
-- Contact requests from the public start page.
-- ---------------------------------------------------------------------------

create table public.contact_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 1 and 80),
  email text not null check (char_length(email) between 3 and 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  club text not null check (char_length(club) between 1 and 120),
  message text not null check (char_length(message) between 1 and 2000),
  handled_at timestamptz
);

comment on table public.contact_requests is
  'Contact form on the start page. Read only by platform admins; deleted once answered.';

create index contact_requests_created_at on public.contact_requests (created_at desc);
create index contact_requests_email on public.contact_requests (lower(email), created_at desc);

alter table public.contact_requests enable row level security;

-- No insert policy: sending goes through submit_contact_request().
create policy contact_requests_select on public.contact_requests for select to authenticated
  using (public.is_platform_admin());
create policy contact_requests_update on public.contact_requests for update to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());
create policy contact_requests_delete on public.contact_requests for delete to authenticated
  using (public.is_platform_admin());

revoke all on public.contact_requests from anon, authenticated;
grant select, update (handled_at), delete on public.contact_requests to authenticated;

-- Anyone, signed in or not, may send a request. Limits against floods: three
-- per address a day and 30 in all an hour. Raises 'rate_limited' when hit.
-- Also clears requests older than 12 months.
create or replace function public.submit_contact_request(
  p_name text,
  p_email text,
  p_club text,
  p_message text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(p_email));
begin
  -- One request at a time, so the counts below hold.
  perform pg_advisory_xact_lock(hashtext('contact_requests'));

  if (select count(*) from public.contact_requests
      where lower(email) = v_email and created_at > now() - interval '1 day') >= 3
     or (select count(*) from public.contact_requests
         where created_at > now() - interval '1 hour') >= 30 then
    raise exception 'rate_limited';
  end if;

  -- Requests are kept at most 12 months (Integritet).
  delete from public.contact_requests where created_at < now() - interval '12 months';

  insert into public.contact_requests (name, email, club, message)
  values (trim(p_name), v_email, trim(p_club), trim(p_message));
end;
$$;

revoke execute on function public.submit_contact_request(text, text, text, text) from public;
grant execute on function public.submit_contact_request(text, text, text, text) to anon, authenticated;
