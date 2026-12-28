/**
 * POST /api/stock-check
 * Valida en el servidor si hay stock suficiente para el carrito propuesto
 * SIN revelar jamás cantidades numéricas de inventario al navegador.
 */
import { RETAIL_ITEMS_BY_ID } from '../lib/catalog.js';
import { evaluateStockAvailability } from '../lib/inventory.js';
import { readJsonBody, sendJson } from '../lib/security.js';
import { getInventorySnapshot, getStoreSettings } from '../lib/store.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    if (err.message === 'PAYLOAD_TOO_LARGE') {
      return sendJson(res, 413, { error: 'Solicitud demasiado grande.' });
    }
    return sendJson(res, 400, { error: 'JSON inválido.' });
  }

  const rawItems = Array.isArray(body?.items) ? body.items : [];
  if (rawItems.length === 0) {
    return sendJson(res, 200, { ok: true });
  }

  try {
    const [invSnap, settingsSnap] = await Promise.all([
      getInventorySnapshot(),
      getStoreSettings()
    ]);

    const check = evaluateStockAvailability({
      items: rawItems,
      inventoryMap: invSnap.items,
      storeSettings: settingsSnap.settings,
      catalogById: RETAIL_ITEMS_BY_ID
    });

    if (!check.ok) {
      return sendJson(res, 200, {
        ok: false,
        reason: check.reason,
        error: check.error
      });
    }

    return sendJson(res, 200, { ok: true });
  } catch (err) {
    console.error('[stock-check] Error validando disponibilidad:', err);
    return sendJson(res, 500, {
      ok: false,
      reason: 'server_error',
      error: 'No pudimos verificar disponibilidad en este momento. Intentá de nuevo.'
    });
  }
}
