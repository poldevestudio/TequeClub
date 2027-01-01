/**
 * ============================================================================
 * TEQUECLUB · MOTOR DE INVENTARIO PRIVADO Y ESTADO DE TIENDA
 * ============================================================================
 * Fuente única de verdad para:
 *  - Los 5 SKUs reales del freezer y cocina (docenas de Queso, docenas de JyQ,
 *    y potecitos de Cheddar, Morrón y Apio).
 *  - Cálculo exacto de consumo de inventario para packs, combos con selección
 *    de sabores (Opción A) y salsas.
 *  - Evaluación de disponibilidad SIN exponer jamás cantidades numéricas al
 *    frontend público.
 */

import {
  DEFAULT_BASE_PRICES,
  MAX_BASE_PRICE_ARS,
  MIN_BASE_PRICE_ARS,
  normalizeBasePrices
} from './catalog.js';

export const INVENTORY_SKUS = [
  {
    sku: 'dozens_queso',
    label: 'Tequeños Clásicos de Queso',
    shortLabel: 'Queso',
    unit: 'docenas',
    unitShort: 'doc.',
    category: 'tequenos',
    lowThreshold: 3,
    defaultLocalStock: 15
  },
  {
    sku: 'dozens_jyq',
    label: 'Tequeños Jamón y Queso',
    shortLabel: 'Jamón y Queso',
    unit: 'docenas',
    unitShort: 'doc.',
    category: 'tequenos',
    lowThreshold: 3,
    defaultLocalStock: 15
  },
  {
    sku: 'salsa-cheddar',
    label: 'Salsa Cheddar (90 g)',
    shortLabel: 'Salsa Cheddar',
    unit: 'potecitos',
    unitShort: 'u.',
    category: 'sauce',
    lowThreshold: 5,
    defaultLocalStock: 20
  },
  {
    sku: 'salsa-morron',
    label: 'Salsa de Morrón (90 g)',
    shortLabel: 'Salsa de Morrón',
    unit: 'potecitos',
    unitShort: 'u.',
    category: 'sauce',
    lowThreshold: 5,
    defaultLocalStock: 20
  },
  {
    sku: 'salsa-apio',
    label: 'Salsa de Apio (90 g)',
    shortLabel: 'Salsa de Apio',
    unit: 'potecitos',
    unitShort: 'u.',
    category: 'sauce',
    lowThreshold: 5,
    defaultLocalStock: 20
  }
];

export const VALID_INVENTORY_SKUS = new Set(INVENTORY_SKUS.map((item) => item.sku));
export const MAX_STOCK_VALUE = 9999;

export const DEFAULT_PAUSE_MESSAGE =
  'Estamos reponiendo stock y coordinando entregas. ¡Volvemos muy pronto!';

export const DEFAULT_STORE_SETTINGS = {
  id: 'default',
  store_paused: false,
  pause_message: DEFAULT_PAUSE_MESSAGE,
  price_queso_12: DEFAULT_BASE_PRICES.queso12,
  price_jyq_12: DEFAULT_BASE_PRICES.jyq12,
  updated_at: null
};

export function createDefaultLocalInventory() {
  const map = {};
  for (const def of INVENTORY_SKUS) {
    map[def.sku] = {
      sku: def.sku,
      label: def.label,
      unit: def.unit,
      stock: def.defaultLocalStock,
      updated_at: null
    };
  }
  return map;
}

export function normalizeInventoryMap(rawRowsOrMap) {
  const bySku = {};
  if (Array.isArray(rawRowsOrMap)) {
    for (const row of rawRowsOrMap) {
      if (row && VALID_INVENTORY_SKUS.has(row.sku)) {
        bySku[row.sku] = row;
      }
    }
  } else if (rawRowsOrMap && typeof rawRowsOrMap === 'object') {
    for (const [sku, row] of Object.entries(rawRowsOrMap)) {
      if (VALID_INVENTORY_SKUS.has(sku)) {
        bySku[sku] = typeof row === 'number' ? { sku, stock: row } : row;
      }
    }
  }

  const normalized = {};
  for (const def of INVENTORY_SKUS) {
    const existing = bySku[def.sku];
    const parsedStock = Number(existing?.stock);
    normalized[def.sku] = {
      sku: def.sku,
      label: def.label,
      shortLabel: def.shortLabel,
      unit: def.unit,
      unitShort: def.unitShort,
      category: def.category,
      lowThreshold: def.lowThreshold,
      stock: Number.isFinite(parsedStock) && parsedStock >= 0 ? Math.floor(parsedStock) : 0,
      updated_at: existing?.updated_at || null
    };
  }
  return normalized;
}

