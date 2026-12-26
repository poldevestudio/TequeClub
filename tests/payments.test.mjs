import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

import {
  generateLeadId,
  generateOrderId,
  generateStatusToken,
  signWholesaleToken,
  validateAndBuildOrderDraft,
  validateWholesaleLeadInput,
  verifyMercadoPagoSignature,
  verifyWholesaleToken
} from '../lib/security.js';
import {
  buildVerifiedWhatsAppMessage,
  RETAIL_PACKS,
  SAUCE_ADDONS,
  WHOLESALE_PACKS
} from '../lib/catalog.js';
import { evaluateShipping, DEFAULT_ORIGIN } from '../lib/shipping.js';

test('Catálogo incluye Queso ($11.500), Jamón y Queso ($13.000), 3 salsas y mayorista desde 10 docenas', () => {
  assert.equal(RETAIL_PACKS.some((p) => p.isWholesale), false);
  assert.equal(RETAIL_PACKS.find((p) => p.id === 'queso-12').price, 11500);
  assert.equal(RETAIL_PACKS.find((p) => p.id === 'jyq-12').price, 13000);

  const sauceIds = SAUCE_ADDONS.map((s) => s.id);
  assert.deepEqual(sauceIds, ['salsa-cheddar', 'salsa-morron', 'salsa-apio']);

  assert.equal(WHOLESALE_PACKS.every((p) => p.isWholesale && p.dozens >= 10), true);
});

test('Motor de anillos calcula distancia Haversine, tarifas y bonificaciones exactamente según reglas', () => {
  // Anillo 0 (0 - 2.5 km: Matheu / Campo Chico ~1.75 km) -> GRATIS desde 1 docena
  const r0 = evaluateShipping({ lat: -34.4071, lng: -58.8211, totalDozens: 1, orderType: 'retail', deliveryMode: 'envio' });
  assert.equal(r0.ok, true);
  assert.equal(r0.ringId, 0);
  assert.equal(r0.feeArs, 0);
  assert.equal(r0.isFree, true);

  // Anillo 1 (2.5 - 5.0 km: Pilar del Este / Zelaya ~4.58 km) -> $1.500 con 1 doc., GRATIS desde 2 doc.
  const r1Paid = evaluateShipping({ lat: -34.3728, lng: -58.8700, totalDozens: 1, orderType: 'retail', deliveryMode: 'envio' });
  assert.equal(r1Paid.ok, true);
  assert.equal(r1Paid.ringId, 1);
  assert.equal(r1Paid.feeArs, 1500);
  assert.equal(r1Paid.missingDozensForFree, 1);

  const r1Free = evaluateShipping({ lat: -34.3728, lng: -58.8700, totalDozens: 2, orderType: 'retail', deliveryMode: 'envio' });
  assert.equal(r1Free.ok, true);
  assert.equal(r1Free.feeArs, 0);
  assert.equal(r1Free.isFree, true);

  // Anillo 2 (5.0 - 7.2 km: Belén de Escobar ~5.77 km / Mercado Maschwitz ~7.04 km) -> $2.000 con 2 doc., GRATIS desde 3 doc.
  const r2Paid = evaluateShipping({ lat: -34.3461, lng: -58.7961, totalDozens: 2, orderType: 'retail', deliveryMode: 'envio' });
  assert.equal(r2Paid.ok, true);
  assert.equal(r2Paid.ringId, 2);
  assert.equal(r2Paid.feeArs, 2000);

  const r2Free = evaluateShipping({ lat: -34.3461, lng: -58.7961, totalDozens: 3, orderType: 'retail', deliveryMode: 'envio' });
  assert.equal(r2Free.feeArs, 0);
  assert.equal(r2Free.isFree, true);

  // Anillo 3 (7.2 - 11.5 km: Maschwitz Mall ~8.06 km / Puertos ~10.89 km) -> $3.000 con 3 doc., GRATIS desde 4 doc.
  const r3Paid = evaluateShipping({ lat: -34.3958, lng: -58.7380, totalDozens: 3, orderType: 'retail', deliveryMode: 'envio' });
  assert.equal(r3Paid.ok, true);
  assert.equal(r3Paid.ringId, 3);
  assert.equal(r3Paid.feeArs, 3000);

  const r3Free = evaluateShipping({ lat: -34.3958, lng: -58.7380, totalDozens: 4, orderType: 'retail', deliveryMode: 'envio' });
  assert.equal(r3Free.feeArs, 0);
  assert.equal(r3Free.isFree, true);

  // Mayorista en Anillo 3: 5 docenas paga $3.000, 10 docenas es GRATIS
  const w5 = evaluateShipping({ lat: -34.3958, lng: -58.7380, totalDozens: 5, orderType: 'wholesale', deliveryMode: 'envio' });
  assert.equal(w5.feeArs, 3000);
  assert.equal(w5.isFree, false);

  const w10 = evaluateShipping({ lat: -34.3958, lng: -58.7380, totalDozens: 10, orderType: 'wholesale', deliveryMode: 'envio' });
  assert.equal(w10.feeArs, 0);
  assert.equal(w10.isFree, true);

  // Fuera de radio (> 11.5 km, ej. Obelisco CABA) -> rechazado
  const out = evaluateShipping({ lat: -34.6037, lng: -58.3816, totalDozens: 4, orderType: 'retail', deliveryMode: 'envio' });
  assert.equal(out.ok, false);
  assert.equal(out.inRange, false);

  // Zona excluida al sur de Panamericana Ramal Pilar (Tortuguitas / Del Viso / Grand Bourg) -> rechazada aunque esté a < 11.5 km
  const tortuguitas = evaluateShipping({ lat: -34.4700, lng: -58.7580, totalDozens: 4, orderType: 'retail', deliveryMode: 'envio' });
  assert.equal(tortuguitas.ok, false);
  assert.equal(tortuguitas.excludedZone, true);

  const delViso = evaluateShipping({ lat: -34.4550, lng: -58.7980, totalDozens: 4, orderType: 'retail', deliveryMode: 'envio' });
  assert.equal(delViso.ok, false);
  assert.equal(delViso.excludedZone, true);
});

