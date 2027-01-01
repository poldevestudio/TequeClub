/**
 * PATCH /api/admin-inventory
 * Endpoint privado del panel /admin.html para actualizar cantidades de stock
 * y el estado de pausa de la tienda en Supabase.
 */
import { assertSameOriginAdminMutation, requireAdminSession } from '../lib/admin-auth.js';
import { buildAdminPricingSummary } from '../lib/admin-service.js';
import { validateAdminInventoryPatch } from '../lib/inventory.js';
import { readJsonBody, sendJson } from '../lib/security.js';
import {
  getInventorySnapshot,
  getStoreSettings,
  updateInventoryStock,
  updateStoreSettings
} from '../lib/store.js';

export default async function handler(req, res) {
  if (req.method !== 'PATCH') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  if (!assertSameOriginAdminMutation(req, res)) return;

  const session = requireAdminSession(req, res);
  if (!session) return;

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    if (err.message === 'PAYLOAD_TOO_LARGE') {
      return sendJson(res, 413, { error: 'Solicitud demasiado grande.' });
    }
    return sendJson(res, 400, { error: 'Cuerpo JSON inválido.' });
  }

  const validation = validateAdminInventoryPatch(body);
  if (!validation.ok) {
    return sendJson(res, 400, { error: validation.error });
  }

  try {
    const invResult =
      Object.keys(validation.stockUpdates).length > 0
        ? await updateInventoryStock(validation.stockUpdates)
        : await getInventorySnapshot();

    const settingsResult = validation.settingsPatch
      ? await updateStoreSettings(validation.settingsPatch)
      : await getStoreSettings();

    return sendJson(res, 200, {
      ok: true,
      inventory: invResult.items,
      storeSettings: settingsResult.settings,
      pricing: buildAdminPricingSummary(settingsResult.settings),
      pricingReady: Boolean(settingsResult.pricingReady)
    });
  } catch (err) {
    if (err?.code === 'INVENTORY_MIGRATION_REQUIRED') {
      return sendJson(res, 409, {
        code: 'INVENTORY_MIGRATION_REQUIRED',
        error:
          'Primero ejecutá una sola vez el archivo supabase/migration-inventory.sql en el SQL Editor de Supabase para habilitar el control de stock.'
      });
    }
    if (err?.code === 'PRICING_MIGRATION_REQUIRED') {
      return sendJson(res, 409, {
        code: 'PRICING_MIGRATION_REQUIRED',
        error:
          'Primero ejecutá una sola vez el archivo supabase/migration-pricing.sql en el SQL Editor de Supabase para habilitar la edición de precios.'
      });
    }
    console.error('[admin-inventory] Error actualizando inventario/precios:', err);
    return sendJson(res, 500, {
      error: 'No pudimos guardar los cambios en este momento. Intentá nuevamente.'
    });
  }
}
