-- Felanmälan (TJ, 2026-12-29): while Regia is a demo, a small red button next
-- to the logo lets anyone signed in report a fault, with what they write, the
-- page, the errors the browser noticed and, if they want, a screenshot of the
-- page that they cropped and drew on. Reports go to the people who run Regia
-- (public.platform_admins), never to the club: a screenshot can show players,
-- injuries or board data, so only platform admins can read it.
--
-- Reports are sent through submit_error_report(); the screenshot is uploaded
-- first to the private bucket error-reports under <user_id>/<uuid>.jpg.

create table public.error_reports (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  -- Kept as a name for the admins; the account itself may later be deleted.
  reporter_id uuid references auth.users (id) on delete set null,
  reporter_name text check (char_length(reporter_name) <= 80),
  club_id uuid references public.clubs (id) on delete set null,
  -- The club's name at the time: platform admins are not members of every club.
  club_name text check (char_length(club_name) <= 200),
  -- A path in Regia (location.pathname + search), never a full address.
  page text not null check (char_length(page) between 1 and 500 and page ~ '^/([^/]|$)'),
  message text not null check (char_length(message) <= 2000),
  screenshot_path text check (screenshot_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$'),
  -- What the browser caught on the page before the report: [{ message, at }].
  client_errors jsonb not null default '[]'::jsonb check (jsonb_typeof(client_errors) = 'array' and jsonb_array_length(client_errors) <= 20),
  user_agent text check (char_length(user_agent) <= 400),
  viewport text check (char_length(viewport) <= 40),
  handled_at timestamptz,
  check (char_length(trim(message)) > 0 or screenshot_path is not null or jsonb_array_length(client_errors) > 0)
);

comment on table public.error_reports is
  'Felanmälan from the button next to the logo. Read only by platform admins; kept at most 12 months.';

create index error_reports_created_at on public.error_reports (created_at desc);
create index error_reports_reporter on public.error_reports (reporter_id, created_at desc);

alter table public.error_reports enable row level security;

-- No insert policy: sending goes through submit_error_report().
create policy error_reports_select on public.error_reports for select to authenticated
  using (public.is_platform_admin());
create policy error_reports_update on public.error_reports for update to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());
create policy error_reports_delete on public.error_reports for delete to authenticated
  using (public.is_platform_admin());

revoke all on public.error_reports from anon, authenticated;
grant select, update (handled_at), delete on public.error_reports to authenticated;

-- Anyone signed in may report. At most 20 reports a person an hour. Clears reports older than 12
-- months (their screenshots stay in the bucket until an admin deletes them;
-- the admin page removes the file with the report).
create or replace function public.submit_error_report(
  p_page text,
  p_message text,
  p_club_id uuid default null,
  p_screenshot_path text default null,
  p_client_errors jsonb default '[]'::jsonb,
  p_user_agent text default null,
  p_viewport text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_id uuid;
  v_club_id uuid;
  v_club_name text;
begin
  if v_user is null then
    raise exception 'not_signed_in';
  end if;
  if (select count(*) from public.error_reports
      where reporter_id = v_user and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'rate_limited';
  end if;
  -- A screenshot must lie in the reporter's own folder.
  if p_screenshot_path is not null and split_part(p_screenshot_path, '/', 1) <> v_user::text then
    raise exception 'invalid_screenshot';
  end if;

  -- The club is kept only when the reporter is a member of it.
  select c.id, left(c.name, 200) into v_club_id, v_club_name
  from public.clubs c
  where c.id = p_club_id
    and exists (select 1 from public.club_members m where m.club_id = c.id and m.user_id = v_user);

  delete from public.error_reports where created_at < now() - interval '12 months';

  insert into public.error_reports (
    reporter_id, reporter_name, club_id, club_name, page, message, screenshot_path, client_errors, user_agent, viewport
  )
  values (
    v_user,
    (select left(full_name, 80) from public.profiles where id = v_user),
    v_club_id,
    v_club_name,
    case when trim(coalesce(p_page, '')) ~ '^/([^/]|$)' then left(trim(p_page), 500) else '/' end,
    left(trim(coalesce(p_message, '')), 2000),
    p_screenshot_path,
    coalesce(p_client_errors, '[]'::jsonb),
    left(p_user_agent, 400),
    left(p_viewport, 40)
  )
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.submit_error_report(text, text, uuid, text, jsonb, text, text) from public, anon;
grant execute on function public.submit_error_report(text, text, uuid, text, jsonb, text, text) to authenticated;

-- Screenshots. Skipped where Supabase Storage is not installed (the RLS test database).
do $$
begin
  if to_regclass('storage.buckets') is null then
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('error-reports', 'error-reports', false, 5242880, array['image/jpeg'])
  on conflict (id) do nothing;

  -- The reporter puts a file in their own folder, and cannot read it back.
  create policy error_reports_files_insert on storage.objects for insert to authenticated
    with check (bucket_id = 'error-reports' and (storage.foldername(name))[1] = auth.uid()::text);
  create policy error_reports_files_select on storage.objects for select to authenticated
    using (bucket_id = 'error-reports' and public.is_platform_admin());
  create policy error_reports_files_delete on storage.objects for delete to authenticated
    using (bucket_id = 'error-reports' and public.is_platform_admin());
end;
$$;
