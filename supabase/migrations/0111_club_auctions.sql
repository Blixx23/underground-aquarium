-- Online club auctions (Phase 3). Safe to run more than once.
-- How bidding stays fair: every bid goes through ONE database function, place_auction_bid,
-- which locks the lot for a split second, checks the time by the database clock, settles
-- max bids (proxy bidding) and pushes the end time out 2 minutes when a bid lands near the
-- end. Two bids in the same millisecond can't both win. Only the server can call it.
--
--  1. auctions            one per club auction (dates, rules, increment, your fee in basis points)
--  2. auction_lots        what's for sale. Public-safe on purpose: price, bid count, end time,
--                         status. No bidder or winner is stored here, so everyone can read it
--                         and it can push live price updates to every open screen.
--  3. auction_lot_leaders who is winning and their hidden max bid (server only)
--  4. auction_bids        every bid, with the bidder's max (server only)
--  5. auction_results     winner, price and how it was paid, once a lot closes (server only)
--  6. place_auction_bid() and close_ended_auction_lots(), server only
-- Your fee is stored on each auction when it's made (platform_fee_bps, 100 = 1%), so a
-- later change never rewrites an auction that already ran.

do $chk$
begin
  if coalesce((select data_type from information_schema.columns
      where table_schema = 'public' and table_name = 'species' and column_name = 'id'), '') <> 'uuid' then
    raise exception 'species.id is not a uuid. Nothing was changed. Send this message to Claude.';
  end if;
end $chk$;

