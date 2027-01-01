import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_BASE_PRICES,
  RETAIL_ITEMS_BY_ID,
  RETAIL_PACKS,
  SAUCE_ADDONS,
  computeCatalogPricing
} from '../lib/catalog.js';
import {
  buildPublicAvailabilityFlags,
  computeInventoryConsumption,
  evaluateStockAvailability,
  validateAdminInventoryPatch
} from '../lib/inventory.js';
import { validateAndBuildOrderDraft } from '../lib/security.js';

test('Combos (Opción A) validan selección de sabores y rechazan sumas inválidas', () => {
  const validCombo = validateAndBuildOrderDraft({
    orderType: 'retail',
    items: [
      { id: 'combo-juntada-24', qty: 1, flavors: { queso: 1, jyq: 1 } },
      { id: 'salsa-cheddar', qty: 2 }
    ],
    deliveryMode: 'retiro',
    customer: { name: 'Sofía', phone: '1155551234' }
  });
  assert.equal(validCombo.ok, true);
  const comboLine = validCombo.draft.items.find((i) => i.id === 'combo-juntada-24');
  assert.deepEqual(comboLine.flavors, { queso: 1, jyq: 1 });
  assert.equal(comboLine.flavors_label, '1 doc. Queso + 1 doc. Jamón y Queso');

  // Suma incorrecta (pide 3 docenas para un combo de 2 docenas)
  const badSum = validateAndBuildOrderDraft({
    orderType: 'retail',
    items: [{ id: 'combo-juntada-24', qty: 1, flavors: { queso: 2, jyq: 1 } }],
    deliveryMode: 'retiro',
    customer: { name: 'Sofía', phone: '1155551234' }
  });
  assert.equal(badSum.ok, false);
});

test('Motor de inventario calcula consumo exacto por SKU y bloquea sin filtrar cantidades', () => {
  const inv = {
    dozens_queso: 3,
    dozens_jyq: 1,
    'salsa-cheddar': 2,
    'salsa-morron': 0,
    'salsa-apio': 5
  };

  // Consumo exacto: 1 pack Queso + Combo 2 doc (1 Queso + 1 JyQ) + 2 Cheddar = 2 Queso, 1 JyQ, 2 Cheddar -> OK
  const cartOk = [
    { id: 'queso-12', qty: 1 },
    { id: 'combo-juntada-24', qty: 1, flavors: { queso: 1, jyq: 1 } },
    { id: 'salsa-cheddar', qty: 2 }
  ];
  const consumption = computeInventoryConsumption(cartOk, RETAIL_ITEMS_BY_ID);
  assert.deepEqual(consumption, {
    dozens_queso: 2,
    dozens_jyq: 1,
    'salsa-cheddar': 2,
    'salsa-morron': 0,
    'salsa-apio': 0
  });

  const okRes = evaluateStockAvailability({
    items: cartOk,
    inventoryMap: inv,
    catalogById: RETAIL_ITEMS_BY_ID
  });
  assert.equal(okRes.ok, true);

  // Si intenta 2 docenas de JyQ cuando solo hay 1 -> bloquea y el mensaje NO revela el número "1"
  const failRes = evaluateStockAvailability({
    items: [{ id: 'combo-juntada-24', qty: 1, flavors: { queso: 0, jyq: 2 } }],
    inventoryMap: inv,
    catalogById: RETAIL_ITEMS_BY_ID
  });
  assert.equal(failRes.ok, false);
  assert.equal(failRes.reason, 'out_of_stock');
  assert.equal(/\d/.test(failRes.error), false);

  // Si la tienda está pausada -> bloquea con mensaje de pausa
  const pausedRes = evaluateStockAvailability({
    items: [{ id: 'queso-12', qty: 1 }],
    inventoryMap: inv,
    storeSettings: { store_paused: true, pause_message: 'Volvemos el viernes.' },
    catalogById: RETAIL_ITEMS_BY_ID
  });
  assert.equal(pausedRes.ok, false);
  assert.equal(pausedRes.reason, 'store_paused');
  assert.equal(pausedRes.error, 'Volvemos el viernes.');
});

test('buildPublicAvailabilityFlags jamás expone stock numérico al catálogo público', () => {
  const pub = buildPublicAvailabilityFlags(
    RETAIL_PACKS,
    SAUCE_ADDONS,
    {
      dozens_queso: 2,
      dozens_jyq: 0,
      'salsa-cheddar': 4,
      'salsa-morron': 0,
      'salsa-apio': 1
    },
    { store_paused: false }
  );

  assert.equal(pub.storePaused, false);
  assert.deepEqual(pub.flavorAvailability, { queso: true, jyq: false });
  assert.equal(pub.packs.find((p) => p.id === 'queso-12').outOfStock, false);
  assert.equal(pub.packs.find((p) => p.id === 'jyq-12').outOfStock, true);
  assert.equal(pub.packs.find((p) => p.id === 'combo-juntada-24').outOfStock, false);
  assert.equal(pub.packs.find((p) => p.id === 'combo-freezer-36').outOfStock, true);
  assert.equal(pub.sauces.find((s) => s.id === 'salsa-morron').outOfStock, true);

  // Verificar que ninguna propiedad numérica "stock" exista en el payload público
  assert.equal('stock' in pub.packs[0], false);
  assert.equal('stock' in pub.sauces[0], false);
});