test('validateAndBuildOrderDraft (minorista) suma salsas, recalcula envío en servidor y bloquea solo salsas', () => {
  // 1 docena queso ($11.500) + 2 salsas ($3.000) + envío Anillo 3 ($3.000) = $17.500
  const okRetail = validateAndBuildOrderDraft({
    orderType: 'retail',
    items: [
      { id: 'queso-12', qty: 1, price: 1 },
      { id: 'salsa-cheddar', qty: 1 },
      { id: 'salsa-apio', qty: 1 }
    ],
    deliveryMode: 'envio',
    barrio: 'Ing. Maschwitz',
    delivery: {
      barrio: 'Ing. Maschwitz',
      address: 'Av. Villanueva 1450',
      lot: '',
      lat: -34.3895,
      lng: -58.7425
    },
    customer: { name: 'Lucía Pérez', phone: '+54 9 11 5555-4444' },
    note: 'Para el viernes'
  });

  assert.equal(okRetail.ok, true);
  assert.equal(okRetail.draft.subtotal_ars, 11500 + 3000);
  assert.equal(okRetail.draft.shipping_ars, 3000);
  assert.equal(okRetail.draft.total_ars, 17500);
  assert.equal(okRetail.draft.shipping_ring, 'Anillo 3');
  assert.equal(okRetail.draft.total_dozens, 1);

  // No permite comprar solo salsas sin tequeños
  const onlySauce = validateAndBuildOrderDraft({
    orderType: 'retail',
    items: [{ id: 'salsa-morron', qty: 2 }],
    deliveryMode: 'retiro',
    customer: { name: 'Lucía', phone: '1155554444' }
  });
  assert.equal(onlySauce.ok, false);

  // Bloquea packs mayoristas desde tienda minorista
  const blockedMix = validateAndBuildOrderDraft({
    orderType: 'retail',
    items: [{ id: 'mayorista-10doc', qty: 1 }],
    deliveryMode: 'retiro',
    customer: { name: 'Lucía', phone: '1155554444' }
  });
  assert.equal(blockedMix.ok, false);
});

