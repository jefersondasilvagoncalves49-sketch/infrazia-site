-- Geolocalização aproximada para Analytics INFRAZIA, fornecida pelos cabeçalhos da Vercel.
-- Não armazena IP, GPS, nome ou e-mail dos visitantes.
alter table public.site_events
  add column if not exists country_code text,
  add column if not exists region_code text,
  add column if not exists city text,
  add column if not exists is_bot boolean not null default false,
  add column if not exists bot_name text;

create index if not exists site_events_geo_created_idx
  on public.site_events (created_at desc, country_code, region_code, city);

-- Analytics escalável: agregações executadas no PostgreSQL, sem transferir milhares de eventos para a função serverless.
create index if not exists site_events_created_visitor_idx
  on public.site_events (created_at desc, visitor_id);
create index if not exists site_events_product_created_idx
  on public.site_events (created_at desc, product_name)
  where event_name = 'product_view';
create index if not exists orders_created_status_idx
  on public.orders (created_at desc, status);

create or replace function public.admin_site_analytics(
  p_since timestamptz,
  p_today timestamptz,
  p_last5 timestamptz,
  p_timezone text default 'America/Sao_Paulo'
)
returns jsonb
language sql
security definer
set search_path = public
as $$
with raw_events as (
  select event_name, visitor_id, page_path, product_name, referrer, utm_source, device_type, country_code, region_code, city, is_bot, bot_name, created_at
  from public.site_events
  where created_at >= p_since
),
events as (
  select * from raw_events where is_bot = false
),
bot_events as (
  select * from raw_events where is_bot = true
),
sessions as (
  select distinct on (visitor_id)
    visitor_id, referrer, utm_source, device_type, country_code, region_code, city
  from events
  order by visitor_id, created_at asc
),
paid_orders as (
  select id, total_cents, created_at
  from public.orders
  where created_at >= p_since and status = 'paid'
),
daily as (
  select
    d::date as day_date,
    count(distinct e.visitor_id) as visitors,
    count(*) filter (where e.event_name = 'page_view') as views
  from generate_series(
    (now() at time zone p_timezone)::date - 6,
    (now() at time zone p_timezone)::date,
    interval '1 day'
  ) d
  left join events e
    on (e.created_at at time zone p_timezone)::date = d::date
  group by d::date
),
products as (
  select product_name as name, count(*) as value
  from events
  where event_name = 'product_view' and nullif(product_name, '') is not null
  group by product_name
  order by value desc
  limit 8
),
pages as (
  select page_path as name, count(*) as value
  from events
  where event_name = 'page_view'
  group by page_path
  order by value desc
  limit 8
),
sources as (
  select
    coalesce(nullif(utm_source, ''), nullif(split_part(referrer, '/', 3), ''), 'Acesso direto') as name,
    count(*) as value
  from sessions
  group by 1
  order by value desc
  limit 8
),
devices as (
  select coalesce(nullif(device_type, ''), 'unknown') as name, count(*) as value
  from sessions
  group by 1
  order by value desc
  limit 4
),
geo_visitors as (
  select distinct on (visitor_id) visitor_id, country_code, region_code, city
  from events
  where country_code is not null or region_code is not null or city is not null
  order by visitor_id, created_at asc
),
countries as (
  select country_code as name, count(*) as value
  from geo_visitors where country_code is not null
  group by country_code order by value desc limit 10
),
states as (
  select
    case
      when country_code = 'US' and region_code = 'CA' then 'Califórnia'
      when country_code = 'CA' and region_code = 'CA' then 'Canadá (CA)'
      when country_code = 'BR' and region_code = 'SP' then 'São Paulo'
      else region_code
    end as name,
    count(*) as value
  from geo_visitors
  where region_code is not null
  group by 1
  order by value desc
  limit 10
),
cities as (
  select city as name, count(*) as value
  from geo_visitors where city is not null
  group by city order by value desc limit 10
),
bot_sessions as (
  select distinct visitor_id from bot_events
),
bots as (
  select coalesce(nullif(bot_name, ''), 'Bot não identificado') as name,
         count(distinct visitor_id) as value
  from bot_events
  group by 1
  order by value desc
  limit 8
),
orders_summary as (
  select
    count(*) as total,
    count(*) filter (where status = 'pending') as pending,
    count(*) filter (where status = 'paid') as paid,
    coalesce(sum(total_cents) filter (where status = 'paid'), 0) as revenue
  from public.orders
  where created_at >= p_since
)
select jsonb_build_object(
  'period_days', 30,
  'bot_visitors_30d', (select count(*) from bot_sessions),
  'bot_events_30d', (select count(*) from bot_events),
  'visitors_today', (select count(distinct visitor_id) from events where created_at >= ((now() at time zone p_timezone)::date::timestamp at time zone p_timezone)),
  'visitors_30d', (select count(distinct visitor_id) from events),
  'visitors_now', (select count(distinct visitor_id) from events where created_at >= p_last5),
  'page_views_30d', (select count(*) from events where event_name = 'page_view'),
  'product_views_30d', (select count(*) from events where event_name = 'product_view'),
  'buy_clicks_30d', (select count(*) from events where event_name = 'buy_click'),
  'orders_30d', (select total from orders_summary),
  'paid_orders_30d', (select paid from orders_summary),
  'pending_orders', (select pending from orders_summary),
  'revenue_cents_30d', (select revenue from orders_summary),
  'conversion_rate', case when (select count(distinct visitor_id) from events) > 0
    then (select paid from orders_summary)::numeric * 100 / (select count(distinct visitor_id) from events)
    else 0 end,
  'daily', coalesce((select jsonb_agg(jsonb_build_object(
    'day', to_char(day_date, 'DD/MM'), 'visitors', visitors, 'views', views,
    'sales', 0, 'revenue_cents', 0
  ) order by day_date) from daily), '[]'::jsonb),
  'products', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'value', value)) from products), '[]'::jsonb),
  'pages', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'value', value)) from pages), '[]'::jsonb),
  'sources', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'value', value)) from sources), '[]'::jsonb),
  'devices', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'value', value)) from devices), '[]'::jsonb),
  'countries', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'value', value)) from countries), '[]'::jsonb),
  'states', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'value', value)) from states), '[]'::jsonb),
  'cities', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'value', value)) from cities), '[]'::jsonb),
  'bots', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'value', value)) from bots), '[]'::jsonb)
);
$$;

revoke all on function public.admin_site_analytics(timestamptz, timestamptz, timestamptz, text) from public, anon, authenticated;
grant execute on function public.admin_site_analytics(timestamptz, timestamptz, timestamptz, text) to service_role;
