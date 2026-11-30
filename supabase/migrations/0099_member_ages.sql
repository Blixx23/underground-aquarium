-- Teen accounts: a member's birth year, asked once (components/AgeGate.tsx).
-- Kept in its own private table so it never shows on a public profile.
-- Members can add their own row and read it, never change it (no update policy),
-- so a teen can't flip to an adult account. Under 18: Classifieds and Forums are
-- read-only (lib/age/rules.ts).

create table if not exists public.member_ages (
  user_id uuid primary key references auth.users(id) on delete cascade,
  birth_year smallint check (birth_year between 1900 and 2100), -- null = said they're 18 or older
  created_at timestamptz not null default now()
);

alter table public.member_ages enable row level security;

drop policy if exists "Read own birth year" on public.member_ages;
create policy "Read own birth year" on public.member_ages
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "Set own birth year once" on public.member_ages;
create policy "Set own birth year once" on public.member_ages
  for insert to authenticated with check (user_id = auth.uid());

create or replace function public.is_teen(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select extract(year from now())::int - birth_year < 18 from public.member_ages where user_id = uid),
    false
  );
$$;

-- Classifieds are read-only for teens: block new ads at the database too.
drop policy if exists "Teens can browse ads but not post them" on public.listings;
create policy "Teens can browse ads but not post them" on public.listings
  as restrictive for insert to authenticated
  with check (not public.is_teen(auth.uid()));

-- Most people just answer "18 or older" and no year is stored.
alter table public.member_ages alter column birth_year drop not null;
