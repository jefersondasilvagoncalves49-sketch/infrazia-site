-- INFRAZIA | InfinitePay checkout for guest purchases
-- Apply this migration in Supabase SQL Editor before enabling checkout.

alter table public.orders
  alter column user_id drop not null;

alter table public.orders
  add column if not exists customer_email text,
  add column if not exists provider_order_nsu text unique,
  add column if not exists checkout_url text,
  add column if not exists provider_transaction_nsu text,
  add column if not exists provider_invoice_slug text;

create index if not exists orders_provider_order_nsu_idx
  on public.orders(provider_order_nsu);

-- Keep order records private. Server-side Vercel functions use the service-role key.
-- No anonymous insert/update policies are added.
