/**
 * ============================================================================
 * TEQUECLUB · ADAPTADOR DE PERSISTENCIA (Pedidos + Leads Mayoristas)
 * ============================================================================
 * - Producción (Vercel): Supabase PostgreSQL vía PostgREST (0 dependencias).
 * - Desarrollo local: archivos JSON en .data/ para probar de punta a punta.
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const LOCAL_ORDERS_PATH = path.resolve(process.cwd(), '.data', 'orders.json');
const LOCAL_LEADS_PATH = path.resolve(process.cwd(), '.data', 'wholesale-leads.json');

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
