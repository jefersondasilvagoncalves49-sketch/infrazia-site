-- INFRAZIA | Remote support requests
create table if not exists public.support_requests (
  id uuid primary key default gen_random_uuid(),
  ticket_number bigint generated always as identity unique,
  customer_name text not null check (char_length(customer_name) between 2 and 120),
  customer_phone text not null check (char_length(customer_phone) between 10 and 30),
  service text not null check (char_length(service) between 2 and 80),
  device text,
  problem text not null check (char_length(problem) between 10 and 3000),
  preferred_weekday text not null,
  preferred_time text not null,
  status text not null default 'new'
    check (status in ('new','contacted','quoted','scheduled','in_progress','waiting_customer','completed','cancelled')),
  quote_cents integer check (quote_cents is null or quote_cents >= 0),
  admin_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists support_requests_status_created_idx
  on public.support_requests(status, created_at desc);
create index if not exists support_requests_phone_idx
  on public.support_requests(customer_phone);

alter table public.support_requests enable row level security;

drop policy if exists "Support requests: admins manage" on public.support_requests;
create policy "Support requests: admins manage"
  on public.support_requests for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

revoke all on public.support_requests from anon, authenticated;
grant select, update on public.support_requests to authenticated;
grant usage, select on sequence public.support_requests_ticket_number_seq to authenticated;

comment on table public.support_requests is
  'Solicitações de suporte remoto INFRAZIA. Criação somente pelo endpoint server-side; leitura/gestão apenas por administradores.';
