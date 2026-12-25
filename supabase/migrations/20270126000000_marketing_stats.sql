-- Marknadsföring › Statistik (TJ, 2026-12-25): likes, comments, shares,
-- saves, reach and views per published post, fetched from Instagram's
-- insights and kept here so the page is quick. In test mode the test link
-- makes up the numbers; the page says so. Same readers as the posts
-- (can_manage_marketing()), through the posts' own policy.

alter table public.marketing_posts
  add column stat_likes integer check (stat_likes >= 0),
  add column stat_comments integer check (stat_comments >= 0),
  add column stat_shares integer check (stat_shares >= 0),
  add column stat_saves integer check (stat_saves >= 0),
  add column stat_reach integer check (stat_reach >= 0),
  add column stat_views integer check (stat_views >= 0),
  -- When the numbers were last fetched.
  add column stats_at timestamptz;