export function normalizeStoreSettings(raw) {
  const msg = String(raw?.pause_message || '').trim() || DEFAULT_PAUSE_MESSAGE;
  const prices = normalizeBasePrices({
    queso12: raw?.price_queso_12 ?? raw?.prices?.queso12,
    jyq12: raw?.price_jyq_12 ?? raw?.prices?.jyq12
  });
  return {
    id: 'default',
    store_paused: Boolean(raw?.store_paused),
    pause_message: msg,
    price_queso_12: prices.queso12,
    price_jyq_12: prices.jyq12,
    updated_at: raw?.updated_at || null
  };
}

/**
 * Formatea una etiqueta legible de sabores para combos (ej. "1 doc. Queso + 1 doc. JyQ").
 */
export function formatFlavorsSummary(flavors) {
  if (!flavors || typeof flavors !== 'object') return '';
  const q = Math.max(0, Number(flavors.queso) || 0);
  const j = Math.max(0, Number(flavors.jyq) || 0);
  const parts = [];
  if (q > 0) parts.push(`${q} doc. Queso`);
  if (j > 0) parts.push(`${j} doc. Jamón y Queso`);
  return parts.join(' + ');
}

/**
 * Calcula exactamente cuántas unidades de cada SKU de inventario consume
 * una lista de ítems (ya validados o crudos desde el carrito).
 */
export function computeInventoryConsumption(items = [], catalogById = null) {
  const required = {
    dozens_queso: 0,
    dozens_jyq: 0,
    'salsa-cheddar': 0,
    'salsa-morron': 0,
    'salsa-apio': 0
  };

  if (!Array.isArray(items)) return required;

  for (const item of items) {
    if (!item || typeof item.id !== 'string') continue;
    const qty = Math.max(0, Math.floor(Number(item.qty) || 0));
    if (qty <= 0) continue;

    if (item.id === 'queso-12') {
      required.dozens_queso += qty;
      continue;
    }
    if (item.id === 'jyq-12') {
      required.dozens_jyq += qty;
      continue;
    }
    if (VALID_INVENTORY_SKUS.has(item.id)) {
      required[item.id] += qty;
      continue;
    }

    // Combos combinables o cajas mayoristas: usar sabores explícitos si están presentes
    const catalogItem = catalogById?.get?.(item.id);
    const totalDozens =
      Number(item.dozens) ||
      (catalogItem ? Number(catalogItem.dozens || 0) * qty : 0);

    if (totalDozens > 0) {
      const f = item.flavors;
      if (
        f &&
        Number.isInteger(Number(f.queso)) &&
        Number.isInteger(Number(f.jyq)) &&
        Number(f.queso) >= 0 &&
        Number(f.jyq) >= 0 &&
        Number(f.queso) + Number(f.jyq) === totalDozens
      ) {
        required.dozens_queso += Number(f.queso);
        required.dozens_jyq += Number(f.jyq);
      } else {
        // Fallback determinístico si no se especificó distribución (mitad y mitad)
        const quesoDozens = Math.ceil(totalDozens / 2);
        const jyqDozens = totalDozens - quesoDozens;
        required.dozens_queso += quesoDozens;
        required.dozens_jyq += jyqDozens;
      }
    }
  }

  return required;
}

/**
 * Valida si hay stock suficiente para un conjunto de ítems y si la tienda está abierta.
 * IMPORTANTE: jamás devuelve cantidades numéricas restantes en el mensaje de error.
 */
export function evaluateStockAvailability({
  items,
  inventoryMap,
  storeSettings = DEFAULT_STORE_SETTINGS,
  catalogById = null
}) {
  const settings = normalizeStoreSettings(storeSettings);
  if (settings.store_paused) {
    return {
      ok: false,
      reason: 'store_paused',
      error: settings.pause_message
    };
  }

  const inv = normalizeInventoryMap(inventoryMap);
  const required = computeInventoryConsumption(items, catalogById);

  const missingSkus = [];
  for (const [sku, needed] of Object.entries(required)) {
    if (needed <= 0) continue;
    const available = inv[sku]?.stock ?? 0;
    if (needed > available) {
      missingSkus.push(sku);
    }
  }

  if (missingSkus.length > 0) {
    const missingLabels = missingSkus
      .map((sku) => inv[sku]?.shortLabel || sku)
      .filter(Boolean);

    const hasFlavorIssue =
      missingSkus.includes('dozens_queso') || missingSkus.includes('dozens_jyq');

    const error = hasFlavorIssue
      ? `No tenemos stock suficiente de ${missingLabels.join(' / ')} para esa cantidad en este momento. Probá con menos docenas o combinando otro sabor.`
      : `No tenemos stock suficiente de ${missingLabels.join(' / ')} para esa cantidad en este momento.`;

    return {
      ok: false,
      reason: 'out_of_stock',
      missingSkus,
      error
    };
  }

  return {
    ok: true,
    required
  };
}

/**
 * Construye ÚNICAMENTE banderas booleanas de disponibilidad para GET /api/catalog.
 * Cero exposición de cantidades numéricas al cliente.
 */
