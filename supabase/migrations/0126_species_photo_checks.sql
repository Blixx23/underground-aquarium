-- 0126: where the AI's check of each member species photo is kept. Safe to run more than once.
-- Its own private table, because species_photos can be read by the public and by the member.
create table if not exists public.species_photo_checks (
  photo_id    uuid primary key references public.species_photos (id) on delete cascade,
  status      text not null default 'checking' check (status in ('checking', 'done', 'failed')),
  review      jsonb,
  error       text,
  attempts    integer not null default 1,
  started_at  timestamptz not null default now(),
  checked_at  timestamptz,
  notified_at timestamptz
);

-- Server only: no policies, and no direct access for members or visitors.
alter table public.species_photo_checks enable row level security;
revoke all on public.species_photo_checks from anon, authenticated;
grant all on public.species_photo_checks to service_role;

-- Check: both should be true.
select
  to_regclass('public.species_photo_checks') is not null as table_ready,
  not has_table_privilege('authenticated', 'public.species_photo_checks', 'select')
    and not has_table_privilege('anon', 'public.species_photo_checks', 'select') as private_to_you;
