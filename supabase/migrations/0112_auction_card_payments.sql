-- Card payments for online club auctions. Safe to run more than once.
-- Online auctions are card only. Each club connects its OWN Stripe account (Standard), and
-- winners pay the club directly with Underground Aquarium's 8% taken automatically. The club
-- is the seller, so refunds and chargebacks are the club's.
--  1. clubs.stripe_standard_account_id: the club's own Stripe account for auctions. Kept
--     apart from stripe_account_id (the older Express account club dues use), so dues keep
--     working exactly as they do now.
--  2. clubs.cards_ready: Stripe says the account can take card payments. Needed to run an auction.
--  3. auction_results.pay_by: when the winner has to pay by (48 hours after the lot closes).
--  4. auction_results.checkout_session_id: the Stripe checkout that paid it.
--  5. Future auctions take the 8% fee (platform_fee_bps = 800).

alter table public.clubs add column if not exists stripe_standard_account_id text;
alter table public.clubs add column if not exists cards_ready boolean not null default false;
create unique index if not exists clubs_stripe_standard_account_idx
  on public.clubs (stripe_standard_account_id) where stripe_standard_account_id is not null;

alter table public.auction_results add column if not exists pay_by timestamptz;
alter table public.auction_results add column if not exists checkout_session_id text;
create index if not exists auction_results_unpaid_idx
  on public.auction_results (paid_status, pay_by) where paid_status = 'unpaid';

alter table public.auctions alter column platform_fee_bps set default 800;

-- Winners get 48 hours to pay from when their lot closes.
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
      insert into public.auction_results (lot_id, auction_id, club_id, winner_id, seller_id, price_cents, pay_by)
        values (r.id, r.auction_id, r.club_id, r.leader_id, r.seller_id, r.current_bid_cents, now() + interval '48 hours')
        on conflict (lot_id) do nothing;
    else
      update public.auction_lots set status = 'unsold', updated_at = now() where id = r.id;
    end if;
    n := n + 1;
  end loop;

  update public.auctions a set status = 'ended', updated_at = now()
  where a.status = 'live' and a.ends_at <= now()
    and not exists (select 1 from public.auction_lots l where l.auction_id = a.id and l.status = 'open');
  return n;
end; $fn$;
revoke all on function public.close_ended_auction_lots() from public, anon, authenticated;
grant execute on function public.close_ended_auction_lots() to service_role;

-- Done. Shows the new columns.
select table_name, column_name from information_schema.columns
where table_schema = 'public'
  and ((table_name = 'clubs' and column_name in ('stripe_standard_account_id', 'cards_ready'))
    or (table_name = 'auction_results' and column_name in ('pay_by', 'checkout_session_id')))
order by table_name, column_name;
