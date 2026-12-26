/**
 * ============================================================================
 * PATCH /api/admin-record — Actualiza seguimiento o notas de un lead/pedido
 * ============================================================================
 * Permite a la dueña marcar leads como contactados, cambiar el estado de
 * entrega de pedidos pagados y guardar notas internas en Supabase.
 */
import { assertSameOriginAdminMutation, requireAdminSession } from '../lib/admin-auth.js';
import {
  sanitizeOrderForAdmin,
  sanitizeWholesaleLeadForAdmin,
  validateAdminRecordPatch
} from '../lib/admin-service.js';
import { readJsonBody, sendJson } from '../lib/security.js';
import { updateOrder, updateWholesaleLead } from '../lib/store.js';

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

  const validation = validateAdminRecordPatch(body);
  if (!validation.ok) {
    return sendJson(res, 400, { error: validation.error });
  }

  try {
    if (validation.entity === 'wholesale_lead') {
      const updated = await updateWholesaleLead(validation.id, validation.patch);
      if (!updated) {
        return sendJson(res, 404, { error: 'No encontramos ese lead mayorista.' });
      }
      return sendJson(res, 200, {
        ok: true,
        entity: 'wholesale_lead',
        record: sanitizeWholesaleLeadForAdmin(updated)
      });
    }

    const updated = await updateOrder(validation.id, validation.patch);
    if (!updated) {
      return sendJson(res, 404, { error: 'No encontramos ese pedido.' });
    }
    return sendJson(res, 200, {
      ok: true,
      entity: 'order',
      record: sanitizeOrderForAdmin(updated)
    });
  } catch (err) {
    if (err?.code === 'SCHEMA_MIGRATION_REQUIRED') {
      return sendJson(res, 409, {
        code: 'SCHEMA_MIGRATION_REQUIRED',
        error: 'Para guardar estados y notas internas primero ejecutá el archivo supabase/migration-admin-panel.sql en el SQL Editor de Supabase.'
      });
    }
    console.error('[admin-record] Error actualizando registro:', err);
    return sendJson(res, 500, {
      error: 'No pudimos guardar los cambios en este momento. Intentá nuevamente.'
    });
  }
}
