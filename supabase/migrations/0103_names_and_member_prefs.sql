-- 1) Names from Google/Apple. Apple sends the name a moment after the account
--    is created, so the sign-up trigger missed it. Copy it whenever it shows up,
--    only into a blank profile name (never overwrite what a member set).

update public.profiles p
set full_name = left(btrim(coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name')), 80)
from auth.users u
where u.id = p.id
  and nullif(btrim(p.full_name), '') is null
  and nullif(btrim(coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name')), '') is not null;

create or replace function public.sync_provider_name()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare v_name text := nullif(left(btrim(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', '')), 80), '');
begin
  if v_name is not null then
    update public.profiles set full_name = v_name
    where id = new.id and nullif(btrim(full_name), '') is null;
  end if;
  return new;
exception when others then
  return new; -- never block sign-in
end; $fn$;

drop trigger if exists on_auth_user_name on auth.users;
create trigger on_auth_user_name after update of raw_user_meta_data on auth.users
  for each row execute function public.sync_provider_name();

-- 2) Member preferences: a few optional answers that tailor the site.
--    Private: only the member and admins can read them.

create table if not exists public.member_prefs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  zip text check (zip is null or zip ~ '^[0-9]{5}$'),
  water_type text check (water_type is null or water_type in ('fresh', 'salt', 'both')),
  experience text check (experience is null or experience in ('new', 'some', 'expert')),
  answered_at timestamptz,
  skipped_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.member_prefs enable row level security;

drop policy if exists member_prefs_own_read on public.member_prefs;
create policy member_prefs_own_read on public.member_prefs for select
  using (user_id = auth.uid() or exists (select 1 from public.profiles where id = auth.uid() and is_admin));

drop policy if exists member_prefs_own_insert on public.member_prefs;
create policy member_prefs_own_insert on public.member_prefs for insert
  with check (user_id = auth.uid());

drop policy if exists member_prefs_own_update on public.member_prefs;
create policy member_prefs_own_update on public.member_prefs for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());
