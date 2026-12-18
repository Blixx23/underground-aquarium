-- 0117: two small additions for the club build.
--
-- 1. known_club_watchers: people who tapped "Notify me when they join" on an unclaimed club's
--    page. When the club claims its page, each one gets a bell notification. Only the server
--    reads and writes it (RLS on, no policies), and only the count is ever shown publicly.
--
-- 2. club_checkins.via: 'screen' (the live code on the officer's screen, which changes every
--    30 seconds) or 'poster' (the printed check-in poster from the Promote tab, which never
--    changes). Only 'screen' check-ins count toward the Verified badge, since a photo of a
--    poster works from anywhere while check-in is open.

create table if not exists public.known_club_watchers (
  known_club_id uuid not null references public.known_clubs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (known_club_id, user_id)
);
create index if not exists known_club_watchers_user_idx on public.known_club_watchers (user_id);
alter table public.known_club_watchers enable row level security;

alter table public.club_checkins
  add column if not exists via text not null default 'screen';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'club_checkins_via_check'
  ) then
    alter table public.club_checkins
      add constraint club_checkins_via_check check (via in ('screen', 'poster'));
  end if;
end $$;

-- Check: both should say true.
select
  exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'known_club_watchers') as watchers_table,
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'club_checkins' and column_name = 'via') as checkins_via;
