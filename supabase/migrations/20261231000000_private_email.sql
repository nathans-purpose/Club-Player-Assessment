-- A person's email address is private: only they see it. Everyone else sees
-- the name the person chose ("Vad ska du kallas?").
--
-- * profiles.email is dropped. The address stays in auth.users, where only
--   the person (through their session) and the server can read it, so mail
--   sent from the site later can still reach it.
-- * profiles.full_name is the name others see: trimmed, 1–80 characters and
--   never an email address.
-- * An email invite forgets its address once it is accepted; until then only
--   the club's admins (who typed it) can read it.

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------

-- Names that are really email addresses (or blank) are cleared, so the person
-- is asked for a name the next time they sign in.
update public.profiles
set full_name = null
where full_name is not null and (full_name like '%@%' or length(trim(full_name)) = 0);

update public.profiles set full_name = trim(full_name) where full_name is distinct from trim(full_name);
update public.profiles set full_name = left(full_name, 80) where length(full_name) > 80;

alter table public.profiles drop column email;

alter table public.profiles
  add constraint profiles_full_name_check check (
    full_name is null
    or (full_name = trim(full_name) and length(full_name) between 1 and 80 and full_name not like '%@%')
  );

-- New auth users get a profile row; the name comes from the sign-in provider
-- when it gives one that fits, otherwise the person is asked for it.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := left(trim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')), 80);
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    case when v_name = '' or v_name like '%@%' then null else trim(v_name) end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- club_member_emails: which of the given addresses already belong to members
-- of the club. Lets an admin skip people who are already in the club when
-- inviting, without being able to read anyone's address.
-- ---------------------------------------------------------------------------

create or replace function public.club_member_emails(p_club_id uuid, p_emails text[])
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select lower(u.email)
  from public.club_members m
  join auth.users u on u.id = m.user_id
  where m.club_id = p_club_id
    and public.is_club_admin(p_club_id)
    and lower(u.email) = any (select lower(e) from unnest(p_emails) as e);
$$;

revoke execute on function public.club_member_emails(uuid, text[]) from public, anon;
grant execute on function public.club_member_emails(uuid, text[]) to authenticated;

-- ---------------------------------------------------------------------------
-- invites: accepted email invites forget their address. Only email invites
-- are ever marked accepted (link invites stay reusable), so accepted_at alone
-- says the invite is used up.
-- ---------------------------------------------------------------------------

update public.invites set email = null where accepted_at is not null and email is not null;

create or replace function public.invite_preview(p_token text)
returns table (club_name text, role text, state text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_invite public.invites%rowtype;
  v_email text;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;

  select * into v_invite from public.invites where token = p_token;
  if not found then
    return;
  end if;

  select email into v_email from auth.users where id = auth.uid();

  return query
  select
    c.name,
    v_invite.role,
    case
      when exists (
        select 1 from public.club_members m
        where m.club_id = v_invite.club_id and m.user_id = auth.uid()
      ) then 'member'
      when v_invite.expires_at < now() then 'expired'
      when v_invite.accepted_at is not null then 'used'
      when v_invite.email is not null and lower(v_email) is distinct from lower(v_invite.email) then 'wrong_email'
      else 'ok'
    end
  from public.clubs c
  where c.id = v_invite.club_id;
end;
$$;

create or replace function public.accept_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invite public.invites%rowtype;
  v_email text;
  v_existing boolean;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;

  select * into v_invite from public.invites where token = p_token for update;
  if not found then
    raise exception 'Invite not found';
  end if;
  if v_invite.expires_at < now() then
    raise exception 'Invite has expired';
  end if;
  if v_invite.accepted_at is not null then
    raise exception 'Invite has already been used';
  end if;

  if v_invite.email is not null then
    select email into v_email from auth.users where id = auth.uid();
    if lower(v_email) is distinct from lower(v_invite.email) then
      raise exception 'Invite was sent to another email address';
    end if;
    -- Used up, and the address is no longer kept.
    update public.invites set accepted_at = now(), email = null where id = v_invite.id;
  end if;

  v_existing := exists (
    select 1 from public.club_members where club_id = v_invite.club_id and user_id = auth.uid()
  );

  -- Never downgrade an existing admin through an invite. An existing member
  -- keeps their staff role unless the invite names one.
  insert into public.club_members (club_id, user_id, role, invited_by, staff_role_id, all_teams)
  values (
    v_invite.club_id, auth.uid(), v_invite.role, v_invite.created_by, v_invite.staff_role_id,
    v_invite.team_ids is null
  )
  on conflict (club_id, user_id) do update
    set role = case
      when public.club_members.role = 'admin' then 'admin'
      else excluded.role
    end,
    staff_role_id = coalesce(excluded.staff_role_id, public.club_members.staff_role_id);

  if v_invite.team_ids is not null then
    insert into public.team_access (club_id, team_id, user_id, level)
    select v_invite.club_id, t.id, auth.uid(), 'member'
    from public.teams t
    where t.club_id = v_invite.club_id and t.id = any (v_invite.team_ids)
    on conflict (team_id, user_id) do update set level = 'member';
  elsif v_existing then
    -- An invite to every team opens every team.
    update public.club_members set all_teams = true
    where club_id = v_invite.club_id and user_id = auth.uid();
  end if;

  return v_invite.club_id;
end;
$$;
