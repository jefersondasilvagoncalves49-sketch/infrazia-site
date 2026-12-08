-- INFRAZIA | Initial database schema
-- Apply in Supabase SQL Editor. No service-role keys or passwords belong in this file.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  role text not null default 'customer' check (role in ('customer', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  short_description text,
  description text,
  price_cents integer not null default 0 check (price_cents >= 0),
  currency text not null default 'BRL' check (currency = 'BRL'),
  category text,
  cover_path text,
  download_path text,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  status text not null default 'pending' check (status in ('pending', 'paid', 'cancelled', 'refunded')),
  total_cents integer not null check (total_cents >= 0),
  currency text not null default 'BRL' check (currency = 'BRL'),
  payment_provider text,
  provider_payment_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (payment_provider, provider_payment_id)
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  unit_price_cents integer not null check (unit_price_cents >= 0),
  quantity integer not null default 1 check (quantity > 0),
  created_at timestamptz not null default now()
);

create table if not exists public.payment_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  provider_event_id text not null,
  order_id uuid references public.orders(id) on delete set null,
  event_type text,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (provider, provider_event_id)
);

create index if not exists products_status_idx on public.products(status);
create index if not exists orders_user_created_idx on public.orders(user_id, created_at desc);
create index if not exists order_items_order_idx on public.order_items(order_id);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'name', new.email))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payment_events enable row level security;

drop policy if exists "Profiles: read own or admin" on public.profiles;
create policy "Profiles: read own or admin" on public.profiles
for select to authenticated
using (id = auth.uid() or public.is_admin());

drop policy if exists "Profiles: admin manages" on public.profiles;
create policy "Profiles: admin manages" on public.profiles
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Products: published are public" on public.products;
create policy "Products: published are public" on public.products
for select to anon, authenticated
using (status = 'published' or public.is_admin());

drop policy if exists "Products: admin manages" on public.products;
create policy "Products: admin manages" on public.products
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Orders: customer reads own or admin" on public.orders;
create policy "Orders: customer reads own or admin" on public.orders
for select to authenticated
using (user_id = auth.uid() or public.is_admin());

drop policy if exists "Orders: admin manages" on public.orders;
create policy "Orders: admin manages" on public.orders
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Order items: customer reads own or admin" on public.order_items;
create policy "Order items: customer reads own or admin" on public.order_items
for select to authenticated
using (
  public.is_admin()
  or exists (
    select 1 from public.orders o
    where o.id = order_id and o.user_id = auth.uid()
  )
);

drop policy if exists "Order items: admin manages" on public.order_items;
create policy "Order items: admin manages" on public.order_items
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Payment events: admin only" on public.payment_events;
create policy "Payment events: admin only" on public.payment_events
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

-- Private bucket for product files. Downloads will be authorized by the application
-- only after confirming a paid order; never make this bucket public.
insert into storage.buckets (id, name, public, file_size_limit)
values ('infrazia-products', 'infrazia-products', false, 26214400)
on conflict (id) do update set public = false, file_size_limit = 26214400;

drop policy if exists "INFRAZIA admins manage product files" on storage.objects;
create policy "INFRAZIA admins manage product files"
on storage.objects for all to authenticated
using (bucket_id = 'infrazia-products' and public.is_admin())
with check (bucket_id = 'infrazia-products' and public.is_admin());
