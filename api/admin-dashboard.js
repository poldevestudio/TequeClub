/**
 * ============================================================================
 * GET /api/admin-dashboard — Datos consolidados del Panel de Administración
 * ============================================================================
 * Requiere cookie de sesión válida. Devuelve las 3 vistas separadas:
 *  - retailLeads     (leads minoristas / pedidos iniciados sin pagar)
 *  - wholesaleLeads  (comercios registrados en mayorista.html)
 *  - completedOrders (pedidos pagos confirmados minoristas y mayoristas)
 */
import { requireAdminSession } from '../lib/admin-auth.js';
import { buildAdminDashboardData } from '../lib/admin-service.js';
import { sendJson } from '../lib/security.js';
import {
  getInventorySnapshot,
  getStoreSettings,
  listOrders,
  listWholesaleLeads
} from '../lib/store.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  const session = requireAdminSession(req, res);
  if (!session) return;

  try {
    const [orders, wholesaleLeads, invSnap, settingsSnap] = await Promise.all([
      listOrders({ limit: 600 }),
      listWholesaleLeads({ limit: 600 }),
      getInventorySnapshot(),
      getStoreSettings()
    ]);

    const dashboard = buildAdminDashboardData({
      orders,
      wholesaleLeads,
      inventory: invSnap.items,
      storeSettings: settingsSnap.settings,
      inventoryReady: invSnap.ready && settingsSnap.ready,
      pricingReady: Boolean(settingsSnap.pricingReady)
    });
    return sendJson(res, 200, dashboard);
  } catch (err) {
    console.error('[admin-dashboard] Error consultando base de datos:', err);
    return sendJson(res, 500, {
      error: 'No pudimos cargar los datos desde la base. Verificá la conexión con Supabase e intentá de nuevo.'
    });
  }
}
