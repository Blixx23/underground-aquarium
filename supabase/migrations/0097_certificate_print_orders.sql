-- Printed certificates: members can order their Foundations Mastery certificate
-- printed and mailed ($20) or framed ($50). Paid through Stripe Checkout (a
-- physical item, so not Apple in-app purchase). Chris prints and ships them.
-- Safe to run more than once. Only adds a new table.

create table if not exists public.certificate_print_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  certificate_id uuid not null references public.society_certificates (id),
  certificate_code text not null,
  recipient_name text not null,          -- exactly as printed (copied from the certificate, which is locked)
  course_title text,
  edition text not null check (edition in ('printed', 'framed')),
  amount_cents integer not null check (amount_cents > 0),
  -- pending: checkout opened, not paid (abandoned checkouts stay here and are ignored)
  -- paid: waiting for Chris to print and ship | shipped | refunded | canceled
  status text not null default 'pending' check (status in ('pending', 'paid', 'shipped', 'refunded', 'canceled')),
  stripe_session_id text unique,
  stripe_payment_intent text,           -- for refunds and the Open in Stripe link
  email text,
  ship_name text,
  ship_line1 text,
  ship_line2 text,
  ship_city text,
  ship_state text,
  ship_postal text,
  ship_country text,
  tracking text,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  shipped_at timestamptz,
  refunded_at timestamptz
);

create index if not exists certificate_print_orders_status on public.certificate_print_orders (status, paid_at);
create index if not exists certificate_print_orders_user on public.certificate_print_orders (user_id);

-- Members can see their own orders. Everything else (creating, marking paid
-- or shipped) happens on the server with the service key.
alter table public.certificate_print_orders enable row level security;
drop policy if exists "own print orders" on public.certificate_print_orders;
create policy "own print orders" on public.certificate_print_orders
  for select to authenticated using (user_id = auth.uid());