test('validateWholesaleLeadInput + token HMAC + validateAndBuildOrderDraft (mayorista +10 doc envío gratis)', () => {
  const leadRes = validateWholesaleLeadInput({
    firstName: 'Martín',
    lastName: 'González',
    businessName: 'Pádel Club Escobar',
    businessType: 'Cancha de Pádel / Fútbol 5',
    phone: '11 4444-3333',
    email: 'compras@padelescobar.com.ar',
    barrio: 'Belén de Escobar',
    cuit: '30-71234567-8',
    socialOrAddress: '@padelescobar'
  });
  assert.equal(leadRes.ok, true);

  const leadId = generateLeadId();
  assert.match(leadId, /^WL-\d{6}-[0-9A-F]{4}$/);
  const token = signWholesaleToken(leadId);
  assert.equal(verifyWholesaleToken(leadId, token), true);

  // 10 docenas en Anillo 3 (Belén de Escobar) -> envío GRATIS ($0)
  const okWholesale10 = validateAndBuildOrderDraft({
    orderType: 'wholesale',
    leadId,
    wholesaleToken: token,
    items: [{ id: 'mayorista-10doc', qty: 1, price: 5 }],
    deliveryMode: 'envio',
    barrio: 'Belén de Escobar',
    delivery: {
      barrio: 'Belén de Escobar',
      address: 'Av. Tapia de Cruz 650',
      lat: -34.3461,
      lng: -58.7961
    },
    customer: { firstName: 'Martín', lastName: 'González', phone: '1144443333', email: 'compras@padelescobar.com.ar' },
    business: {
      name: 'Pádel Club Escobar',
      type: 'Cancha de Pádel / Fútbol 5',
      barrio: 'Belén de Escobar',
      cuit: '30-71234567-8',
      socialOrAddress: '@padelescobar'
    }
  });

  assert.equal(okWholesale10.ok, true);
  assert.equal(okWholesale10.draft.subtotal_ars, 72000);
  assert.equal(okWholesale10.draft.shipping_ars, 0);
  assert.equal(okWholesale10.draft.total_ars, 72000);
  assert.equal(okWholesale10.draft.total_dozens, 10);
});

test('verifyMercadoPagoSignature y buildVerifiedWhatsAppMessage con link a Google Maps', () => {
  const secret = 'mi-webhook-secret-super-seguro';
  const dataId = '1234567890';
  const reqId = 'req-abc-999';
  const nowSec = Math.floor(Date.now() / 1000);
  const manifest = `id:${dataId};request-id:${reqId};ts:${nowSec};`;
  const validSig = crypto.createHmac('sha256', secret).update(manifest).digest('hex');

  assert.equal(
    verifyMercadoPagoSignature({ xSignature: `ts=${nowSec},v1=${validSig}`, xRequestId: reqId, dataId, secret }).valid,
    true
  );

  const id = generateOrderId();
  assert.match(id, /^TC-\d{6}-[0-9A-F]{4}$/);
  assert.equal(generateStatusToken().length, 48);

  const msg = buildVerifiedWhatsAppMessage({
    id,
    order_type: 'retail',
    has_wholesale: false,
    items: [{ name: 'Combo Juntada', weight: '2 docenas', qty: 1, subtotal: 22000 }],
    subtotal_ars: 22000,
    shipping_ars: 0,
    shipping_ring: 'Anillo 1',
    shipping_distance_km: 2.3,
    total_ars: 22000,
    total_dozens: 2,
    total_units: 24,
    delivery_mode: 'envio',
    barrio: 'Matheu',
    delivery_address: 'Ruta 25 km 4',
    delivery_lat: DEFAULT_ORIGIN.lat,
    delivery_lng: DEFAULT_ORIGIN.lng,
    format: 'Congelados listos para cocinar',
    customer_name: 'Matías',
    mp_payment_id: '987654321'
  });

  assert.ok(msg.includes('TequeClub'));
  assert.ok(msg.includes('Anillo 1'));
  assert.ok(msg.includes('https://www.google.com/maps/'));
});
