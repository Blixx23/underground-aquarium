-- Review moderation. Safe to run more than once.
--  1. A shop's owner can't review their own shop, even by going around the page.
--  2. review_reports: the flag on each review (members and shop owners report, Chris decides).
--  3. review_removals: every removed review, with the reason and the message we sent,
--     so a removal can be looked up or undone later.

-- 1. No owner self-reviews. The page already hides the form from owners, but the
--    insert comes straight from the browser, so the database has to say no too.
create or replace function public.no_owner_self_review()
returns trigger language plpgsql security definer set search_path = public as $fn$
begin
  if new.user_id is not null and exists (
    select 1 from public.fish_stores s where s.id = new.store_id and s.claimed_by = new.user_id
  ) then
    raise exception 'You manage this shop, so you can''t review it.';
  end if;
  return new;
end; $fn$;

drop trigger if exists store_reviews_no_owner on public.store_reviews;
create trigger store_reviews_no_owner before insert or update of store_id, user_id on public.store_reviews
  for each row execute function public.no_owner_self_review();

-- 2. Reports. Filed through /api/reviews/report (server checks who's asking), read in
--    /admin/reviews with the service role, so no public policies at all.
create table if not exists public.review_reports (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null,
  store_id uuid,
  reporter_id uuid references auth.users(id) on delete set null,
  reason text not null,
  details text,
  status text not null default 'open' check (status in ('open', 'removed', 'kept')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists review_reports_status_idx on public.review_reports (status, created_at);
create index if not exists review_reports_review_idx on public.review_reports (review_id);
-- One open report per person per review.
create unique index if not exists review_reports_one_open
  on public.review_reports (review_id, reporter_id) where status = 'open';
alter table public.review_reports enable row level security;

-- 3. Removed reviews, kept privately for the record (and for "Put it back").
create table if not exists public.review_removals (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null,
  store_id uuid,
  reviewer_id uuid references auth.users(id) on delete set null,
  rating int,
  body text,
  review_created_at timestamptz,
  reason text not null,
  message text,
  message_thread_id uuid,
  removed_by uuid references auth.users(id) on delete set null,
  restored_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists review_removals_created_idx on public.review_removals (created_at desc);
alter table public.review_removals enable row level security;
