-- 0129: the CRM (Admin > CRM). Notes, calls, follow-ups and stages for shops and clubs. Private to admins.
-- Shops and clubs keep separate steps: crm_shops and crm_clubs each work out their own stage.
-- Run 0128 first. Safe to run more than once. No existing data is changed.

create table if not exists public.crm_records (
  id            uuid primary key default gen_random_uuid(),
  store_id      uuid unique references public.fish_stores (id) on delete cascade,
  known_club_id uuid unique references public.known_clubs (id) on delete cascade,
  kind          text generated always as (case when store_id is not null then 'shop' else 'club' end) stored,
  -- Only what a person decides. Everything else (claimed, emailed...) is worked out from the site.
  stage         text check (stage in ('talking', 'not_interested')),
  contact_name  text,
  email         text,
  phone         text,
  website       text,
  club_status   text check (club_status in ('active', 'closed')),
  follow_up_on  date,
  follow_up_note text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint crm_records_one_subject check (num_nonnulls(store_id, known_club_id) = 1)
);
create index if not exists crm_records_follow_up_idx on public.crm_records (follow_up_on) where follow_up_on is not null;

create table if not exists public.crm_log (
  id            uuid primary key default gen_random_uuid(),
  store_id      uuid references public.fish_stores (id) on delete cascade,
  known_club_id uuid references public.known_clubs (id) on delete cascade,
  type          text not null check (type in ('note', 'call', 'email', 'change')),
  subject       text,
  body          text not null,
  to_email      text,
  created_by    uuid,
  created_at    timestamptz not null default now(),
  constraint crm_log_one_subject check (num_nonnulls(store_id, known_club_id) = 1)
);
create index if not exists crm_log_store_idx on public.crm_log (store_id, created_at desc) where store_id is not null;
create index if not exists crm_log_club_idx on public.crm_log (known_club_id, created_at desc) where known_club_id is not null;

-- Shops: new > contacted > talking > claim waiting > joined.
create or replace view public.crm_shops as
select s.*,
  case
    when s.claimed then 'joined'
    when s.claim_waiting then 'claim_waiting'
    when s.manual_stage = 'not_interested' or s.unsubscribed then 'not_interested'
    when s.manual_stage = 'talking' then 'talking'
    when s.last_contact_at is not null then 'contacted'
    when s.email is null then 'no_email'
    else 'new'
  end as stage
from (
  select f.id, f.name, f.slug, f.city, f.state, f.phone, f.website,
    f.claimed_by is not null as claimed,
    f.hours is not null as has_hours,
    nullif(btrim(f.description), '') is not null as has_description,
    exists (select 1 from public.store_claims sc where sc.store_id = f.id and sc.status = 'pending') as claim_waiting,
    -- An address typed into the CRM wins over the published one. Automatic emails still use the published one.
    coalesce(r.email, c.email) as email,
    c.unsubscribed_at is not null as unsubscribed,
    coalesce(e.active, false) as auto_on,
    coalesce(e.sent, 0) as auto_sent,
    e.next_at as auto_next_at,
    greatest(e.last_at, l.last_at) as last_contact_at,
    r.stage as manual_stage, r.contact_name, r.follow_up_on, r.follow_up_note
  from public.fish_stores f
  left join lateral (select x.email, x.unsubscribed_at from public.store_contacts x where x.store_id = f.id limit 1) c on true
  left join lateral (
    select bool_or(x.status = 'active') as active, sum(x.sent_count)::int as sent, max(x.last_sent_at) as last_at,
           min(x.next_send_at) filter (where x.status = 'active') as next_at
    from public.email_campaign_enrollments x where x.store_id = f.id) e on true
  left join lateral (select max(x.created_at) as last_at from public.crm_log x where x.store_id = f.id and x.type in ('call', 'email')) l on true
  left join public.crm_records r on r.store_id = f.id
  where f.status = 'published'
) s;

-- Clubs: check it's real > ready > contacted > talking > setting up > running.
create or replace view public.crm_clubs as
select s.*,
  case
    when s.claimed and s.meetings > 0 and s.members > 1 then 'running'
    when s.claimed then 'setting_up'
    when s.club_status = 'closed' then 'closed'
    when s.manual_stage = 'not_interested' then 'not_interested'
    when s.manual_stage = 'talking' then 'talking'
    when s.last_contact_at is not null then 'contacted'
    when s.club_status = 'active' then 'ready'
    else 'to_check'
  end as stage
from (
  select k.id, k.name, k.slug, k.city, k.region as state, k.focus, k.listed,
    k.claimed_club_id is not null as claimed,
    k.claimed_club_id, cl.slug as club_slug,
    coalesce(cl.cards_ready, false) as takes_cards,
    cl.verified_at is not null as verified,
    (select count(*) from public.club_members m where m.club_id = k.claimed_club_id and m.status = 'active')::int as members,
    (select count(*) from public.events ev where ev.host_club_id = k.claimed_club_id and ev.status = 'published')::int as meetings,
    (select count(*) from public.known_club_watchers w where w.known_club_id = k.id)::int as watchers,
    exists (select 1 from public.club_claims cc where cc.known_club_id = k.id and cc.status = 'open') as claim_to_check,
    l.last_at as last_contact_at,
    r.stage as manual_stage, r.club_status, r.contact_name, r.email, r.phone, r.website, r.follow_up_on, r.follow_up_note
  from public.known_clubs k
  left join public.clubs cl on cl.id = k.claimed_club_id
  left join lateral (select max(x.created_at) as last_at from public.crm_log x where x.known_club_id = k.id and x.type in ('call', 'email')) l on true
  left join public.crm_records r on r.known_club_id = k.id
  where not k.hidden
) s;

-- Server only. These hold contact details, so nothing here is readable from a browser.
alter table public.crm_records enable row level security;
alter table public.crm_log enable row level security;
revoke all on public.crm_records, public.crm_log, public.crm_shops, public.crm_clubs from public, anon, authenticated;
grant all on public.crm_records, public.crm_log to service_role;
grant select on public.crm_shops, public.crm_clubs to service_role;
