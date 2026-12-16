-- Family (household) plans for local clubs. Safe to run more than once.
-- One person (the main member) pays for a household membership. They can add people to it:
--   - someone with an Underground Aquarium account: that person gets an invite and has to
--     accept it before they join, so nobody is added to a club without saying yes
--   - someone without an account (often a kid): just a name on the club's roster, with an
--     optional email so it links up if they sign up later
-- Everyone on the plan shares the main member's paid-through date. club_members already has
-- family_primary_id (pointing at the main member's row), so this only adds:
--  1. club_membership_types.household and household_max: the type covers a household of up to N people
--  2. club_family_invites: invites waiting for the person to accept (server only)

alter table public.club_membership_types add column if not exists household boolean not null default false;
alter table public.club_membership_types add column if not exists household_max int not null default 5
  check (household_max between 2 and 12);

create table if not exists public.club_family_invites (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  primary_member_id uuid not null references public.club_members(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  answered_at timestamptz
);
create unique index if not exists club_family_invites_open_idx
  on public.club_family_invites (primary_member_id, user_id) where status = 'pending';
create index if not exists club_family_invites_user_idx on public.club_family_invites (user_id, status);
alter table public.club_family_invites enable row level security;

-- Done. Shows the new columns and table.
select 'column' as kind, column_name as name from information_schema.columns
  where table_schema = 'public' and table_name = 'club_membership_types' and column_name in ('household', 'household_max')
union all
select 'table', table_name from information_schema.tables
  where table_schema = 'public' and table_name = 'club_family_invites';
