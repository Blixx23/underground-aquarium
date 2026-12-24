-- 0122: members review each other after a classified deal. Safe to run more than once.
-- Needs 0121 (listing_deals) first.
--
-- A review stays hidden until the other person leaves theirs, or 14 days pass, so nobody can
-- answer a bad review with a revenge one. visible_at holds that moment.
--
-- Reviews outlive the deal and the reviewer's account (both go blank), so nobody can wipe the
-- reviews they gave or got by deleting an ad.

create table if not exists public.deal_reviews (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid references public.listing_deals(id) on delete set null,
  reviewer_id uuid references auth.users(id) on delete set null,
  subject_id uuid not null references auth.users(id) on delete cascade,
  -- What the reviewer was in the deal.
  reviewer_role text not null check (reviewer_role in ('buyer', 'seller')),
  rating int not null check (rating between 1 and 5),
  body text check (char_length(body) <= 1000),
  created_at timestamptz not null default now(),
  visible_at timestamptz not null default now() + interval '14 days',
  status text not null default 'live' check (status in ('live', 'removed')),
  removed_reason text,
  removed_by uuid references auth.users(id) on delete set null,
  removed_at timestamptz,
  unique (deal_id, reviewer_id)
);
create index if not exists deal_reviews_subject_idx on public.deal_reviews (subject_id, visible_at desc) where status = 'live';
create index if not exists deal_reviews_reviewer_idx on public.deal_reviews (reviewer_id);

-- The second review reveals both at once. If the first one is already showing, it's too late to answer it.
-- Locking the deal makes two people reviewing at the same moment take turns.
create or replace function public.deal_review_pair()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare
  v_other timestamptz;
begin
  perform 1 from public.listing_deals where id = new.deal_id for update;
  select visible_at into v_other from public.deal_reviews
    where deal_id = new.deal_id and reviewer_id is distinct from new.reviewer_id limit 1;
  if v_other is not null then
    if v_other <= now() then
      raise exception 'review_closed';
    end if;
    update public.deal_reviews set visible_at = now()
      where deal_id = new.deal_id and reviewer_id is distinct from new.reviewer_id;
    new.visible_at := now();
  end if;
  return new;
end; $fn$;
revoke all on function public.deal_review_pair() from public, anon, authenticated;
drop trigger if exists deal_reviews_pair on public.deal_reviews;
create trigger deal_reviews_pair before insert on public.deal_reviews
  for each row execute function public.deal_review_pair();

-- Everyone can read a review once it's showing; you can always read your own. Which ad it was
-- about (deal_id) and moderation details stay with the server. Only the server writes.
alter table public.deal_reviews enable row level security;
drop policy if exists "showing reviews read" on public.deal_reviews;
create policy "showing reviews read" on public.deal_reviews
  for select to anon, authenticated using (status = 'live' and visible_at <= now());
drop policy if exists "own reviews read" on public.deal_reviews;
create policy "own reviews read" on public.deal_reviews
  for select to authenticated using (auth.uid() = reviewer_id);
revoke all on public.deal_reviews from anon, authenticated;
grant select (id, reviewer_id, subject_id, reviewer_role, rating, body, created_at, visible_at, status)
  on public.deal_reviews to anon, authenticated;
grant all on public.deal_reviews to service_role;

-- Average and count for a few members at once.
create or replace function public.member_ratings(p_users uuid[])
returns table (user_id uuid, average numeric, reviews bigint)
language sql stable set search_path = public as $fn$
  select r.subject_id, round(avg(r.rating), 1), count(*)
  from public.deal_reviews r
  where r.subject_id = any (p_users) and r.status = 'live' and r.visible_at <= now()
  group by r.subject_id
$fn$;
grant execute on function public.member_ratings(uuid[]) to anon, authenticated, service_role;

-- One reminder to leave a review.
alter table public.listing_deals add column if not exists review_reminded_at timestamptz;

-- Reports on member reviews share the queue shop reviews already use.
alter table public.review_reports add column if not exists source text not null default 'shop';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'review_reports_source_check') then
    alter table public.review_reports add constraint review_reports_source_check check (source in ('shop', 'member'));
  end if;
end $$;

-- Check: the first two should say true. The last one lists the triggers on your other review and
-- post tables, so the word filter can be matched to this table.
select
  exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'deal_reviews') as reviews_table,
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'review_reports' and column_name = 'source') as reports_ready,
  (select string_agg(distinct c.relname || ': ' || p.proname, ', ')
     from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_proc p on p.oid = t.tgfoid
    where not t.tgisinternal and c.relnamespace = 'public'::regnamespace
      and c.relname in ('store_reviews', 'feed_posts', 'forum_posts')) as existing_triggers;
