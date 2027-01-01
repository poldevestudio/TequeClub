/**
 * ============================================================================
 * TEQUECLUB · ADAPTADOR DE PERSISTENCIA (Pedidos + Leads Mayoristas)
 * ============================================================================
 * - Producción (Vercel): Supabase PostgreSQL vía PostgREST (0 dependencias).
 * - Desarrollo local: archivos JSON en .data/ para probar de punta a punta.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  DEFAULT_STORE_SETTINGS,
  INVENTORY_SKUS,
  computeInventoryConsumption,
  createDefaultLocalInventory,
  normalizeInventoryMap,
  normalizeStoreSettings
} from './inventory.js';

const LOCAL_ORDERS_PATH = path.resolve(process.cwd(), '.data', 'orders.json');
const LOCAL_LEADS_PATH = path.resolve(process.cwd(), '.data', 'wholesale-leads.json');
const LOCAL_INVENTORY_PATH = path.resolve(process.cwd(), '.data', 'inventory.json');
const LOCAL_SETTINGS_PATH = path.resolve(process.cwd(), '.data', 'store-settings.json');

function getSupabaseConfig() {
  const url = String(process.env.SUPABASE_URL || '')
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/rest\/v1$/i, '');
  const key = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (url && key) return { url, key };
  return null;
}

function assertStorageConfigured() {
  const sb = getSupabaseConfig();
  if (!sb && process.env.VERCEL === '1') {
    throw new Error('SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY son obligatorias en producción (Vercel).');
  }
  return sb;
}

async function readJsonFile(filePath) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (err) {
    if (err && err.code === 'ENOENT') return {};
    throw err;
  }
}

async function writeJsonFile(filePath, data) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  await fs.rename(tmpPath, filePath);
}

async function supabaseRequest(sb, endpoint, options = {}) {
  const isOpaqueSecretKey = sb.key.startsWith('sb_secret_');
  const authHeaders = isOpaqueSecretKey
    ? { apikey: sb.key }
    : { apikey: sb.key, Authorization: `Bearer ${sb.key}` };

  const res = await fetch(`${sb.url}/rest/v1/${endpoint}`, {
    ...options,
    headers: {
      ...authHeaders,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const error = new Error(`Supabase error (${res.status}): ${errText.slice(0, 240)}`);
    if (res.status === 400 && /PGRST204|42703|column/i.test(errText)) {
      error.code = 'SCHEMA_MIGRATION_REQUIRED';
    } else if (
      (res.status === 404 || res.status === 400) &&
      /PGRST205|42P01|Could not find the table|relation .* does not exist/i.test(errText)
    ) {
      error.code = 'INVENTORY_MIGRATION_REQUIRED';
    }
    throw error;
  }

  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

/* --- Pedidos (public.orders) --- */

export async function createOrder(order) {
  const sb = assertStorageConfigured();
  const nowIso = new Date().toISOString();
  const record = {
    ...order,
    created_at: order.created_at || nowIso,
    updated_at: nowIso
  };

  if (sb) {
    const rows = await supabaseRequest(sb, 'orders', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(record)
    });
    return Array.isArray(rows) ? rows[0] : record;
  }

  const db = await readJsonFile(LOCAL_ORDERS_PATH);
  db[record.id] = record;
  await writeJsonFile(LOCAL_ORDERS_PATH, db);
  return record;
}

export async function getOrderById(orderId) {
  const sb = assertStorageConfigured();
  if (!orderId || typeof orderId !== 'string') return null;

  if (sb) {
    const rows = await supabaseRequest(
      sb,
      `orders?id=eq.${encodeURIComponent(orderId)}&select=*&limit=1`,
      { method: 'GET' }
    );
    return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
  }

  const db = await readJsonFile(LOCAL_ORDERS_PATH);
  return db[orderId] || null;
}

