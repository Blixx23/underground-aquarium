-- 0121: who a classified ad sold to. Safe to run more than once.
--
-- When a seller marks an ad sold they can pick the buyer from the people who messaged them
-- about it. That makes one row here, and the buyer is asked "did you get it?". Reviews
-- (the next step) will only open on a deal both people agree happened.
--
-- On a Wanted ad it runs the other way: the poster (owner_id) is the one who got the item,
-- and partner_id is the member they got it from.
--
-- One row per sale, not per ad: sale_ref is the ad's bumped_at when it sold, and reposting
-- changes bumped_at, so selling the same ad again starts a new deal and keeps the old one.

create table if not exists public.listing_deals (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid references public.listings(id) on delete set null,
  listing_title text not null,
  is_wanted boolean not null default false,
  owner_id uuid not null references auth.users(id) on delete cascade,
  partner_id uuid not null references auth.users(id) on delete cascade,
  thread_id uuid references public.listing_threads(id) on delete set null,
  sale_ref timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'not_received', 'not_me', 'cancelled')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  confirmed_at timestamptz,
  reminded_at timestamptz,
  check (owner_id <> partner_id)
);

-- One live deal per sale. "That wasn't me" and undone picks don't count, so the seller can pick again.
create unique index if not exists listing_deals_one_per_sale
  on public.listing_deals (listing_id, sale_ref) where status not in ('not_me', 'cancelled');
create index if not exists listing_deals_owner_idx on public.listing_deals (owner_id, created_at desc);
create index if not exists listing_deals_partner_idx on public.listing_deals (partner_id, created_at desc);
create index if not exists listing_deals_thread_idx on public.listing_deals (thread_id);
create index if not exists listing_deals_waiting_idx
  on public.listing_deals (created_at) where status = 'pending' and reminded_at is null;

-- Only the two people in a deal can see it. Only the server writes, so nobody can confirm a deal for someone else.
alter table public.listing_deals enable row level security;
drop policy if exists "own deals read" on public.listing_deals;
create policy "own deals read" on public.listing_deals
  for select to authenticated using (auth.uid() = owner_id or auth.uid() = partner_id);
revoke all on public.listing_deals from anon, authenticated;
grant select on public.listing_deals to authenticated;
grant all on public.listing_deals to service_role;

-- Check: both should say true.
select
  exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'listing_deals') as deals_table,
  (select relrowsecurity from pg_class where oid = 'public.listing_deals'::regclass) as locked_down;
