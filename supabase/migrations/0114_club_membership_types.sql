-- Membership types for local clubs: each club names its own (Adult, Youth, Family, Senior,
-- Lifetime...), each with a price and whether it's yearly or one-time lifetime. Safe to run
-- more than once. The Society keeps its own setup and doesn't use this.
--  1. club_membership_types: up to 6 per club. Turning one off (active = false) hides it from
--     new members but keeps it on members who already have it.
--  2. club_members.membership_type_id: which type a member is on. Empty for everyone today.

create table if not exists public.club_membership_types (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  description text check (description is null or char_length(description) <= 200),
  price_cents int not null check (price_cents between 0 and 1000000),
  period text not null default 'year' check (period in ('year', 'lifetime')),
  position int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists club_membership_types_club_idx on public.club_membership_types (club_id, position);
alter table public.club_membership_types enable row level security;
-- Prices are public on the club's About tab, so anyone may read active types.
drop policy if exists club_membership_types_read on public.club_membership_types;
create policy club_membership_types_read on public.club_membership_types for select using (active);

alter table public.club_members add column if not exists membership_type_id uuid
  references public.club_membership_types(id) on delete set null;

-- Done. Shows the new table and column.
select 'table' as kind, table_name as name from information_schema.tables
  where table_schema = 'public' and table_name = 'club_membership_types'
union all
select 'club_members column', column_name from information_schema.columns
  where table_schema = 'public' and table_name = 'club_members' and column_name = 'membership_type_id';
