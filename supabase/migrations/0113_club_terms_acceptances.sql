-- A record of each club agreeing to the Club Auction Terms. Safe to run more than once.
-- Before a club connects Stripe, an owner or admin ticks "I agree" for the club. We keep who,
-- which club, which version of the terms, and when, so there's proof they agreed up front.
-- Rows are never edited or deleted by the site; a new version of the terms means a new row.
-- Read and written only by the server.

create table if not exists public.club_terms_acceptances (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  terms text not null default 'club_auctions',
  version text not null,
  fee_bps int not null,
  accepted_at timestamptz not null default now(),
  unique (club_id, terms, version)
);
create index if not exists club_terms_acceptances_club_idx on public.club_terms_acceptances (club_id, accepted_at desc);
alter table public.club_terms_acceptances enable row level security;

-- Done. Shows the new table.
select table_name from information_schema.tables
where table_schema = 'public' and table_name = 'club_terms_acceptances';
