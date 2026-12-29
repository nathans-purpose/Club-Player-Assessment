-- Invitations with a temporary password instead of a link (TJ, 2026-12-29).
--
-- The inviter adds an email address. If nobody has an account with it, the
-- server creates one with a random temporary password (Supabase's admin API,
-- secret key, server only) and marks it in app_metadata.temp_password_until.
-- The person signs in with it once and must choose their own password before
-- anything else opens. People who already have an account keep it: they only
-- get access, which is given the next time they open Regia.
--
-- No new table: the invites stay where they were. This adds
--   * account_states(): which of some addresses have an account, and whether
--     it still waits for its first password. Server (service role) only.
--   * accept_my_invites(): takes every open invite to the signed-in address.
--   * claim_my_club_invite(): the same for an invitation to start a club.

-- ---------------------------------------------------------------------------
-- account_states: service role only, never callable by users
-- ---------------------------------------------------------------------------

create or replace function public.account_states(p_emails text[])
returns table (email text, user_id uuid, state text, invited_by uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select lower(u.email), u.id,
    case
      when nullif(u.raw_app_meta_data ->> 'temp_password_until', '') is not null then 'pending'
      else 'active'
    end,
    case when (u.raw_app_meta_data ->> 'temp_password_by') ~ '^[0-9a-f-]{36}$'
      then (u.raw_app_meta_data ->> 'temp_password_by')::uuid end
  from auth.users u
  where lower(u.email) = any (select lower(trim(e)) from unnest(p_emails) e);
$$;

comment on function public.account_states(text[]) is
  'Server only (secret key): which addresses have an account, and whether it still waits for its first own password.';

revoke execute on function public.account_states(text[]) from public, anon, authenticated;
grant execute on function public.account_states(text[]) to service_role;

-- ---------------------------------------------------------------------------
-- accept_my_invites: every open club invite to the signed-in address
-- ---------------------------------------------------------------------------

create or replace function public.accept_my_invites()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_token text;
  v_count integer := 0;
begin
  if auth.uid() is null then
    return 0;
  end if;
  -- Nothing opens before the person has chosen their own password.
  select lower(email) into v_email from auth.users
  where id = auth.uid() and nullif(raw_app_meta_data ->> 'temp_password_until', '') is null;
  if v_email is null then
    return 0;
  end if;

  for v_token in
    select token from public.invites
    where lower(email) = v_email and accepted_at is null and expires_at > now()
    order by created_at
  loop
    perform public.accept_invite(v_token);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke execute on function public.accept_my_invites() from public, anon;
grant execute on function public.accept_my_invites() to authenticated;

-- ---------------------------------------------------------------------------
-- claim_my_club_invite: an invitation from Regia to start a club
-- ---------------------------------------------------------------------------

-- Returns the club's name when an invitation to the signed-in address was
-- just taken, or one taken earlier still waits for its club; otherwise null.
create or replace function public.claim_my_club_invite()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_invite public.platform_club_invites;
begin
  if auth.uid() is null then
    return null;
  end if;
  select lower(email) into v_email from auth.users
  where id = auth.uid() and nullif(raw_app_meta_data ->> 'temp_password_until', '') is null;
  if v_email is null then
    return null;
  end if;

  select * into v_invite from public.platform_club_invites
  where accepted_by = auth.uid() and club_id is null
  order by accepted_at desc limit 1;
  if v_invite.id is not null then
    return v_invite.club_name;
  end if;

  select * into v_invite from public.platform_club_invites
  where lower(email) = v_email and accepted_by is null and club_id is null
    and revoked_at is null and expires_at > now()
  order by created_at desc limit 1
  for update;
  if v_invite.id is null then
    return null;
  end if;
  update public.platform_club_invites set accepted_by = auth.uid(), accepted_at = now() where id = v_invite.id;
  return v_invite.club_name;
end;
$$;

revoke execute on function public.claim_my_club_invite() from public, anon;
grant execute on function public.claim_my_club_invite() to authenticated;
