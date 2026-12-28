-- ============================================================================
-- TEQUECLUB · MIGRACIÓN DE INVENTARIO PRIVADO Y PAUSA DE TIENDA
-- Ejecutar una sola vez en Supabase > SQL Editor (proyecto TequeClub)
-- ============================================================================

-- 1. Tabla de inventario real del freezer y cocina (solo accesible por backend service_role)
create table if not exists public.inventory (
  sku text primary key,
  label text not null,
  unit text not null default 'unidades',
  stock integer not null default 0 check (stock >= 0),
  updated_at timestamptz not null default now()
);

alter table public.inventory enable row level security;

-- Semilla inicial en 0 para los 5 SKUs reales (no sobrescribe si ya cargaste stock)
insert into public.inventory (sku, label, unit, stock)
values
  ('dozens_queso', 'Tequeños Clásicos de Queso', 'docenas', 0),
  ('dozens_jyq', 'Tequeños Jamón y Queso', 'docenas', 0),
  ('salsa-cheddar', 'Salsa Cheddar (90 g)', 'potecitos', 0),
  ('salsa-morron', 'Salsa de Morrón (90 g)', 'potecitos', 0),
  ('salsa-apio', 'Salsa de Apio (90 g)', 'potecitos', 0)
on conflict (sku) do nothing;

-- 2. Tabla de estado global de tienda (pausa temporal desde /admin.html)
create table if not exists public.store_settings (
  id text primary key,
  store_paused boolean not null default false,
  pause_message text not null default 'Estamos reponiendo stock y coordinando entregas. ¡Volvemos muy pronto!',
  updated_at timestamptz not null default now()
);

alter table public.store_settings enable row level security;

insert into public.store_settings (id, store_paused, pause_message)
values (
  'default',
  false,
  'Estamos reponiendo stock y coordinando entregas. ¡Volvemos muy pronto!'
)
on conflict (id) do nothing;

-- 3. Columna de trazabilidad en orders para garantizar descuento idempotente al aprobarse en MP
alter table public.orders
  add column if not exists stock_deducted_at timestamptz;

-- 4. Permisos explícitos para el rol backend service_role
grant usage on schema public to service_role;
grant select, insert, update, delete on public.inventory to service_role;
grant select, insert, update, delete on public.store_settings to service_role;
grant select, insert, update, delete on public.orders to service_role;
