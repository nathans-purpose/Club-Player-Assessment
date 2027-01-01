-- Deleting one's own account, and what happens after a club is deleted
-- (TJ, 2027-01-01).
--
--   * A person can delete their account and be forgotten by Regia: no login,
--     no name, no address left. account_deletion_blockers() tells the app
--     what must happen first (a club would be left without an admin, or
--     Regia without an administrator). forget_deleted_account() runs when the
--     auth.users row goes, whoever deletes it, and removes the copies of the
--     person's name and address that other rows keep.
--   * Deleting the club an invitation from Regia created no longer revives
--     the invitation in a way that throws the person straight back into
--     Kom igång: they land on "/" and choose to create a new club or delete
--     their account. They may still create one new club.

-- ---------------------------------------------------------------------------
-- The club an invitation created was deleted
-- ---------------------------------------------------------------------------

alter table public.platform_club_invites add column club_removed_at timestamptz;

comment on column public.platform_club_invites.club_removed_at is
  'Set when the club this invitation created was deleted; the person may create a new one, but is not sent to Kom igång on their own.';

create or replace function public.mark_club_invite_removed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.platform_club_invites set club_removed_at = now() where club_id = old.id;
  return old;
end;
$$;

create trigger clubs_mark_invite_removed before delete on public.clubs
  for each row execute function public.mark_club_invite_removed();

create or replace function public.link_club_invite()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.platform_club_invites
  set club_id = new.id, club_removed_at = null
  where id = (
    select id from public.platform_club_invites
    where accepted_by = new.created_by and club_id is null
    order by accepted_at
    limit 1
  );
  return new;
end;
$$;

-- Returns the club's name when an invitation to the signed-in address was
-- just taken, or one taken earlier still waits for its first club; otherwise
-- null. An invitation whose club was deleted does not count.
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

  if exists (select 1 from public.platform_club_invites where accepted_by = auth.uid() and club_removed_at is not null) then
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

-- ---------------------------------------------------------------------------
-- What stops the signed-in person from deleting their account
-- ---------------------------------------------------------------------------

-- 'sole_admin': a club where they are the only (non-visiting) admin; it would
-- be left without anyone who can run it. 'last_platform_admin': they are
-- Regia's only administrator.
create or replace function public.account_deletion_blockers()
returns table (kind text, club_id uuid, club_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select 'sole_admin', c.id, c.name
  from public.club_members m
  join public.clubs c on c.id = m.club_id
  where m.user_id = auth.uid() and m.role = 'admin' and m.support_until is null
    and not exists (
      select 1 from public.club_members o
      where o.club_id = m.club_id and o.user_id <> m.user_id and o.role = 'admin' and o.support_until is null
    )
  union all
  select 'last_platform_admin', null, null
  where exists (select 1 from public.platform_admins where user_id = auth.uid())
    and not exists (select 1 from public.platform_admins where user_id <> auth.uid())
  order by 3 nulls last;
$$;

revoke execute on function public.account_deletion_blockers() from public, anon;
grant execute on function public.account_deletion_blockers() to authenticated;

-- ---------------------------------------------------------------------------
-- Forgetting a deleted account
-- ---------------------------------------------------------------------------

-- Runs before auth.users loses the row. Rows that point at the account are
-- removed or set to null by their foreign keys; this removes the copies of
-- the name and address that are kept as text.
create or replace function public.forget_deleted_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(coalesce(old.email, ''));
begin
  -- Their rows in the clubs' staff lists go with the account (as club_staff
  -- says), before keep_former_staff could copy their name when the
  -- memberships cascade away.
  delete from public.club_staff where user_id = old.id;

  -- Their reports to Regia (the screenshots are removed by the app first).
  delete from public.error_reports where reporter_id = old.id;
  update public.support_messages set author_name = null where author_id = old.id;
  update public.platform_audit_log set actor_name = 'Raderat konto' where actor_id = old.id;
  update public.club_support_visits set admin_name = 'Raderat konto' where admin_id = old.id;

  if v_email <> '' then
    delete from public.contact_requests where lower(email) = v_email;
    delete from public.invites where lower(email) = v_email and accepted_at is null;
    update public.platform_club_invites
    set email = 'raderat-konto@regia.invalid', contact_name = 'Raderat konto'
    where lower(email) = v_email or accepted_by = old.id;
  end if;
  return old;
end;
$$;

revoke execute on function public.forget_deleted_account() from public, anon, authenticated;

create trigger forget_deleted_account before delete on auth.users
  for each row execute function public.forget_deleted_account();
