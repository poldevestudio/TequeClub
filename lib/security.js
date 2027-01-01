/**
 * ============================================================================
 * TEQUECLUB · SEGURIDAD, VALIDACIÓN DE PAYLOADS, ANILLOS Y FIRMA DE WEBHOOKS MP
 * ============================================================================
 */
import crypto from 'node:crypto';
import {
  RETAIL_ITEMS_BY_ID,
  VALID_BARRIOS,
  VALID_BUSINESS_TYPES,
  VALID_FORMATS,
  WHOLESALE_PACKS_BY_ID,
  computeCatalogPricing
} from './catalog.js';
import { evaluateShipping } from './shipping.js';
import { formatFlavorsSummary } from './inventory.js';

const MAX_QTY_PER_ITEM = 20;
const MAX_TOTAL_ITEMS = 50;
const MIN_WHOLESALE_DOZENS = 10;

function getInternalSigningSecret() {
  const secret =
    process.env.MP_WEBHOOK_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.MP_ACCESS_TOKEN;

  if (secret) return secret;

  if (process.env.VERCEL === '1') {
    throw new Error('Falta una clave secreta de servidor para firmar tokens en producción.');
  }
  return 'tequeclub-local-dev-signing-key';
}

/**
 * Genera un ID legible y no secuencial con prefijo configurable (TC o WL).
 */
