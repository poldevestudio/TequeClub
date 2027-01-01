-- ============================================================================
-- TEQUECLUB · ESQUEMA DE BASE DE DATOS PARA SUPABASE (PostgreSQL)
-- Ejecutar una sola vez en Supabase > SQL Editor
-- ============================================================================

-- 1. Base de comercios / compradores mayoristas registrados (+5 docenas)
create table if not exists public.wholesale_leads (
  id text primary key,                        -- Ej: WL-261226-3B9C
  first_name text not null,
  last_name text not null,
  business_name text not null,
  business_type text not null,
  phone text not null,
  email text not null,
  barrio text not null,
  cuit text not null default '',
  social_or_address text not null default '',
  crm_status text not null default 'nuevo'
    check (crm_status in ('nuevo', 'contactado', 'negociando', 'cliente', 'descartado')),
  owner_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_wholesale_leads_created_at on public.wholesale_leads (created_at desc);
create index if not exists idx_wholesale_leads_email on public.wholesale_leads (email);

alter table public.wholesale_leads enable row level security;

-- 2. Pedidos (minoristas y mayoristas) con anillos de envío + trazabilidad Mercado Pago
create table if not exists public.orders (
  id text primary key,                        -- Ej: TC-261226-4F8A
  order_type text not null default 'retail'
    check (order_type in ('retail', 'wholesale')),
  lead_id text references public.wholesale_leads(id) on delete set null,
  status text not null default 'pending'      -- pending | pending_payment | paid | rejected
    check (status in ('pending', 'pending_payment', 'paid', 'rejected')),
  status_token text not null,                 -- Token opaco por orden para /api/order-status
  items jsonb not null,                       -- Snapshot inmutable de ítems, salsas y precios cobrados
  subtotal_ars integer not null default 0 check (subtotal_ars >= 0),
  shipping_ars integer not null default 0 check (shipping_ars >= 0),
  shipping_ring text not null default '',
  shipping_ring_id integer,
  shipping_distance_km numeric(6,2),
  total_ars integer not null check (total_ars > 0),
  total_units integer not null check (total_units > 0),
  total_dozens integer not null default 0 check (total_dozens >= 0),
  has_wholesale boolean not null default false,
  delivery_mode text not null check (delivery_mode in ('envio', 'retiro')),
  barrio text not null default '',
  delivery_address text not null default '',
  delivery_lot text not null default '',
  delivery_lat double precision,
  delivery_lng double precision,
  format text not null,
  note text not null default '',
  customer_name text not null,
  customer_lastname text not null default '',
  customer_phone text not null,
  customer_email text not null default '',
  business_name text not null default '',
  business_type text not null default '',
  business_cuit text not null default '',
  business_social text not null default '',
  mp_preference_id text,
  mp_payment_id text,
  mp_payment_status text,
  paid_at timestamptz,
  owner_notified_at timestamptz,
  stock_deducted_at timestamptz,
  crm_status text not null default 'nuevo'
    check (crm_status in ('nuevo', 'contactado', 'negociando', 'cliente', 'descartado')),
  fulfillment_status text not null default 'por_coordinar'
    check (fulfillment_status in ('por_coordinar', 'en_preparacion', 'entregado')),
  owner_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_orders_type on public.orders (order_type);
create index if not exists idx_orders_status on public.orders (status);
create index if not exists idx_orders_created_at on public.orders (created_at desc);
create unique index if not exists idx_orders_mp_payment_id
  on public.orders (mp_payment_id)
  where mp_payment_id is not null;

-- Seguridad: habilitar RLS sin políticas públicas (solo accede el backend con service_role)
alter table public.orders enable row level security;

-- 3. Inventario privado (freezer y salsas) + configuración de pausa de tienda
create table if not exists public.inventory (
  sku text primary key,
  label text not null,
  unit text not null default 'unidades',
  stock integer not null default 0 check (stock >= 0),
  updated_at timestamptz not null default now()
);

alter table public.inventory enable row level security;

insert into public.inventory (sku, label, unit, stock)
values
  ('dozens_queso', 'Tequeños Clásicos de Queso', 'docenas', 0),
  ('dozens_jyq', 'Tequeños Jamón y Queso', 'docenas', 0),
  ('salsa-cheddar', 'Salsa Cheddar (90 g)', 'potecitos', 0),
  ('salsa-morron', 'Salsa de Morrón (90 g)', 'potecitos', 0),
  ('salsa-apio', 'Salsa de Apio (90 g)', 'potecitos', 0)
on conflict (sku) do nothing;

create table if not exists public.store_settings (
  id text primary key,
  store_paused boolean not null default false,
  pause_message text not null default 'Estamos reponiendo stock y coordinando entregas. ¡Volvemos muy pronto!',
  price_queso_12 integer not null default 11500 check (price_queso_12 >= 1000 and price_queso_12 <= 500000),
  price_jyq_12 integer not null default 13000 check (price_jyq_12 >= 1000 and price_jyq_12 <= 500000),
  updated_at timestamptz not null default now()
);

alter table public.store_settings enable row level security;

insert into public.store_settings (id, store_paused, pause_message, price_queso_12, price_jyq_12)
values (
  'default',
  false,
  'Estamos reponiendo stock y coordinando entregas. ¡Volvemos muy pronto!',
  11500,
  13000
)
on conflict (id) do nothing;

-- Permisos explícitos para el rol backend service_role (requerido en proyectos nuevos de Supabase)
grant usage on schema public to service_role;
grant select, insert, update, delete on public.wholesale_leads to service_role;
grant select, insert, update, delete on public.orders to service_role;
grant select, insert, update, delete on public.inventory to service_role;
grant select, insert, update, delete on public.store_settings to service_role;
