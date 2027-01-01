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
  computeCatalogPricing,
  getWhatsAppPhone
} from '../lib/catalog.js';
import { buildPublicAvailabilityFlags } from '../lib/inventory.js';
import { getPublicShippingConfig } from '../lib/shipping.js';
import { sendJson } from '../lib/security.js';
import { getInventorySnapshot, getStoreSettings } from '../lib/store.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  const mpConfigured = Boolean(process.env.MP_ACCESS_TOKEN);
  const localSimEnabled =
    process.env.ALLOW_LOCAL_PAYMENT_SIMULATION === 'true' && process.env.VERCEL !== '1';

  let availability = {
    storePaused: false,
    pauseMessage: '',
    flavorAvailability: { queso: true, jyq: true },
    packs: RETAIL_PACKS.map((p) => ({ ...p, outOfStock: false })),
    sauces: SAUCE_ADDONS.map((s) => ({ ...s, outOfStock: false }))
  };

  try {
    const [invSnap, settingsSnap] = await Promise.all([
      getInventorySnapshot(),
      getStoreSettings()
    ]);
    const livePricing = computeCatalogPricing({
      queso12: settingsSnap.settings.price_queso_12,
      jyq12: settingsSnap.settings.price_jyq_12
    });
    availability = buildPublicAvailabilityFlags(
      livePricing.retailPacks,
      livePricing.sauces,
      invSnap.items,
      settingsSnap.settings
    );
  } catch (err) {
    console.error('[catalog] Error consultando disponibilidad/precios (fallback por defecto):', err);
  }

  return sendJson(res, 200, {
    brand: BRAND_INFO,
    whatsappPhone: getWhatsAppPhone(),
    paymentMode: mpConfigured ? 'mercadopago' : localSimEnabled ? 'local_simulation' : 'unconfigured',
    storePaused: availability.storePaused,
    pauseMessage: availability.pauseMessage,
    flavorAvailability: availability.flavorAvailability,
    barrios: VALID_BARRIOS,
    formats: VALID_FORMATS,
    packs: availability.packs,
    sauces: availability.sauces,
    shipping: getPublicShippingConfig()
  });
}
