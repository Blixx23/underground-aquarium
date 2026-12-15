-- Meeting check-ins and the Verified badge. Safe to run more than once.
-- An officer starts check-in at a meeting and shows a QR code that changes every 30 seconds.
-- Members scan it with their own phones and accounts. That gives the club an attendance list,
-- and when 10 different members (accounts at least a week old) check in at one meeting, the
-- club gets the Verified badge. A club also gets Verified when its Stripe payouts are set up.
--  1. clubs.verified_via: how the club earned Verified ('checkins' or 'stripe').
--  2. club_checkin_sessions: one per meeting. Holds the secret behind the rotating code
--     (server only), when it closes, and optionally the officer's rough spot (about 1 km,
--     3 decimals) to tell if a member is near. Members' own locations are never saved.
--  3. club_checkins: who checked in, when, and whether they were near (yes, no, or not shared).
-- Read and written only by the server.

-- 1. How Verified was earned.
alter table public.clubs add column if not exists verified_via text
  check (verified_via is null or verified_via in ('checkins', 'stripe', 'admin'));

-- 2. Check-in sessions.
create table if not exists public.club_checkin_sessions (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  event_id uuid references public.events(id) on delete set null,
  started_by uuid references auth.users(id) on delete set null,
  secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  anchor_lat numeric(6, 3),
  anchor_lng numeric(7, 3),
  opened_at timestamptz not null default now(),
  closes_at timestamptz not null default now() + interval '3 hours',
  closed_at timestamptz
);
create index if not exists club_checkin_sessions_club_idx
  on public.club_checkin_sessions (club_id, opened_at desc);
alter table public.club_checkin_sessions enable row level security;

-- 3. Check-ins: one per member per meeting.
create table if not exists public.club_checkins (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.club_checkin_sessions(id) on delete cascade,
  club_id uuid not null references public.clubs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  near boolean,
  created_at timestamptz not null default now(),
  unique (session_id, user_id)
);
create index if not exists club_checkins_club_idx on public.club_checkins (club_id, created_at desc);
create index if not exists club_checkins_user_idx on public.club_checkins (user_id);
alter table public.club_checkins enable row level security;

-- Done. Shows the two new tables and the new clubs column.
select 'table' as kind, table_name as name from information_schema.tables
  where table_schema = 'public' and table_name in ('club_checkin_sessions', 'club_checkins')
union all
select 'clubs column', column_name from information_schema.columns
  where table_schema = 'public' and table_name = 'clubs' and column_name = 'verified_via';
