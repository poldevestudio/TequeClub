/**
 * POST /api/wholesale-access
 * Registra los datos del comercio (wholesale_leads) y entrega token HMAC + lista mayorista (+5 docenas)
 * junto con la configuración pública de anillos de envío (envío gratis desde 10 docenas).
 */
import { WHOLESALE_PACKS, computeCatalogPricing } from '../lib/catalog.js';
import { getPublicShippingConfig } from '../lib/shipping.js';
import {
  generateLeadId,
  readJsonBody,
  sendJson,
  signWholesaleToken,
  validateWholesaleLeadInput
} from '../lib/security.js';
import { createWholesaleLead, getStoreSettings } from '../lib/store.js';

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
    return sendJson(res, 400, { error: 'El cuerpo de la solicitud no es un JSON válido.' });
  }

  const validation = validateWholesaleLeadInput(body);
  if (!validation.ok) {
    return sendJson(res, 400, { error: validation.error });
  }

  const leadId = generateLeadId();
  const wholesaleEnabled = process.env.ENABLE_WHOLESALE_CHECKOUT === 'true';

  try {
    const saved = await createWholesaleLead({
      id: leadId,
      ...validation.lead
    });

    const businessPayload = {
      firstName: saved.first_name,
      lastName: saved.last_name,
      businessName: saved.business_name,
      businessType: saved.business_type,
      phone: saved.phone,
      email: saved.email,
      barrio: saved.barrio,
      cuit: saved.cuit,
      socialOrAddress: saved.social_or_address
    };

    // Modo lanzamiento / lista de espera: captura el lead real en Supabase sin exponer precios ni habilitar compras
    if (!wholesaleEnabled) {
      return sendJson(res, 201, {
        waitlistMode: true,
        leadId: saved.id,
        business: businessPayload,
        message:
          '¡Gracias por registrarte! Próximamente habilitamos el portal mayorista (+10 docenas). Guardamos los datos de tu comercio para avisarte con prioridad por WhatsApp.'
      });
    }

    const wholesaleToken = signWholesaleToken(leadId);
    let wholesalePacks = WHOLESALE_PACKS;
    try {
      const settingsSnap = await getStoreSettings();
      wholesalePacks = computeCatalogPricing({
        queso12: settingsSnap.settings.price_queso_12,
        jyq12: settingsSnap.settings.price_jyq_12
      }).wholesalePacks;
    } catch {
      // Fallback a lista base
    }

    return sendJson(res, 201, {
      waitlistMode: false,
      leadId: saved.id,
      wholesaleToken,
      business: businessPayload,
      packs: wholesalePacks,
      shipping: getPublicShippingConfig()
    });
  } catch (err) {
    console.error('[wholesale-access] Error guardando lead:', err);
    return sendJson(res, 500, {
      error: 'No pudimos registrar tu comercio en este momento. Intentá nuevamente en unos segundos.'
    });
  }
}
