-- Migración idempotente para columnas CRM y entrega por anillos en TequeClub
alter table public.wholesale_leads
  add column if not exists crm_status text not null default 'nuevo',
  add column if not exists owner_notes text not null default '',
  add column if not exists updated_at timestamptz not null default now();

alter table public.orders
  add column if not exists subtotal_ars integer not null default 0,
  add column if not exists shipping_ars integer not null default 0,
  add column if not exists shipping_ring text not null default '',
  add column if not exists shipping_ring_id integer,
  add column if not exists shipping_distance_km numeric(6,2),
  add column if not exists total_dozens integer not null default 0,
  add column if not exists delivery_address text not null default '',
  add column if not exists delivery_lot text not null default '',
  add column if not exists delivery_lat double precision,
  add column if not exists delivery_lng double precision,
  add column if not exists crm_status text not null default 'nuevo',
  add column if not exists fulfillment_status text not null default 'por_coordinar',
  add column if not exists owner_notes text not null default '';
