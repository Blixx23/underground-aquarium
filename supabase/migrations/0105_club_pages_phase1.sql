-- Club pages, Phase 1 (hidden test build). Safe to run more than once.
--  1. Two new columns on clubs:
--     features    = which tabs and tools a club has switched on, plus "beta": true for a
--                   test club (only admins and beta clubs see the new club page).
--     verified_at = when the club earned the Verified badge (filled in Phase 2).
--  2. club_posts: the club feed (text, up to 6 photos, public or members only,
--     published / waiting for an officer / hidden, pinned).
--  3. club_post_comments and club_post_likes, with counts kept on the post.
-- All three tables are read and written only by the server (service role), the same way
-- review_reports works, so row level security is on with no public policies.
-- Reports on posts reuse the existing reports table (target_type 'club_post' or
-- 'club_post_comment'), so there is no new reports table.

-- Stop early if clubs.id isn't a uuid, so nothing half-runs.
do $chk$
begin
  if coalesce((
    select data_type from information_schema.columns
    where table_schema = 'public' and table_name = 'clubs' and column_name = 'id'
  ), '') <> 'uuid' then
    raise exception 'clubs.id is not a uuid. Nothing was changed. Send this message to Claude.';
  end if;
end $chk$;

-- 1. Club switches and the Verified date.
alter table public.clubs add column if not exists features jsonb not null default '{}'::jsonb;
alter table public.clubs add column if not exists verified_at timestamptz;

-- 2. Feed posts.
create table if not exists public.club_posts (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  author_id uuid references auth.users(id) on delete set null,
  body text not null default '' check (char_length(body) <= 5000),
  photos jsonb not null default '[]'::jsonb
    check (jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) <= 6),
  visibility text not null default 'public' check (visibility in ('public', 'members')),
  status text not null default 'published' check (status in ('published', 'pending', 'hidden')),
  pinned_at timestamptz,
  like_count int not null default 0,
  comment_count int not null default 0,
  hidden_by uuid references auth.users(id) on delete set null,
  hidden_reason text,
  edited_at timestamptz,
  created_at timestamptz not null default now(),
  constraint club_posts_not_empty check (char_length(body) > 0 or jsonb_array_length(photos) > 0)
);
create index if not exists club_posts_club_feed_idx
  on public.club_posts (club_id, status, created_at desc);
create index if not exists club_posts_pinned_idx
  on public.club_posts (club_id, pinned_at) where pinned_at is not null;
create index if not exists club_posts_author_idx on public.club_posts (author_id);
alter table public.club_posts enable row level security;

-- 3a. Comments. club_id is copied from the post so officer screens can list a club's
--     comments without a join.
create table if not exists public.club_post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.club_posts(id) on delete cascade,
  club_id uuid not null references public.clubs(id) on delete cascade,
  author_id uuid references auth.users(id) on delete set null,
  body text not null check (char_length(body) between 1 and 2000),
  hidden_at timestamptz,
  hidden_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists club_post_comments_post_idx
  on public.club_post_comments (post_id, created_at);
create index if not exists club_post_comments_club_idx
  on public.club_post_comments (club_id, created_at desc);
alter table public.club_post_comments enable row level security;

-- 3b. Likes: one per member per post.
create table if not exists public.club_post_likes (
  post_id uuid not null references public.club_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index if not exists club_post_likes_user_idx on public.club_post_likes (user_id);
alter table public.club_post_likes enable row level security;

-- Keep like_count and comment_count right on the post, so the feed never has to count.
-- Recounting (rather than +1 / -1) means a missed event can't leave a wrong number.
create or replace function public.club_post_recount()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare
  pid uuid := coalesce(new.post_id, old.post_id);
begin
  if tg_table_name = 'club_post_likes' then
    update public.club_posts
      set like_count = (select count(*) from public.club_post_likes where post_id = pid)
      where id = pid;
  else
    update public.club_posts
      set comment_count = (
        select count(*) from public.club_post_comments where post_id = pid and hidden_at is null
      )
      where id = pid;
  end if;
  return null;
end; $fn$;

drop trigger if exists club_post_likes_recount on public.club_post_likes;
create trigger club_post_likes_recount after insert or delete on public.club_post_likes
  for each row execute function public.club_post_recount();

drop trigger if exists club_post_comments_recount on public.club_post_comments;
create trigger club_post_comments_recount
  after insert or delete or update of hidden_at on public.club_post_comments
  for each row execute function public.club_post_recount();

-- Done. Shows the three new tables and the two new clubs columns.
select 'table' as kind, table_name as name from information_schema.tables
  where table_schema = 'public' and table_name in ('club_posts', 'club_post_comments', 'club_post_likes')
union all
select 'clubs column', column_name from information_schema.columns
  where table_schema = 'public' and table_name = 'clubs' and column_name in ('features', 'verified_at');
