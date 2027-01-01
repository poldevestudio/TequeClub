-- ============================================================================
-- TEQUECLUB · MIGRACIÓN DE PRECIOS BASE EDITABLES DESDE /admin.html
-- Ejecutar una sola vez en Supabase > SQL Editor (proyecto TequeClub)
-- ============================================================================

-- Agrega únicamente los 2 precios base (1 docena de Queso y 1 docena de JyQ).
-- El resto de los packs y combos se calculan automáticamente aplicando los
-- porcentajes oficiales vigentes en el backend (lib/catalog.js).
alter table public.store_settings
  add column if not exists price_queso_12 integer not null default 11500
    check (price_queso_12 >= 1000 and price_queso_12 <= 500000),
  add column if not exists price_jyq_12 integer not null default 13000
    check (price_jyq_12 >= 1000 and price_jyq_12 <= 500000);

update public.store_settings
set
  price_queso_12 = coalesce(price_queso_12, 11500),
  price_jyq_12 = coalesce(price_jyq_12, 13000)
where id = 'default';

grant usage on schema public to service_role;
grant select, insert, update, delete on public.store_settings to service_role;