export async function updateOrder(orderId, patch) {
  const sb = assertStorageConfigured();
  const safePatch = {
    ...patch,
    updated_at: new Date().toISOString()
  };

  if (sb) {
    const rows = await supabaseRequest(sb, `orders?id=eq.${encodeURIComponent(orderId)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(safePatch)
    });
    return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
  }

  const db = await readJsonFile(LOCAL_ORDERS_PATH);
  if (!db[orderId]) return null;
  db[orderId] = { ...db[orderId], ...safePatch };
  await writeJsonFile(LOCAL_ORDERS_PATH, db);
  return db[orderId];
}

function clampLimit(limit, fallback = 500) {
  const num = Number(limit);
  if (!Number.isFinite(num) || num < 1) return fallback;
  return Math.min(Math.floor(num), 1000);
}

function sortByCreatedDesc(rows) {
  return [...rows].sort((a, b) => {
    const timeA = Date.parse(a?.created_at || 0) || 0;
    const timeB = Date.parse(b?.created_at || 0) || 0;
    return timeB - timeA;
  });
}

export async function listOrders({ limit = 500 } = {}) {
  const sb = assertStorageConfigured();
  const safeLimit = clampLimit(limit, 500);

  if (sb) {
    const rows = await supabaseRequest(sb, `orders?select=*&order=created_at.desc&limit=${safeLimit}`, {
      method: 'GET'
    });
    return Array.isArray(rows) ? rows : [];
  }

  const db = await readJsonFile(LOCAL_ORDERS_PATH);
  return sortByCreatedDesc(Object.values(db)).slice(0, safeLimit);
}

/* --- Leads Comerciales Mayoristas (public.wholesale_leads) --- */

export async function createWholesaleLead(lead) {
  const sb = assertStorageConfigured();
  const record = {
    ...lead,
    created_at: lead.created_at || new Date().toISOString()
  };

  if (sb) {
    const rows = await supabaseRequest(sb, 'wholesale_leads', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(record)
    });
    return Array.isArray(rows) ? rows[0] : record;
  }

  const db = await readJsonFile(LOCAL_LEADS_PATH);
  db[record.id] = record;
  await writeJsonFile(LOCAL_LEADS_PATH, db);
  return record;
}

export async function getWholesaleLeadById(leadId) {
  const sb = assertStorageConfigured();
  if (!leadId || typeof leadId !== 'string') return null;

  if (sb) {
    const rows = await supabaseRequest(
      sb,
      `wholesale_leads?id=eq.${encodeURIComponent(leadId)}&select=*&limit=1`,
      { method: 'GET' }
    );
    return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
  }

  const db = await readJsonFile(LOCAL_LEADS_PATH);
  return db[leadId] || null;
}

export async function listWholesaleLeads({ limit = 500 } = {}) {
  const sb = assertStorageConfigured();
  const safeLimit = clampLimit(limit, 500);

  if (sb) {
    const rows = await supabaseRequest(
      sb,
      `wholesale_leads?select=*&order=created_at.desc&limit=${safeLimit}`,
      { method: 'GET' }
    );
    return Array.isArray(rows) ? rows : [];
  }

  const db = await readJsonFile(LOCAL_LEADS_PATH);
  return sortByCreatedDesc(Object.values(db)).slice(0, safeLimit);
}

export async function updateWholesaleLead(leadId, patch) {
  const sb = assertStorageConfigured();
  const safePatch = {
    ...patch,
    updated_at: new Date().toISOString()
  };

  if (sb) {
    const rows = await supabaseRequest(sb, `wholesale_leads?id=eq.${encodeURIComponent(leadId)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(safePatch)
    });
    return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
  }

  const db = await readJsonFile(LOCAL_LEADS_PATH);
  if (!db[leadId]) return null;
  db[leadId] = { ...db[leadId], ...safePatch };
  await writeJsonFile(LOCAL_LEADS_PATH, db);
  return db[leadId];
}

/* --- Inventario Privado (public.inventory) y Estado de Tienda (public.store_settings) --- */

export async function getInventorySnapshot() {
  const sb = assertStorageConfigured();

  if (sb) {
    try {
      const rows = await supabaseRequest(sb, 'inventory?select=*', { method: 'GET' });
      return {
        ready: true,
        items: normalizeInventoryMap(rows)
      };
    } catch (err) {
      if (err?.code === 'INVENTORY_MIGRATION_REQUIRED') {
        return {
          ready: false,
          items: normalizeInventoryMap(createDefaultLocalInventory())
        };
      }
      throw err;
    }
  }

  const localData = await readJsonFile(LOCAL_INVENTORY_PATH);
  const seeded = Object.keys(localData).length > 0 ? localData : createDefaultLocalInventory();
  return {
    ready: true,
    items: normalizeInventoryMap(seeded)
  };
}

export async function updateInventoryStock(stockUpdates) {
  const sb = assertStorageConfigured();
  const nowIso = new Date().toISOString();

  if (sb) {
    const payload = Object.entries(stockUpdates).map(([sku, stock]) => {
      const def = INVENTORY_SKUS.find((d) => d.sku === sku);
      return {
        sku,
        label: def?.label || sku,
        unit: def?.unit || 'unidades',
        stock: Math.max(0, Math.floor(Number(stock) || 0)),
        updated_at: nowIso
      };
    });

    if (payload.length > 0) {
      await supabaseRequest(sb, 'inventory?on_conflict=sku', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify(payload)
      });
    }
    return getInventorySnapshot();
  }

  const current = await readJsonFile(LOCAL_INVENTORY_PATH);
  const base = Object.keys(current).length > 0 ? current : createDefaultLocalInventory();
  for (const [sku, stock] of Object.entries(stockUpdates)) {
    const def = INVENTORY_SKUS.find((d) => d.sku === sku);
    base[sku] = {
      sku,
      label: def?.label || sku,
      unit: def?.unit || 'unidades',
      stock: Math.max(0, Math.floor(Number(stock) || 0)),
      updated_at: nowIso
    };
  }
  await writeJsonFile(LOCAL_INVENTORY_PATH, base);
  return {
    ready: true,
    items: normalizeInventoryMap(base)
  };
}

