-- ---------------------------------------------------------------------------
-- Marknadsföring (TJ, 2026-12-25): the club's posts to Instagram, made on the
-- computer, with a phone preview, the comments on them and a week of planned
-- posts. TikTok and X may follow on the same tables (platform).
--
-- To begin with, everything runs in test mode: publishing only marks the post
-- as published here (test = true), nothing reaches Instagram. The real link to
-- Instagram will replace the test link later without changing these tables;
-- its access token will then live in Supabase Vault, never in a table the app
-- can read.
--
-- Who works here: the club's admins, the Marknadsansvarig and the board
-- (can_manage_marketing()). Nobody else in the club reads the posts or the
-- comments.
-- ---------------------------------------------------------------------------

-- 1. The part itself, chosen like the others under Inställningar › Funktioner.
-- On for new and existing clubs; it only shows for those who may use it.
alter table public.clubs drop constraint if exists clubs_features_check;
alter table public.clubs
  add constraint clubs_features_check
    check (features <@ array['scouting', 'training', 'match', 'season', 'tactics', 'table', 'marketing']::text[]);
alter table public.clubs
  alter column features set default array['scouting', 'training', 'match', 'season', 'tactics', 'marketing']::text[];
update public.clubs set features = features || array['marketing']::text[] where not ('marketing' = any (features));

-- 2. Who may work with it.
create or replace function public.can_manage_marketing(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_club_admin(p_club_id)
    or public.has_staff_area(p_club_id, array['marketing', 'board']);
$$;
revoke execute on function public.can_manage_marketing(uuid) from public, anon;
grant execute on function public.can_manage_marketing(uuid) to authenticated;

-- 3. The club's account on each service. In test mode only its name is kept,
-- to show in the preview.
create table public.marketing_accounts (
  club_id uuid not null references public.clubs (id) on delete cascade,
  platform text not null check (platform in ('instagram', 'tiktok', 'x')),
  -- The account's name without @, as the service writes it.
  handle text not null check (handle ~ '^[A-Za-z0-9._]{1,30}$'),
  mode text not null default 'test' check (mode in ('test', 'live')),
  connected_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (club_id, platform)
);
create trigger set_updated_at before update on public.marketing_accounts
  for each row execute function public.set_updated_at();
alter table public.marketing_accounts enable row level security;
revoke all on public.marketing_accounts from anon;
grant select, insert, update, delete on public.marketing_accounts to authenticated;
-- Going live is done by the server once the real link exists, never from the page.
create policy marketing_accounts_all on public.marketing_accounts for all to authenticated
  using (public.can_manage_marketing(club_id))
  with check (public.can_manage_marketing(club_id) and mode = 'test');

-- 4. Posts: drafts, planned, published (or failed).
create table public.marketing_posts (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  platform text not null default 'instagram' check (platform in ('instagram', 'tiktok', 'x')),
  kind text not null check (kind in ('image', 'carousel', 'reel', 'story')),
  caption text not null default '' check (length(caption) <= 2200),
  location text check (length(location) <= 100),
  -- Accounts tagged in the picture, without @.
  tagged text[] not null default '{}' check (cardinality(tagged) <= 20),
  alt_text text check (length(alt_text) <= 1000),
  -- The files in order: [{ "path": "<club_id>/<uuid>.jpg", "type": "image/jpeg" }].
  media jsonb not null default '[]'::jsonb check (jsonb_typeof(media) = 'array' and jsonb_array_length(media) <= 10),
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'published', 'failed')),
  scheduled_at timestamptz,
  published_at timestamptz,
  -- Published in test mode: shown as a test, never sent anywhere.
  test boolean not null default true,
  external_id text check (length(external_id) <= 100),
  error text check (length(error) <= 300),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, club_id),
  check (status <> 'scheduled' or scheduled_at is not null),
  check (status <> 'published' or published_at is not null)
);
create index marketing_posts_club_idx on public.marketing_posts (club_id, coalesce(published_at, scheduled_at, created_at) desc);
create trigger set_updated_at before update on public.marketing_posts
  for each row execute function public.set_updated_at();
alter table public.marketing_posts enable row level security;
revoke all on public.marketing_posts from anon;
grant select, insert, update, delete on public.marketing_posts to authenticated;
create policy marketing_posts_all on public.marketing_posts for all to authenticated
  using (public.can_manage_marketing(club_id)) with check (public.can_manage_marketing(club_id));

-- 5. Comments on published posts, and the club's reply to each.
create table public.marketing_comments (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null,
  post_id uuid not null,
  -- The commenter's account name on the service, as it shows there.
  author text not null check (length(author) between 1 and 60),
  body text not null check (length(body) between 1 and 2200),
  commented_at timestamptz not null default now(),
  hidden boolean not null default false,
  reply text check (length(reply) <= 2200),
  replied_at timestamptz,
  replied_by uuid references auth.users (id) on delete set null,
  test boolean not null default true,
  external_id text check (length(external_id) <= 100),
  created_at timestamptz not null default now(),
  foreign key (post_id, club_id) references public.marketing_posts (id, club_id) on delete cascade,
  check ((reply is null) = (replied_at is null))
);
create index marketing_comments_post_idx on public.marketing_comments (post_id, commented_at);
alter table public.marketing_comments enable row level security;
revoke all on public.marketing_comments from anon;
grant select, insert, update, delete on public.marketing_comments to authenticated;
create policy marketing_comments_all on public.marketing_comments for all to authenticated
  using (public.can_manage_marketing(club_id)) with check (public.can_manage_marketing(club_id));

-- 6. Pictures and videos. Skipped where Supabase Storage is not installed (the RLS test database).
do $$
begin
  if to_regclass('storage.buckets') is null then
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('marketing-media', 'marketing-media', false, 52428800, array['image/jpeg', 'video/mp4', 'video/quicktime'])
  on conflict (id) do nothing;

  create policy marketing_media_insert on storage.objects for insert to authenticated
    with check (bucket_id = 'marketing-media' and public.can_manage_marketing(((storage.foldername(name))[1])::uuid));
  create policy marketing_media_select on storage.objects for select to authenticated
    using (bucket_id = 'marketing-media' and public.can_manage_marketing(((storage.foldername(name))[1])::uuid));
  create policy marketing_media_delete on storage.objects for delete to authenticated
    using (bucket_id = 'marketing-media' and public.can_manage_marketing(((storage.foldername(name))[1])::uuid));
end;
$$;
