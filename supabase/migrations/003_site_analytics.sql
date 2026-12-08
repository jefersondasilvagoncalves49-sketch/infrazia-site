-- Analytics anônimo da loja INFRAZIA.
-- Os visitantes recebem um identificador aleatório de sessão; não armazenamos IP, nome ou e-mail.
create table if not exists public.site_events (
  id uuid primary key default gen_random_uuid(),
  event_name text not null check (event_name in ('page_view','product_view','buy_click','session_ping')),
  visitor_id text not null,
  page_path text not null,
  product_id uuid null,
  product_name text null,
  referrer text null,
  utm_source text null,
  device_type text not null default 'unknown',
  created_at timestamptz not null default now()
);

create index if not exists site_events_created_at_idx on public.site_events (created_at desc);
create index if not exists site_events_event_created_idx on public.site_events (event_name, created_at desc);
create index if not exists site_events_visitor_created_idx on public.site_events (visitor_id, created_at desc);

alter table public.site_events drop constraint if exists site_events_event_name_check;
alter table public.site_events add constraint site_events_event_name_check check (event_name in ('page_view','product_view','buy_click','session_ping'));

alter table public.site_events enable row level security;
revoke all on public.site_events from anon, authenticated;
grant select, insert on public.site_events to service_role;