/**
 * Descuenta o repone inventario para una orden confirmada (idempotente junto
 * con `order.stock_deducted_at` en el webhook de Mercado Pago).
 * direction: -1 para descontar al pagarse, +1 para reponer ante devolución.
 */
export async function adjustInventoryForOrder(order, direction = -1) {
  const required = computeInventoryConsumption(order?.items || []);
  const hasAny = Object.values(required).some((qty) => qty > 0);
  if (!hasAny) return { adjusted: false };

  const snapshot = await getInventorySnapshot();
  if (!snapshot.ready) return { adjusted: false, reason: 'inventory_not_migrated' };

  const updates = {};
  for (const [sku, qty] of Object.entries(required)) {
    if (qty <= 0) continue;
    const current = snapshot.items[sku]?.stock ?? 0;
    updates[sku] = Math.max(0, current + direction * qty);
  }

  if (Object.keys(updates).length === 0) return { adjusted: false };
  const next = await updateInventoryStock(updates);
  return { adjusted: true, updates, items: next.items };
}

export async function getStoreSettings() {
  const sb = assertStorageConfigured();

  if (sb) {
    try {
      const rows = await supabaseRequest(sb, 'store_settings?id=eq.default&select=*&limit=1', {
        method: 'GET'
      });
      const hasRow = Array.isArray(rows) && rows.length > 0;
      const row = hasRow ? rows[0] : DEFAULT_STORE_SETTINGS;
      const pricingReady = hasRow
        ? Object.prototype.hasOwnProperty.call(row, 'price_queso_12') &&
          Object.prototype.hasOwnProperty.call(row, 'price_jyq_12')
        : true;
      return {
        ready: true,
        pricingReady,
        settings: normalizeStoreSettings(row)
      };
    } catch (err) {
      if (err?.code === 'INVENTORY_MIGRATION_REQUIRED') {
        return {
          ready: false,
          pricingReady: false,
          settings: normalizeStoreSettings(DEFAULT_STORE_SETTINGS)
        };
      }
      throw err;
    }
  }

  const localData = await readJsonFile(LOCAL_SETTINGS_PATH);
  return {
    ready: true,
    pricingReady: true,
    settings: normalizeStoreSettings(
      Object.keys(localData).length > 0 ? localData : DEFAULT_STORE_SETTINGS
    )
  };
}

export async function updateStoreSettings(patch) {
  const sb = assertStorageConfigured();
  const existing = await getStoreSettings();
  const current = existing.settings;
  const wantsPriceUpdate =
    patch.price_queso_12 !== undefined || patch.price_jyq_12 !== undefined;

  const nextRecord = {
    id: 'default',
    store_paused:
      patch.store_paused !== undefined ? Boolean(patch.store_paused) : current.store_paused,
    pause_message:
      patch.pause_message !== undefined ? String(patch.pause_message) : current.pause_message,
    updated_at: new Date().toISOString()
  };

  if (!sb || existing.pricingReady || wantsPriceUpdate) {
    nextRecord.price_queso_12 =
      patch.price_queso_12 !== undefined
        ? Math.round(Number(patch.price_queso_12))
        : current.price_queso_12;
    nextRecord.price_jyq_12 =
      patch.price_jyq_12 !== undefined
        ? Math.round(Number(patch.price_jyq_12))
        : current.price_jyq_12;
  }

  if (sb) {
    try {
      const rows = await supabaseRequest(sb, 'store_settings?on_conflict=id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify(nextRecord)
      });
      const saved = Array.isArray(rows) && rows.length > 0 ? rows[0] : nextRecord;
      const pricingReady =
        Object.prototype.hasOwnProperty.call(saved, 'price_queso_12') &&
        Object.prototype.hasOwnProperty.call(saved, 'price_jyq_12');
      return {
        ready: true,
        pricingReady,
        settings: normalizeStoreSettings(saved)
      };
    } catch (err) {
      if (err?.code === 'SCHEMA_MIGRATION_REQUIRED' && wantsPriceUpdate) {
        err.code = 'PRICING_MIGRATION_REQUIRED';
      }
      throw err;
    }
  }

  await writeJsonFile(LOCAL_SETTINGS_PATH, nextRecord);
  return {
    ready: true,
    pricingReady: true,
    settings: normalizeStoreSettings(nextRecord)
  };
}