test('validateAdminInventoryPatch valida estrictamente enteros y estado de pausa', () => {
  const okPatch = validateAdminInventoryPatch({
    stock: { dozens_queso: 15, dozens_jyq: 15, 'salsa-cheddar': 0 },
    storePaused: true,
    pauseMessage: 'Pausado hasta mañana'
  });
  assert.equal(okPatch.ok, true);
  assert.equal(okPatch.stockUpdates.dozens_queso, 15);
  assert.equal(okPatch.settingsPatch.store_paused, true);

  assert.equal(validateAdminInventoryPatch({ stock: { dozens_queso: -1 } }).ok, false);
  assert.equal(validateAdminInventoryPatch({ stock: { sku_trucho: 5 } }).ok, false);
  assert.equal(validateAdminInventoryPatch({ storePaused: 'si' }).ok, false);
});

test('computeCatalogPricing preserva precios oficiales por defecto y traslada porcentajes a todos los packs', () => {
  // 1. Valores por defecto exactos
  const base = computeCatalogPricing(DEFAULT_BASE_PRICES);
  assert.equal(base.retailItemsById.get('queso-12').price, 11500);
  assert.equal(base.retailItemsById.get('jyq-12').price, 13000);
  assert.equal(base.retailItemsById.get('combo-juntada-24').price, 23000);
  assert.equal(base.retailItemsById.get('combo-freezer-36').price, 33000);
  assert.equal(base.retailItemsById.get('combo-evento-48').price, 42000);
  assert.equal(base.wholesalePacksById.get('mayorista-10doc').price, 72000);
  assert.equal(base.wholesalePacksById.get('mayorista-20doc').price, 132000);
  assert.equal(base.wholesalePacksById.get('mayorista-30doc').price, 189000);

  // 2. Aumento uniforme del +20% en ambos packs base -> combos suben exactamente +20%
  const plus20 = computeCatalogPricing({ queso12: 13800, jyq12: 15600 });
  assert.equal(plus20.retailItemsById.get('queso-12').price, 13800);
  assert.equal(plus20.retailItemsById.get('jyq-12').price, 15600);
  assert.equal(plus20.retailItemsById.get('combo-juntada-24').price, 27600);
  assert.equal(plus20.retailItemsById.get('combo-freezer-36').price, 39600);
  assert.equal(plus20.retailItemsById.get('combo-evento-48').price, 50400);
  assert.match(plus20.retailItemsById.get('combo-evento-48').yieldLabel, /\$12\.600 c\/doc\./);
  assert.match(plus20.retailItemsById.get('combo-evento-48').description, /\$12\.600/);

  // 3. Aumento asimétrico (solo sube Jamón y Queso) -> traslada proporcionalmente al promedio y mantiene dips fijos
  const asym = computeCatalogPricing({ queso12: 11500, jyq12: 14500 });
  assert.equal(asym.basePrices.avgPerDozen, 13000);
  assert.equal(asym.retailItemsById.get('combo-juntada-24').price, 24400); // $12.200/doc * 2
  assert.equal(asym.retailItemsById.get('combo-freezer-36').price, 35100); // $11.700/doc * 3
  assert.equal(asym.retailItemsById.get('combo-evento-48').price, 44400); // $11.100/doc * 4
  assert.equal(asym.retailItemsById.get('salsa-cheddar').price, 1500);
});

test('validateAdminInventoryPatch solo permite editar precios de 1 docena de Queso y 1 docena de JyQ', () => {
  const valid = validateAdminInventoryPatch({
    prices: { queso12: 13000, jyq12: 15000 }
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.settingsPatch.price_queso_12, 13000);
  assert.equal(valid.settingsPatch.price_jyq_12, 15000);

  // Rechaza intentos de inyectar precios directos en combos u otros SKUs
  assert.equal(
    validateAdminInventoryPatch({
      prices: { queso12: 13000, jyq12: 15000, 'combo-juntada-24': 1000 }
    }).ok,
    false
  );
  // Rechaza decimales, faltantes o fuera de rango
  assert.equal(validateAdminInventoryPatch({ prices: { queso12: 500, jyq12: 15000 } }).ok, false);
  assert.equal(validateAdminInventoryPatch({ prices: { queso12: 12000.5, jyq12: 15000 } }).ok, false);
  assert.equal(validateAdminInventoryPatch({ prices: { queso12: 12000 } }).ok, false);
});

test('validateAndBuildOrderDraft cobra usando los precios base dinámicos vigentes en el servidor', () => {
  const draftRes = validateAndBuildOrderDraft(
    {
      orderType: 'retail',
      items: [
        { id: 'queso-12', qty: 1 },
        { id: 'combo-juntada-24', qty: 1, flavors: { queso: 1, jyq: 1 } },
        { id: 'salsa-cheddar', qty: 1 }
      ],
      deliveryMode: 'retiro',
      customer: { name: 'Lucas', phone: '1155559999' }
    },
    { basePrices: { queso12: 13800, jyq12: 15600 } }
  );

  assert.equal(draftRes.ok, true);
  assert.equal(draftRes.draft.subtotal_ars, 13800 + 27600 + 1500);
  assert.equal(draftRes.draft.total_ars, 42900);
});