export function buildPublicAvailabilityFlags(packs, sauces, inventoryMap, storeSettings) {
  const inv = normalizeInventoryMap(inventoryMap);
  const settings = normalizeStoreSettings(storeSettings);
  const totalTequenosDozens = inv.dozens_queso.stock + inv.dozens_jyq.stock;

  const flavorAvailability = {
    queso: !settings.store_paused && inv.dozens_queso.stock >= 1,
    jyq: !settings.store_paused && inv.dozens_jyq.stock >= 1
  };

  const packsWithStatus = (packs || []).map((pack) => {
    let outOfStock = settings.store_paused;
    if (!outOfStock) {
      if (pack.id === 'queso-12') {
        outOfStock = inv.dozens_queso.stock < 1;
      } else if (pack.id === 'jyq-12') {
        outOfStock = inv.dozens_jyq.stock < 1;
      } else {
        outOfStock = totalTequenosDozens < Number(pack.dozens || 1);
      }
    }
    return {
      ...pack,
      outOfStock
    };
  });

  const saucesWithStatus = (sauces || []).map((sauce) => ({
    ...sauce,
    outOfStock: settings.store_paused || (inv[sauce.id]?.stock ?? 0) < 1
  }));

  return {
    storePaused: settings.store_paused,
    pauseMessage: settings.pause_message,
    flavorAvailability,
    packs: packsWithStatus,
    sauces: saucesWithStatus
  };
}

/**
 * Valida un PATCH desde /api/admin-inventory (solo admin autenticado).
 */
export function validateAdminInventoryPatch(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Solicitud inválida.' };
  }

  const stockUpdates = {};
  if (body.stock && typeof body.stock === 'object') {
    for (const [sku, rawVal] of Object.entries(body.stock)) {
      if (!VALID_INVENTORY_SKUS.has(sku)) {
        return { ok: false, error: `SKU de inventario inválido: ${sku}` };
      }
      const num = Number(rawVal);
      if (!Number.isInteger(num) || num < 0 || num > MAX_STOCK_VALUE) {
        return {
          ok: false,
          error: `La cantidad de stock debe ser un número entero entre 0 y ${MAX_STOCK_VALUE}.`
        };
      }
      stockUpdates[sku] = num;
    }
  }

  let settingsPatch = null;
  if (
    body.storePaused !== undefined ||
    body.pauseMessage !== undefined ||
    body.prices !== undefined
  ) {
    settingsPatch = {};
    if (body.storePaused !== undefined) {
      if (typeof body.storePaused !== 'boolean') {
        return { ok: false, error: 'El estado de pausa de tienda debe ser verdadero o falso.' };
      }
      settingsPatch.store_paused = body.storePaused;
    }
    if (body.pauseMessage !== undefined) {
      if (typeof body.pauseMessage !== 'string') {
        return { ok: false, error: 'El mensaje de pausa debe ser texto.' };
      }
      const cleanMsg = body.pauseMessage
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 220);
      settingsPatch.pause_message = cleanMsg || DEFAULT_PAUSE_MESSAGE;
    }
    if (body.prices !== undefined) {
      if (!body.prices || typeof body.prices !== 'object' || Array.isArray(body.prices)) {
        return { ok: false, error: 'Formato de precios inválido.' };
      }

      const allowedPriceKeys = new Set(['queso12', 'jyq12']);
      for (const key of Object.keys(body.prices)) {
        if (!allowedPriceKeys.has(key)) {
          return {
            ok: false,
            error: 'Solo se pueden modificar los precios base de 1 docena de Queso y 1 docena de Jamón y Queso.'
          };
        }
      }

      const rawQueso = Number(body.prices.queso12);
      const rawJyq = Number(body.prices.jyq12);

      if (
        !Number.isInteger(rawQueso) ||
        rawQueso < MIN_BASE_PRICE_ARS ||
        rawQueso > MAX_BASE_PRICE_ARS
      ) {
        return {
          ok: false,
          error: `El precio de 1 docena de Queso debe ser un número entero entre $${MIN_BASE_PRICE_ARS.toLocaleString('es-AR')} y $${MAX_BASE_PRICE_ARS.toLocaleString('es-AR')}.`
        };
      }

      if (
        !Number.isInteger(rawJyq) ||
        rawJyq < MIN_BASE_PRICE_ARS ||
        rawJyq > MAX_BASE_PRICE_ARS
      ) {
        return {
          ok: false,
          error: `El precio de 1 docena de Jamón y Queso debe ser un número entero entre $${MIN_BASE_PRICE_ARS.toLocaleString('es-AR')} y $${MAX_BASE_PRICE_ARS.toLocaleString('es-AR')}.`
        };
      }

      settingsPatch.price_queso_12 = rawQueso;
      settingsPatch.price_jyq_12 = rawJyq;
    }
  }

  if (Object.keys(stockUpdates).length === 0 && !settingsPatch) {
    return { ok: false, error: 'No se recibieron cambios de stock, precios o estado de tienda.' };
  }

  return {
    ok: true,
    stockUpdates,
    settingsPatch
  };
}
