/**
 * GET /api/catalog
 * Entrega ÚNICAMENTE el catálogo minorista público (packs + salsas adicionales)
 * y la configuración pública de anillos de envío desde Matheu.
 */
import {
  BRAND_INFO,
  RETAIL_PACKS,
  SAUCE_ADDONS,
  VALID_BARRIOS,
  VALID_FORMATS,
  getWhatsAppPhone
} from '../lib/catalog.js';
import { getPublicShippingConfig } from '../lib/shipping.js';
import { sendJson } from '../lib/security.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  const mpConfigured = Boolean(process.env.MP_ACCESS_TOKEN);
  const localSimEnabled =
    process.env.ALLOW_LOCAL_PAYMENT_SIMULATION === 'true' && process.env.VERCEL !== '1';

  return sendJson(res, 200, {
    brand: BRAND_INFO,
    whatsappPhone: getWhatsAppPhone(),
    paymentMode: mpConfigured ? 'mercadopago' : localSimEnabled ? 'local_simulation' : 'unconfigured',
    barrios: VALID_BARRIOS,
    formats: VALID_FORMATS,
    packs: RETAIL_PACKS,
    sauces: SAUCE_ADDONS,
    shipping: getPublicShippingConfig()
  });
}