export function generatePrefixedId(prefix = 'TC') {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${yy}${mm}${dd}-${rand}`;
}

export function generateOrderId() {
  return generatePrefixedId('TC');
}

export function generateLeadId() {
  return generatePrefixedId('WL');
}

export function generateStatusToken() {
  return crypto.randomBytes(24).toString('hex');
}

export function signWholesaleToken(leadId) {
  return crypto
    .createHmac('sha256', getInternalSigningSecret())
    .update(`wholesale:${leadId}`)
    .digest('hex');
}

export function verifyWholesaleToken(leadId, token) {
  if (!leadId || !token) return false;
  return safeEqual(signWholesaleToken(leadId), String(token));
}

export function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function sanitizeText(value, maxLen = 180) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizePhone(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/\D/g, '').slice(0, 15);
}

export function sanitizeEmail(value) {
  return sanitizeText(value, 120).toLowerCase();
}

export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

/**
 * Valida el formulario de registro comercial obligatorio para desbloquear
 * la lista y el carrito mayorista (mínimo 10 docenas).
 */
export function validateWholesaleLeadInput(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Completá los datos del comercio para continuar.' };
  }

  const firstName = sanitizeText(body.firstName, 60);
  const lastName = sanitizeText(body.lastName, 60);
  const businessName = sanitizeText(body.businessName, 100);
  const businessType = sanitizeText(body.businessType, 60);
  const phone = sanitizePhone(body.phone);
  const email = sanitizeEmail(body.email);
  const barrio = sanitizeText(body.barrio, 60);
  const cuit = sanitizeText(body.cuit, 20);
  const socialOrAddress = sanitizeText(body.socialOrAddress, 140);

  if (firstName.length < 2) {
    return { ok: false, error: 'Ingresá tu nombre.' };
  }
  if (lastName.length < 2) {
    return { ok: false, error: 'Ingresá tu apellido.' };
  }
  if (businessName.length < 2) {
    return { ok: false, error: 'Ingresá el nombre de tu comercio o emprendimiento.' };
  }
  if (!VALID_BUSINESS_TYPES.includes(businessType)) {
    return { ok: false, error: 'Seleccioná el rubro de tu comercio.' };
  }
  if (phone.length < 8) {
    return { ok: false, error: 'Ingresá un número de WhatsApp válido (mínimo 8 dígitos).' };
  }
  if (!isValidEmail(email)) {
    return { ok: false, error: 'Ingresá un correo electrónico válido.' };
  }
  if (barrio.length < 2) {
    return { ok: false, error: 'Ingresá la localidad o barrio donde está tu comercio.' };
  }

  return {
    ok: true,
    lead: {
      first_name: firstName,
      last_name: lastName,
      business_name: businessName,
      business_type: businessType,
      phone,
      email,
      barrio,
      cuit,
      social_or_address: socialOrAddress
    }
  };
}

/**
 * Valida estrictamente el payload de POST /api/create-order (minorista y mayorista),
 * calcula subtotal de productos + salsas Y recalcula el anillo de envío EXCLUSIVAMENTE
 * en el servidor.
 */
export function validateAndBuildOrderDraft(body, options = {}) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Solicitud inválida.' };
  }

  const orderType = body.orderType === 'wholesale' ? 'wholesale' : 'retail';
  const dynamicCatalog = options?.basePrices ? computeCatalogPricing(options.basePrices) : null;
  const allowedItemMap =
    orderType === 'wholesale'
      ? dynamicCatalog?.wholesalePacksById || WHOLESALE_PACKS_BY_ID
      : dynamicCatalog?.retailItemsById || RETAIL_ITEMS_BY_ID;

  if (!Array.isArray(body.items) || body.items.length === 0) {
    return { ok: false, error: 'Sumá al menos un pack de tequeños antes de continuar al pago.' };
  }

  const mergedQuantities = new Map();
  const mergedFlavors = new Map();
  for (const raw of body.items) {
    if (!raw || typeof raw.id !== 'string') {
      return { ok: false, error: 'Formato de ítem inválido.' };
    }
    const item = allowedItemMap.get(raw.id);
    if (!item) {
      return {
        ok: false,
        error:
          orderType === 'wholesale'
            ? 'Seleccioná solo presentaciones del catálogo mayorista.'
            : 'El ítem seleccionado no corresponde a la tienda minorista.'
      };
    }
    const qty = Number(raw.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY_PER_ITEM) {
      return { ok: false, error: `Cantidad inválida para ${item.name} (entre 1 y ${MAX_QTY_PER_ITEM}).` };
    }
    mergedQuantities.set(item.id, (mergedQuantities.get(item.id) || 0) + qty);

    // Para combos combinables (> 1 docena), validar distribución de sabores (Opción A) si viene enviada
    if (item.category === 'pack' && Number(item.dozens || 0) > 1 && raw.flavors !== undefined) {
      const f = raw.flavors;
      const queso = Number(f?.queso);
      const jyq = Number(f?.jyq);
      const expectedDozens = qty * Number(item.dozens || 0);
      if (
        !f ||
        typeof f !== 'object' ||
        !Number.isInteger(queso) ||
        !Number.isInteger(jyq) ||
        queso < 0 ||
        jyq < 0 ||
        queso + jyq !== expectedDozens
      ) {
        return {
          ok: false,
          error: `Elegí cómo repartir las ${expectedDozens} docenas de ${item.name} entre Queso y Jamón y Queso.`
        };
      }
      const prevF = mergedFlavors.get(item.id) || { queso: 0, jyq: 0 };
      mergedFlavors.set(item.id, { queso: prevF.queso + queso, jyq: prevF.jyq + jyq });
    }
  }

  let totalItemQty = 0;
  let subtotalArs = 0;
  let totalUnits = 0;
  let totalDozens = 0;
  const items = [];

  for (const [id, qty] of mergedQuantities.entries()) {
    const pack = allowedItemMap.get(id);
    if (qty > MAX_QTY_PER_ITEM) {
      return { ok: false, error: `Máximo ${MAX_QTY_PER_ITEM} unidades por ítem en un mismo pedido.` };
    }
    totalItemQty += qty;
    const subtotal = qty * pack.price;
    subtotalArs += subtotal;
    totalUnits += qty * Number(pack.yieldUnits || 0);
    const itemDozens = qty * Number(pack.dozens || 0);
    totalDozens += itemDozens;

    let flavors = null;
    if (pack.id === 'queso-12') {
      flavors = { queso: itemDozens, jyq: 0 };
    } else if (pack.id === 'jyq-12') {
      flavors = { queso: 0, jyq: itemDozens };
    } else if (pack.category === 'pack' && itemDozens > 0) {
      const explicit = mergedFlavors.get(pack.id);
      if (explicit && explicit.queso + explicit.jyq === itemDozens) {
        flavors = explicit;
      } else {
        const queso = Math.ceil(itemDozens / 2);
        flavors = { queso, jyq: itemDozens - queso };
      }
    }

    items.push({
      id: pack.id,
      category: pack.category || 'pack',
      name: pack.name,
      weight: pack.weight,
      qty,
      unit_price: pack.price,
      subtotal,
      dozens: itemDozens,
      yield_units: qty * Number(pack.yieldUnits || 0),
      ...(flavors ? { flavors, flavors_label: formatFlavorsSummary(flavors) } : {}),
      is_wholesale: orderType === 'wholesale'
    });
  }

  if (totalItemQty > MAX_TOTAL_ITEMS) {
    return {
      ok: false,
      error: `Para pedidos mayores a ${MAX_TOTAL_ITEMS} unidades, escribinos directo por WhatsApp.`
    };
  }

  // No permitir comprar solo salsas sin al menos 1 docena de tequeños
  if (totalDozens < 1) {
    return {
      ok: false,
      error: 'Sumá al menos 1 docena de tequeños para poder agregar salsas y confirmar el pedido.'
    };
  }

  if (orderType === 'wholesale' && totalDozens < MIN_WHOLESALE_DOZENS) {
    return {
      ok: false,
      error: `El pedido mayorista requiere un mínimo de ${MIN_WHOLESALE_DOZENS} docenas (${MIN_WHOLESALE_DOZENS * 12} tequeños).`
    };
  }

  const deliveryMode = body.deliveryMode === 'retiro' ? 'retiro' : 'envio';
  const barrio = sanitizeText(body.barrio || body.delivery?.barrio || '', 60);
  const deliveryAddress = sanitizeText(body.delivery?.address || body.address || '', 160);
  const deliveryLot = sanitizeText(body.delivery?.lot || body.lot || '', 80);
  const deliveryLat = deliveryMode === 'envio' ? Number(body.delivery?.lat ?? body.lat) : null;
  const deliveryLng = deliveryMode === 'envio' ? Number(body.delivery?.lng ?? body.lng) : null;

  if (deliveryMode === 'envio') {
    if (!barrio) {
      return { ok: false, error: 'Elegí tu localidad o barrio para coordinar el envío.' };
    }
    if (deliveryAddress.length < 4) {
      return { ok: false, error: 'Ingresá tu dirección (calle y altura o nombre del barrio) para ubicar el envío.' };
    }
  }

  const shippingQuote = evaluateShipping({
    lat: deliveryLat,
    lng: deliveryLng,
    totalDozens,
    orderType,
    deliveryMode
  });

  if (!shippingQuote.ok) {
    return { ok: false, error: shippingQuote.error };
  }

  const shippingArs = shippingQuote.feeArs;
  const totalArs = subtotalArs + shippingArs;
  const format = VALID_FORMATS.includes(body.format) ? body.format : VALID_FORMATS[0];
  const note = sanitizeText(body.note, 220);

  const shippingFields = {
    subtotal_ars: subtotalArs,
    shipping_ars: shippingArs,
    shipping_ring: shippingQuote.ringName,
    shipping_ring_id: shippingQuote.ringId,
    shipping_distance_km: shippingQuote.distanceKm,
    delivery_address: deliveryMode === 'envio' ? deliveryAddress : 'Retiro en Matheu',
    delivery_lot: deliveryMode === 'envio' ? deliveryLot : '',
    delivery_lat: deliveryMode === 'envio' ? Math.round(deliveryLat * 1e6) / 1e6 : null,
    delivery_lng: deliveryMode === 'envio' ? Math.round(deliveryLng * 1e6) / 1e6 : null
  };

  if (orderType === 'wholesale') {
    const leadId = sanitizeText(body.leadId, 40);
    const wholesaleToken = sanitizeText(body.wholesaleToken, 128);
    if (!verifyWholesaleToken(leadId, wholesaleToken)) {
      return {
        ok: false,
        error: 'Primero registrá los datos de tu comercio para habilitar el pedido mayorista.'
      };
    }

    const leadCheck = validateWholesaleLeadInput({
      firstName: body.customer?.firstName,
      lastName: body.customer?.lastName,
      businessName: body.business?.name,
      businessType: body.business?.type,
      phone: body.customer?.phone,
      email: body.customer?.email,
      barrio: body.business?.barrio || barrio,
      cuit: body.business?.cuit,
      socialOrAddress: body.business?.socialOrAddress
    });
    if (!leadCheck.ok) {
      return { ok: false, error: leadCheck.error };
    }

    const l = leadCheck.lead;
    return {
      ok: true,
      draft: {
        order_type: 'wholesale',
        lead_id: leadId,
        items,
        total_ars: totalArs,
        total_units: totalUnits,
        total_dozens: totalDozens,
        has_wholesale: true,
        delivery_mode: deliveryMode,
        barrio: deliveryMode === 'envio' ? barrio : l.barrio,
        ...shippingFields,
        format,
        note,
        customer_name: l.first_name,
        customer_lastname: l.last_name,
        customer_phone: l.phone,
        customer_email: l.email,
        business_name: l.business_name,
        business_type: l.business_type,
        business_cuit: l.cuit,
        business_social: l.social_or_address
      }
    };
  }

  // Minorista
  const customerName = sanitizeText(body.customer?.name, 80);
  const customerPhone = sanitizePhone(body.customer?.phone);

  if (customerName.length < 2) {
    return { ok: false, error: 'Ingresá tu nombre para identificar el pedido.' };
  }
  if (customerPhone.length < 8) {
    return { ok: false, error: 'Ingresá un número de WhatsApp válido (mínimo 8 dígitos, ej: 11 5555-5555).' };
  }

  return {
    ok: true,
    draft: {
      order_type: 'retail',
      lead_id: null,
      items,
      total_ars: totalArs,
      total_units: totalUnits,
      total_dozens: totalDozens,
      has_wholesale: false,
      delivery_mode: deliveryMode,
      barrio: deliveryMode === 'envio' ? barrio : 'Matheu (Retiro)',
      ...shippingFields,
      format,
      note,
      customer_name: customerName,
      customer_lastname: '',
      customer_phone: customerPhone,
      customer_email: '',
      business_name: '',
      business_type: '',
      business_cuit: '',
      business_social: ''
    }
  };
}

/**
 * Verifica la firma criptográfica x-signature de Mercado Pago Webhooks.
 */
export function verifyMercadoPagoSignature({ xSignature, xRequestId, dataId, secret }) {
  if (!secret || !xSignature || !dataId) {
    return { valid: false, reason: 'missing_signature_or_secret' };
  }

  const parts = {};
  for (const segment of String(xSignature).split(',')) {
    const [k, v] = segment.split('=').map((s) => s.trim());
    if (k && v) parts[k] = v;
  }

  const ts = parts.ts;
  const v1 = parts.v1;
  if (!ts || !v1) {
    return { valid: false, reason: 'malformed_x_signature' };
  }

  const tsNum = Number(ts);
  if (Number.isFinite(tsNum)) {
    const tsMs = tsNum > 1e12 ? tsNum : tsNum * 1000;
    const ageMs = Math.abs(Date.now() - tsMs);
    if (ageMs > 10 * 60 * 1000) {
      return { valid: false, reason: 'stale_timestamp' };
    }
  }

  const normalizedId = String(dataId).toLowerCase();
  const manifestParts = [`id:${normalizedId};`];
  if (xRequestId) manifestParts.push(`request-id:${String(xRequestId)};`);
  manifestParts.push(`ts:${ts};`);
  const manifest = manifestParts.join('');

  const expected = crypto.createHmac('sha256', secret).update(manifest).digest('hex');

  const isMatch = safeEqual(expected, v1.toLowerCase());
  return { valid: isMatch, reason: isMatch ? 'ok' : 'signature_mismatch' };
}

export function getQueryParam(req, name) {
  if (req.query && req.query[name] !== undefined) {
    return req.query[name];
  }
  try {
    const url = new URL(req.url, 'http://localhost');
    return url.searchParams.get(name);
  } catch {
    return null;
  }
}

export function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.end(JSON.stringify(payload));
}

export async function readJsonBody(req, maxBytes = 64 * 1024) {
  if (req.body && typeof req.body === 'object') {
    return req.body;
  }
  if (typeof req.body === 'string') {
    return req.body ? JSON.parse(req.body) : {};
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) {
      throw new Error('PAYLOAD_TOO_LARGE');
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : {};
}
