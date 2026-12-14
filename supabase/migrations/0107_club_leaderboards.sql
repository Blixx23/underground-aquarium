-- Club leaderboards. Safe to run more than once.
-- Clubs run their own programs (breeder points, plant points, fish of the month, anything).
-- We don't score anything: officers make a board, type in names and scores, and pick where
-- it shows on the club page.
--  1. club_boards: one per board ("BAP leaders 2027"), with where it shows
--     (home, about, members only, or hidden) and how rows are ordered.
--  2. club_board_entries: the rows. A row is a site member (links to their profile) or just a
--     typed name, plus a number (used for sorting), a text score ("Master Breeder"), and a note.
-- Read and written only by the server, like the club feed tables.
-- At the end it adds two sample boards to the Test Aquarium Club only.

-- 1. Boards.
create table if not exists public.club_boards (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  description text check (description is null or char_length(description) <= 500),
  score_label text check (score_label is null or char_length(score_label) <= 30),
  show_on text not null default 'home' check (show_on in ('home', 'about', 'members', 'hidden')),
  sort_by text not null default 'score' check (sort_by in ('score', 'manual')),
  position int not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists club_boards_club_idx on public.club_boards (club_id, position);
alter table public.club_boards enable row level security;

-- 2. Rows.
create table if not exists public.club_board_entries (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.club_boards(id) on delete cascade,
  club_id uuid not null references public.clubs(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  name text check (name is null or char_length(name) <= 80),
  score numeric,
  score_text text check (score_text is null or char_length(score_text) <= 60),
  note text check (note is null or char_length(note) <= 200),
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint club_board_entries_who check (user_id is not null or char_length(coalesce(name, '')) > 0)
);
create index if not exists club_board_entries_board_idx on public.club_board_entries (board_id, position);
create index if not exists club_board_entries_user_idx on public.club_board_entries (user_id);
alter table public.club_board_entries enable row level security;

-- Sample boards for the Test Aquarium Club only (skipped if it already has boards).
do $seed$
declare
  v_club uuid;
  v_owner uuid;
  b1 uuid;
  b2 uuid;
begin
  select id into v_club from public.clubs where slug = 'test-aquarium-club';
  if v_club is null or exists (select 1 from public.club_boards where club_id = v_club) then
    return;
  end if;
  select user_id into v_owner from public.club_members where club_id = v_club and role = 'owner' limit 1;

  insert into public.club_boards (club_id, title, description, score_label, show_on, sort_by, position, created_by)
  values (v_club, 'Breeder points 2027', 'Our breeder program standings. Points are updated after each meeting.',
          'Points', 'home', 'score', 0, v_owner)
  returning id into b1;

  insert into public.club_board_entries (board_id, club_id, user_id, name, score, score_text, note, position) values
    (b1, v_club, v_owner, null, 142, 'Senior Breeder', 'Bristlenose, cherry shrimp, apistos', 0),
    (b1, v_club, null, 'Dana R.', 118, 'Breeder', 'Killifish and rainbows', 1),
    (b1, v_club, null, 'Marcus T.', 96, 'Breeder', 'Livebearers', 2),
    (b1, v_club, null, 'Priya S.', 40, null, 'First spawn this year', 3);

  insert into public.club_boards (club_id, title, description, show_on, sort_by, position, created_by)
  values (v_club, 'Fish of the month', 'Voted at each meeting.', 'about', 'manual', 1, v_owner)
  returning id into b2;

  insert into public.club_board_entries (board_id, club_id, name, score_text, note, position) values
    (b2, v_club, 'Marcus T.', 'December', 'Endler''s livebearer, N class', 0),
    (b2, v_club, 'Dana R.', 'November', 'Aphyosemion australe', 1);
end $seed$;

-- Done. Shows the boards on the test club.
select b.title, b.show_on, count(e.id) as rows
from public.club_boards b
left join public.club_board_entries e on e.board_id = b.id
where b.club_id = (select id from public.clubs where slug = 'test-aquarium-club')
group by b.id, b.title, b.show_on, b.position
order by b.position;
