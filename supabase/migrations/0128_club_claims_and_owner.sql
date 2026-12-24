-- 0128: a record of who claimed or added each club, with a clean undo, and changing a club's owner.
-- Safe to run more than once.

create table if not exists public.club_claims (
  id            uuid primary key default gen_random_uuid(),
  club_id       uuid references public.clubs (id) on delete set null,
  known_club_id uuid references public.known_clubs (id) on delete set null,
  user_id       uuid references auth.users (id) on delete set null,
  kind          text not null check (kind in ('claim', 'new')),
  role_text     text,
  club_name     text not null,
  status        text not null default 'open' check (status in ('open', 'ok', 'undone')),
  undo_state    jsonb,
  created_at    timestamptz not null default now(),
  decided_at    timestamptz,
  decided_by    uuid
);
create index if not exists club_claims_status_idx on public.club_claims (status, created_at);
create index if not exists club_claims_club_idx on public.club_claims (club_id);

-- Server only.
alter table public.club_claims enable row level security;
revoke all on public.club_claims from anon, authenticated;
grant all on public.club_claims to service_role;

-- Clubs claimed before this existed go in as already looked at.
insert into public.club_claims (club_id, known_club_id, user_id, kind, club_name, status, created_at, decided_at)
select k.claimed_club_id, k.id, k.claimed_by, 'claim', k.name, 'ok', coalesce(k.claimed_at, now()), now()
from public.known_clubs k
where k.claimed_club_id is not null
  and not exists (select 1 from public.club_claims c where c.club_id = k.claimed_club_id);

-- Undo a claim: the page closes, officers lose their access, card payments and auctions stop, and the
-- club can be claimed again. Nothing is deleted, so restore_club_claim can put it all back.
create or replace function public.undo_club_claim(p_claim uuid, p_admin uuid)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  c public.club_claims%rowtype;
  cl public.clubs%rowtype;
  st jsonb;
begin
  select * into c from public.club_claims where id = p_claim for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if c.status = 'undone' then return jsonb_build_object('ok', false, 'error', 'already_undone'); end if;
  select * into cl from public.clubs where id = c.club_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'club_gone'); end if;

  st := jsonb_build_object(
    'slug', cl.slug,
    'features', cl.features,
    'cards_ready', cl.cards_ready,
    'is_public', cl.is_public,
    'members', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'role', m.role, 'status', m.status))
                         from public.club_members m where m.club_id = cl.id and (m.role <> 'member' or m.user_id = c.user_id)), '[]'::jsonb),
    'auctions', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'status', a.status))
                          from public.auctions a where a.club_id = cl.id and a.status in ('draft', 'live')), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(e.id) from public.events e
                        where e.host_club_id = cl.id and e.show_in_directory), '[]'::jsonb)
  );

  update public.club_members m
    set role = 'member', status = case when m.user_id = c.user_id then 'lapsed' else m.status end
    where m.club_id = cl.id and (m.role <> 'member' or m.user_id = c.user_id);
  update public.auctions set status = 'cancelled', updated_at = now() where club_id = cl.id and status in ('draft', 'live');
  update public.events set show_in_directory = false where host_club_id = cl.id and show_in_directory;
  -- The address is freed up, so the real club can have it.
  update public.clubs
    set slug = cl.slug || '-closed-' || substr(replace(cl.id::text, '-', ''), 1, 6),
        features = (coalesce(cl.features, '{}'::jsonb) - 'beta') || '{"paused": true}'::jsonb,
        cards_ready = false,
        is_public = false
    where id = cl.id;
  update public.known_clubs
    set claimed_club_id = null, claimed_by = null, claimed_at = null, hidden = (c.kind = 'new' or hidden)
    where claimed_club_id = cl.id;
  update public.club_claims
    set status = 'undone', undo_state = st, decided_at = now(), decided_by = p_admin where id = c.id;
  return jsonb_build_object('ok', true, 'user_id', c.user_id, 'club_name', cl.name);
end; $fn$;

create or replace function public.restore_club_claim(p_claim uuid, p_admin uuid)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  c public.club_claims%rowtype;
  st jsonb;
  new_slug text;
