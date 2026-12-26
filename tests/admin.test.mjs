import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ADMIN_SESSION_COOKIE,
  clearFailedLoginAttempts,
  createAdminSessionToken,
  getAdminSessionFromRequest,
  isLoginRateLimited,
  parseCookies,
  recordFailedLoginAttempt,
  verifyAdminCredentials,
  verifyAdminSessionToken
} from '../lib/admin-auth.js';
import { buildAdminDashboardData, validateAdminRecordPatch } from '../lib/admin-service.js';

function withEnv(overrides, fn) {
  const prev = {};
  for (const key of Object.keys(overrides)) {
    prev[key] = process.env[key];
    if (overrides[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = overrides[key];
    }
  }
  try {
    return fn();
  } finally {
    for (const key of Object.keys(overrides)) {
      if (prev[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = prev[key];
      }
    }
  }
}

test('admin-auth valida credenciales y exige ADMIN_PASSWORD en producción', () => {
  withEnv({ ADMIN_PASSWORD: 'clave-super-secreta', ADMIN_USERNAME: undefined, VERCEL: '1' }, () => {
    assert.equal(verifyAdminCredentials({ password: 'clave-super-secreta' }).ok, true);
    assert.equal(verifyAdminCredentials({ password: 'otra-clave' }).ok, false);
  });

  withEnv({ ADMIN_PASSWORD: '', ADMIN_USERNAME: '', VERCEL: '1' }, () => {
    const res = verifyAdminCredentials({ password: 'tequeclub-dev' });
    assert.equal(res.ok, false);
    assert.equal(res.reason, 'not_configured');
  });
});

test('admin-auth firma y verifica tokens de sesión HMAC-SHA256', () => {
  withEnv({ ADMIN_PASSWORD: 'clave-panel-2026', ADMIN_SESSION_SECRET: 'secreto-firma-test' }, () => {
    const now = Date.now();
    const token = createAdminSessionToken('Admin', now);
    assert.equal(verifyAdminSessionToken(token, now + 60_000)?.sub, 'Admin');
    assert.equal(verifyAdminSessionToken(`${token}x`, now + 60_000), null);
    assert.equal(verifyAdminSessionToken(token, now + 13 * 60 * 60 * 1000), null);

    const parsed = parseCookies(`foo=bar; ${ADMIN_SESSION_COOKIE}=${encodeURIComponent(token)}`);
    assert.equal(parsed[ADMIN_SESSION_COOKIE], token);
    const reqSession = getAdminSessionFromRequest({
      headers: { cookie: `${ADMIN_SESSION_COOKIE}=${encodeURIComponent(token)}` }
    });
    assert.equal(reqSession?.sub, 'Admin');
  });
});

test('admin-auth aplica rate limit por IP tras intentos fallidos repetidos', () => {
  const ip = '198.51.100.77';
  clearFailedLoginAttempts(ip);
  const now = Date.now();
  for (let i = 0; i < 9; i += 1) {
    recordFailedLoginAttempt(ip, now);
    assert.equal(isLoginRateLimited(ip, now), false);
  }
  recordFailedLoginAttempt(ip, now);
  assert.equal(isLoginRateLimited(ip, now), true);
  clearFailedLoginAttempts(ip);
});

test('buildAdminDashboardData separa pestañas, expone maps_url y oculta status_token', () => {
  const wholesaleLeads = [
    {
      id: 'WL-261226-AAAA',
      first_name: 'Martín',
      last_name: 'Gómez',
      business_name: 'Pádel Escobar',
      business_type: 'Cancha de Pádel / Fútbol 5',
      phone: '1144445555',
      email: 'martin@padel.com.ar',
      barrio: 'Belén de Escobar',
      crm_status: 'nuevo',
      owner_notes: '',
      created_at: '2026-12-26T14:00:00.000Z'
    }
  ];

  const orders = [
    {
      id: 'TC-261226-0001',
      order_type: 'retail',
      lead_id: null,
      status: 'pending',
      status_token: 'SECRET-TOKEN',
      items: [{ id: 'queso-12', name: 'Pack Clásicos de Queso', weight: '1 docena', qty: 1, subtotal: 11500 }],
      subtotal_ars: 11500,
      shipping_ars: 1500,
      shipping_ring: 'Anillo 1',
      total_ars: 13000,
      total_units: 12,
      total_dozens: 1,
      delivery_mode: 'envio',
      barrio: 'Matheu',
      delivery_address: 'Ruta 25 km 4',
      delivery_lat: -34.383,
      delivery_lng: -58.8251,
      format: 'Congelados listos para cocinar',
      customer_name: 'Lucía',
      customer_phone: '1155551111',
      crm_status: 'nuevo',
      fulfillment_status: 'por_coordinar',
      created_at: '2026-12-26T12:00:00.000Z'
    },
    {
      id: 'TC-261226-0002',
      order_type: 'wholesale',
      has_wholesale: true,
      lead_id: 'WL-261226-AAAA',
      status: 'paid',
      status_token: 'SECRET-TOKEN-2',
      items: [{ id: 'mayorista-10doc', name: 'Caja Bar & Cancha', weight: '10 docenas', qty: 1, subtotal: 72000 }],
      subtotal_ars: 72000,
      shipping_ars: 0,
      shipping_ring: 'Anillo 3',
      total_ars: 72000,
      total_units: 120,
      total_dozens: 10,
      delivery_mode: 'envio',
      barrio: 'Belén de Escobar',
      delivery_address: 'Av. Tapia de Cruz 650',
      delivery_lat: -34.3461,
      delivery_lng: -58.7961,
      format: 'Congelados listos para cocinar',
      customer_name: 'Martín',
      customer_lastname: 'Gómez',
      customer_phone: '1144445555',
      business_name: 'Pádel Escobar',
      mp_payment_id: '11223344',
      paid_at: '2026-12-26T18:00:00.000Z',
      fulfillment_status: 'por_coordinar',
      created_at: '2026-12-26T17:50:00.000Z'
    }
  ];

  const data = buildAdminDashboardData({ orders, wholesaleLeads });
  assert.equal(data.retailLeads.length, 1);
  assert.equal('status_token' in data.retailLeads[0], false);
  assert.equal(data.completedOrders.length, 1);
  assert.ok(data.completedOrders[0].maps_url.includes('google.com/maps'));
  assert.equal(data.wholesaleLeads[0].conversion_state, 'compro');
  assert.equal(data.summary.confirmedRevenueArs, 72000);

  const patch = validateAdminRecordPatch({
    entity: 'order',
    id: 'TC-261226-0002',
    fulfillmentStatus: 'entregado',
    ownerNotes: 'Entregado en moto'
  });
  assert.equal(patch.ok, true);
});