-- 1. Auctions.
create table if not exists public.auctions (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  slug text not null unique,
  title text not null check (char_length(title) between 1 and 120),
  description text check (description is null or char_length(description) <= 5000),
  rules text check (rules is null or char_length(rules) <= 5000),
  status text not null default 'draft' check (status in ('draft', 'live', 'ended', 'cancelled')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  pickup_area text check (pickup_area is null or char_length(pickup_area) <= 120),
  bid_increment_cents int not null default 100 check (bid_increment_cents between 25 and 10000),
  extend_seconds int not null default 120 check (extend_seconds between 0 and 600),
  cards_enabled boolean not null default false,
  platform_fee_bps int not null default 0 check (platform_fee_bps between 0 and 2000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index if not exists auctions_club_idx on public.auctions (club_id, starts_at desc);
create index if not exists auctions_status_idx on public.auctions (status, ends_at);
alter table public.auctions enable row level security;

-- 2. Lots (public-safe).
create table if not exists public.auction_lots (
  id uuid primary key default gen_random_uuid(),
  auction_id uuid not null references public.auctions(id) on delete cascade,
  club_id uuid not null references public.clubs(id) on delete cascade,
  seller_id uuid references auth.users(id) on delete set null,
  lot_number int not null,
  title text not null check (char_length(title) between 1 and 120),
  description text check (description is null or char_length(description) <= 2000),
  species_id uuid references public.species(id) on delete set null,
  quantity int not null default 1 check (quantity between 1 and 1000),
  photos jsonb not null default '[]'::jsonb check (jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) <= 6),
  starting_bid_cents int not null default 100 check (starting_bid_cents between 0 and 10000000),
  current_bid_cents int not null default 0,
  bid_count int not null default 0,
  ends_at timestamptz not null,
  status text not null default 'open' check (status in ('open', 'sold', 'unsold', 'withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (auction_id, lot_number)
);
create index if not exists auction_lots_auction_idx on public.auction_lots (auction_id, lot_number);
create index if not exists auction_lots_closing_idx on public.auction_lots (status, ends_at);
create index if not exists auction_lots_species_idx on public.auction_lots (species_id);
create index if not exists auction_lots_seller_idx on public.auction_lots (seller_id);
alter table public.auction_lots enable row level security;
-- Anyone may read lots of auctions that aren't drafts: that's what lets live prices stream.
drop policy if exists auction_lots_public_read on public.auction_lots;
create policy auction_lots_public_read on public.auction_lots for select
  using (exists (select 1 from public.auctions a where a.id = auction_id and a.status <> 'draft'));
-- The auction row itself (title, dates) is safe to read too, for the same live screens.
drop policy if exists auctions_public_read on public.auctions;
create policy auctions_public_read on public.auctions for select using (status <> 'draft');

-- 3. Who is winning each lot, and their hidden max.
create table if not exists public.auction_lot_leaders (
  lot_id uuid primary key references public.auction_lots(id) on delete cascade,
  leader_id uuid not null references auth.users(id) on delete cascade,
  leader_max_cents int not null,
  updated_at timestamptz not null default now()
);
alter table public.auction_lot_leaders enable row level security;

-- 4. Every bid.
create table if not exists public.auction_bids (
  id uuid primary key default gen_random_uuid(),
  lot_id uuid not null references public.auction_lots(id) on delete cascade,
  auction_id uuid not null references public.auctions(id) on delete cascade,
  bidder_id uuid not null references auth.users(id) on delete cascade,
  max_cents int not null,
  price_after_cents int not null,
  created_at timestamptz not null default now()
);
create index if not exists auction_bids_lot_idx on public.auction_bids (lot_id, created_at desc);
create index if not exists auction_bids_bidder_idx on public.auction_bids (bidder_id, created_at desc);
alter table public.auction_bids enable row level security;

-- 5. Results.
create table if not exists public.auction_results (
  lot_id uuid primary key references public.auction_lots(id) on delete cascade,
  auction_id uuid not null references public.auctions(id) on delete cascade,
  club_id uuid not null references public.clubs(id) on delete cascade,
  winner_id uuid references auth.users(id) on delete set null,
  seller_id uuid references auth.users(id) on delete set null,
  price_cents int not null,
  paid_status text not null default 'unpaid' check (paid_status in ('unpaid', 'paid_card', 'paid_at_club', 'void')),
  paid_at timestamptz,
  stripe_payment_intent text,
  platform_fee_cents int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists auction_results_auction_idx on public.auction_results (auction_id);
create index if not exists auction_results_winner_idx on public.auction_results (winner_id);
alter table public.auction_results enable row level security;

-- 6a. Place a bid. Returns json: ok, error, price, leading, ends_at, outbid (previous leader).
create or replace function public.place_auction_bid(p_lot uuid, p_bidder uuid, p_max_cents int)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  lot public.auction_lots%rowtype;
  auc public.auctions%rowtype;
  ldr public.auction_lot_leaders%rowtype;
  min_next int;
  new_price int;
  outbid uuid := null;
  is_leading boolean;
begin
  select * into lot from public.auction_lots where id = p_lot for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  select * into auc from public.auctions where id = lot.auction_id;
  if auc.status <> 'live' or now() < auc.starts_at then
    return jsonb_build_object('ok', false, 'error', 'not_open');
  end if;
  if lot.status <> 'open' or now() >= lot.ends_at then
    return jsonb_build_object('ok', false, 'error', 'ended');
  end if;
  if lot.seller_id = p_bidder then
    return jsonb_build_object('ok', false, 'error', 'own_lot');
  end if;

  select * into ldr from public.auction_lot_leaders where lot_id = p_lot;
  min_next := case when lot.bid_count = 0 then lot.starting_bid_cents
                   else lot.current_bid_cents + auc.bid_increment_cents end;

  if not found then
    if p_max_cents < min_next then
      return jsonb_build_object('ok', false, 'error', 'too_low', 'min', min_next);
    end if;
    new_price := lot.starting_bid_cents;
    insert into public.auction_lot_leaders (lot_id, leader_id, leader_max_cents) values (p_lot, p_bidder, p_max_cents);
    is_leading := true;
  elsif ldr.leader_id = p_bidder then
    -- Raising your own max: the price doesn't move.
    if p_max_cents <= ldr.leader_max_cents then
      return jsonb_build_object('ok', false, 'error', 'not_higher', 'min', ldr.leader_max_cents + 1);
    end if;
    update public.auction_lot_leaders set leader_max_cents = p_max_cents, updated_at = now() where lot_id = p_lot;
    new_price := lot.current_bid_cents;
    is_leading := true;
  else
    if p_max_cents < min_next then
      return jsonb_build_object('ok', false, 'error', 'too_low', 'min', min_next);
    end if;
    if p_max_cents > ldr.leader_max_cents then
      new_price := least(p_max_cents, ldr.leader_max_cents + auc.bid_increment_cents);
      outbid := ldr.leader_id;
      update public.auction_lot_leaders
        set leader_id = p_bidder, leader_max_cents = p_max_cents, updated_at = now() where lot_id = p_lot;
      is_leading := true;
    else
      -- The current leader's max covers it (ties go to whoever bid first).
      new_price := least(ldr.leader_max_cents, p_max_cents + auc.bid_increment_cents);
      is_leading := false;
    end if;
  end if;

  insert into public.auction_bids (lot_id, auction_id, bidder_id, max_cents, price_after_cents)
    values (p_lot, lot.auction_id, p_bidder, p_max_cents, new_price);

  update public.auction_lots set
    current_bid_cents = new_price,
    bid_count = bid_count + 1,
    ends_at = case when auc.extend_seconds > 0 and ends_at - now() < make_interval(secs => auc.extend_seconds)
                   then now() + make_interval(secs => auc.extend_seconds) else ends_at end,
    updated_at = now()
  where id = p_lot
  returning * into lot;

  return jsonb_build_object('ok', true, 'price', new_price, 'leading', is_leading,
                            'ends_at', lot.ends_at, 'outbid', outbid);
end; $fn$;

-- 6b. Close every lot whose time is up. Returns how many closed. Run by the server every minute.
create or replace function public.close_ended_auction_lots()
returns int language plpgsql security definer set search_path = public as $fn$
declare
  n int := 0;
  r record;
begin
  for r in
    select l.id, l.auction_id, l.club_id, l.seller_id, l.current_bid_cents, ld.leader_id
    from public.auction_lots l
    left join public.auction_lot_leaders ld on ld.lot_id = l.id
    where l.status = 'open' and l.ends_at <= now()
    for update of l skip locked
  loop
    if r.leader_id is not null then
      update public.auction_lots set status = 'sold', updated_at = now() where id = r.id;
      insert into public.auction_results (lot_id, auction_id, club_id, winner_id, seller_id, price_cents)
        values (r.id, r.auction_id, r.club_id, r.leader_id, r.seller_id, r.current_bid_cents)
        on conflict (lot_id) do nothing;
    else
      update public.auction_lots set status = 'unsold', updated_at = now() where id = r.id;
    end if;
    n := n + 1;
  end loop;

  -- An auction ends when none of its lots are still open.
  update public.auctions a set status = 'ended', updated_at = now()
  where a.status = 'live' and a.ends_at <= now()
    and not exists (select 1 from public.auction_lots l where l.auction_id = a.id and l.status = 'open');
  return n;
end; $fn$;

-- Only the server (service role) may call these.
revoke all on function public.place_auction_bid(uuid, uuid, int) from public, anon, authenticated;
revoke all on function public.close_ended_auction_lots() from public, anon, authenticated;
grant execute on function public.place_auction_bid(uuid, uuid, int) to service_role;
grant execute on function public.close_ended_auction_lots() to service_role;

-- Live price updates: stream changes to auction_lots to open screens.
do $rt$
begin
  alter publication supabase_realtime add table public.auction_lots;
exception when duplicate_object then null;
end $rt$;

-- Done. Lists the five new tables and two functions.
select 'table' as kind, table_name as name from information_schema.tables
  where table_schema = 'public'
    and table_name in ('auctions', 'auction_lots', 'auction_lot_leaders', 'auction_bids', 'auction_results')
union all
select 'function', routine_name from information_schema.routines
  where routine_schema = 'public' and routine_name in ('place_auction_bid', 'close_ended_auction_lots');