begin
  select * into c from public.club_claims where id = p_claim for update;
  if not found or c.status <> 'undone' or c.undo_state is null then
    return jsonb_build_object('ok', false, 'error', 'not_undone');
  end if;
  if not exists (select 1 from public.clubs where id = c.club_id) then
    return jsonb_build_object('ok', false, 'error', 'club_gone');
  end if;
  if exists (select 1 from public.known_clubs where id = c.known_club_id and claimed_club_id is not null) then
    return jsonb_build_object('ok', false, 'error', 'claimed_again');
  end if;
  st := c.undo_state;
  new_slug := st->>'slug';
  if exists (select 1 from public.clubs where slug = new_slug and id <> c.club_id) then new_slug := null; end if;

  update public.clubs set
    slug = coalesce(new_slug, slug),
    features = coalesce(nullif(st->'features', 'null'::jsonb), '{}'::jsonb),
    cards_ready = coalesce((st->>'cards_ready')::boolean, false),
    is_public = coalesce((st->>'is_public')::boolean, false)
  where id = c.club_id;
  update public.club_members m set role = x.role, status = x.status
    from jsonb_to_recordset(st->'members') as x(id uuid, role text, status text)
    where m.id = x.id and m.club_id = c.club_id;
  -- Only auctions that still have time left come back, so nobody suddenly wins one that sat closed.
  update public.auctions a set status = x.status, updated_at = now()
    from jsonb_to_recordset(st->'auctions') as x(id uuid, status text)
    where a.id = x.id and a.club_id = c.club_id and a.ends_at > now();
  update public.events set show_in_directory = true
    where host_club_id = c.club_id and id in (select (jsonb_array_elements_text(st->'events'))::uuid);
  update public.known_clubs
    set claimed_club_id = c.club_id, claimed_by = c.user_id, claimed_at = c.created_at,
        hidden = case when c.kind = 'new' then false else hidden end
    where id = c.known_club_id;
  update public.club_claims set status = 'ok', undo_state = null, decided_at = now(), decided_by = p_admin where id = c.id;
  return jsonb_build_object('ok', true, 'user_id', c.user_id);
end; $fn$;

-- Hand a club to another member. The old owner stays on as an admin.
create or replace function public.transfer_club_owner(p_club uuid, p_member uuid)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  t public.club_members%rowtype;
begin
  perform 1 from public.clubs where id = p_club for update;
  select * into t from public.club_members where id = p_member and club_id = p_club for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if t.user_id is null then return jsonb_build_object('ok', false, 'error', 'no_account'); end if;
  if t.status <> 'active' then return jsonb_build_object('ok', false, 'error', 'not_active'); end if;
  if t.role = 'owner' then return jsonb_build_object('ok', false, 'error', 'already_owner'); end if;
  update public.club_members set role = 'admin' where club_id = p_club and role = 'owner';
  update public.club_members set role = 'owner' where id = t.id;
  return jsonb_build_object('ok', true, 'user_id', t.user_id);
end; $fn$;

revoke all on function public.undo_club_claim(uuid, uuid) from public, anon, authenticated;
revoke all on function public.restore_club_claim(uuid, uuid) from public, anon, authenticated;
revoke all on function public.transfer_club_owner(uuid, uuid) from public, anon, authenticated;
grant execute on function public.undo_club_claim(uuid, uuid) to service_role;
grant execute on function public.restore_club_claim(uuid, uuid) to service_role;
grant execute on function public.transfer_club_owner(uuid, uuid) to service_role;

-- Check: table_ready, private_to_you and lot_reports_ok should be true, and steps should be 3.
select
  to_regclass('public.club_claims') is not null as table_ready,
  not has_table_privilege('authenticated', 'public.club_claims', 'select')
    and not has_function_privilege('authenticated', 'public.transfer_club_owner(uuid, uuid)', 'execute') as private_to_you,
  not exists (select 1 from pg_constraint where conrelid = to_regclass('public.reports') and contype = 'c'
    and pg_get_constraintdef(oid) like '%target_type%') as lot_reports_ok,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('undo_club_claim', 'restore_club_claim', 'transfer_club_owner')) as steps,
  (select count(*) from public.club_claims) as clubs_on_record;
