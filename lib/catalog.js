/**
 * ============================================================================
 * TEQUECLUB · FUENTE ÚNICA DE VERDAD DEL CATÁLOGO (Minorista, Salsas & Mayorista)
 * ============================================================================
 * - RETAIL_PACKS: visibles en index.html y GET /api/catalog (tequeños congelados).
 * - SAUCE_ADDONS: potecitos de salsas adicionales (Cheddar, Morrón, Apio).
 * - WHOLESALE_PACKS: exclusivos para comercios (mín. 10 docenas), entregados
 *   ÚNICAMENTE vía POST /api/wholesale-access tras registrar el comercio.
 *
 * Todos los precios cobrados en Mercado Pago se calculan EXCLUSIVAMENTE aquí.
 */
import { VALID_BARRIOS, buildGoogleMapsLink } from './shipping.js';

export { VALID_BARRIOS };

export const DEFAULT_WHATSAPP_PHONE = '5491100000000';

export function getWhatsAppPhone() {
  return process.env.WHATSAPP_PHONE || DEFAULT_WHATSAPP_PHONE;
}

export const BRAND_INFO = {
  brandName: 'TequeClub',
  tagline: 'Tequeños artesanales congelados · Matheu, Escobar y Zona Norte',
  instagramUrl: 'https://www.instagram.com/tequeclubmatheu/',
  instagramHandle: '@tequeclubmatheu',
  currency: 'ARS',
  shippingPolicy:
    'Calculamos tu envío al instante según tu anillo desde Matheu (Anillo 0 gratis; Anillo 1 $1.500 gratis desde 2 doc.; Anillo 2 $2.000 gratis desde 3 doc.; Anillo 3 $3.000 gratis desde 4 doc.). Mayorista desde 10 docenas: envío gratis.',
  leadTimeNotice:
    'Una vez acreditado el pago en Mercado Pago, coordinamos la entrega en moto por WhatsApp con tu pin de ubicación.'
};

export const VALID_FORMATS = [
  'Congelados listos para cocinar'
];

export const VALID_BUSINESS_TYPES = [
  'Cervecería / Bar / Restó',
  'Cancha de Pádel / Fútbol 5',
  'Almacén / Proveeduría de Country',
  'Tienda de congelados / Dietética',
  'Salón de fiestas / Quinta / Catering',
  'Kiosco / Cafetería / Otro comercio'
];

export const DEFAULT_BASE_PRICES = Object.freeze({
  queso12: 11500,
  jyq12: 13000
});

export const DEFAULT_AVG_DOZEN_PRICE =
  (DEFAULT_BASE_PRICES.queso12 + DEFAULT_BASE_PRICES.jyq12) / 2;

export const MIN_BASE_PRICE_ARS = 1000;
export const MAX_BASE_PRICE_ARS = 500000;

/**
 * Proporciones oficiales por docena respecto al precio promedio de 1 docena
 * (50% Queso + 50% Jamón y Queso). Mantienen exactamente los porcentajes
 * vigentes cuando cambian los precios base de 1 docena.
 */
export const DERIVED_PACK_RATIOS = Object.freeze({
  'combo-juntada-24': 11500 / DEFAULT_AVG_DOZEN_PRICE,
  'combo-freezer-36': 11000 / DEFAULT_AVG_DOZEN_PRICE,
  'combo-evento-48': 10500 / DEFAULT_AVG_DOZEN_PRICE,
  'mayorista-10doc': 7200 / DEFAULT_AVG_DOZEN_PRICE,
  'mayorista-20doc': 6600 / DEFAULT_AVG_DOZEN_PRICE,
  'mayorista-30doc': 6300 / DEFAULT_AVG_DOZEN_PRICE
});

export function formatARS(amount) {
  return '$' + Number(amount || 0).toLocaleString('es-AR');
}

export function roundPriceToHundred(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 100;
  return Math.max(100, Math.round(num / 100) * 100);
}

export function normalizeBasePrices(input) {
  const rawQueso = Number(input?.queso12 ?? input?.price_queso_12);
  const rawJyq = Number(input?.jyq12 ?? input?.price_jyq_12);

  const queso12 =
    Number.isFinite(rawQueso) && rawQueso >= MIN_BASE_PRICE_ARS && rawQueso <= MAX_BASE_PRICE_ARS
      ? Math.round(rawQueso)
      : DEFAULT_BASE_PRICES.queso12;

  const jyq12 =
    Number.isFinite(rawJyq) && rawJyq >= MIN_BASE_PRICE_ARS && rawJyq <= MAX_BASE_PRICE_ARS
      ? Math.round(rawJyq)
      : DEFAULT_BASE_PRICES.jyq12;

  return { queso12, jyq12 };
}

const RETAIL_PACK_DEFINITIONS = [
  {
    id: 'queso-12',
    category: 'pack',
    name: 'Pack Clásicos de Queso',
    weight: '1 docena',
    dozens: 1,
    yieldUnits: 12,
    yieldLabel: '12 tequeños · Congelados',
    price: DEFAULT_BASE_PRICES.queso12,
    badge: null,
    isWholesale: false,
    description:
      'La receta venezolana original: masa finita súper crocante envuelta en abundante queso semiduro que estira increíble.'
  },
  {
    id: 'jyq-12',
    category: 'pack',
    name: 'Pack Jamón y Queso',
    weight: '1 docena',
    dozens: 1,
    yieldUnits: 12,
    yieldLabel: '12 tequeños · Congelados',
    price: DEFAULT_BASE_PRICES.jyq12,
    badge: 'Favorito',
    isWholesale: false,
    description:
      'El clásico infalible de las juntadas: jamón cocido seleccionado y mucho queso fundente, listos para freír, horno o airfryer.'
  },
  {
    id: 'combo-juntada-24',
    category: 'pack',
    name: 'Combo Juntada',
    weight: '2 docenas',
    dozens: 2,
    yieldUnits: 24,
    yieldLabel: '24 tequeños · $11.500 c/doc.',
    price: 23000,
    badge: 'Más pedido ★ · Envío gratis A1',
    isWholesale: false,
    description:
      'Dos docenas congeladas combinables (Queso y Jamón y Queso — aclaralo en la nota). Desbloquea envío gratis en Anillo 1.'
  },
  {
    id: 'combo-freezer-36',
    category: 'pack',
    name: 'Combo Freezer',
    weight: '3 docenas',
    dozens: 3,
    yieldUnits: 36,
    yieldLabel: '36 tequeños · $11.000 c/doc.',
    price: 33000,
    badge: 'Envío gratis Anillos 0, 1 y 2',
    isWholesale: false,
    description:
      'Tres docenas combinables para stockear el freezer y resolver cenas, previas o partidos en minutos.'
  },
  {
    id: 'combo-evento-48',
    category: 'pack',
    name: 'Combo Evento / Cumple',
    weight: '4 docenas',
    dozens: 4,
    yieldUnits: 48,
    yieldLabel: '48 tequeños · $10.500 c/doc.',
    price: 42000,
    badge: 'Mejor precio · Envío GRATIS total',
    isWholesale: false,
    featuredFull: true,
    description:
      'Cuatro docenas combinables a $10.500 cada una con envío en moto GRATIS en los 4 anillos de cobertura.'
  }
];

export const SAUCE_ADDONS = [
  {
    id: 'salsa-cheddar',
    category: 'sauce',
    name: 'Salsa Cheddar',
    weight: 'Potecito 90 g',
    dozens: 0,
    yieldUnits: 0,
    yieldLabel: 'Adicional para dippear',
    price: 1500,
    badge: 'Cremosa',
    isWholesale: false,
    description: 'Cheddar tibio ultra cremoso. El maridaje obligado para tequeños recién salidos.'
  },
  {
    id: 'salsa-morron',
    category: 'sauce',
    name: 'Salsa de Morrón',
    weight: 'Potecito 90 g',
    dozens: 0,
    yieldUnits: 0,
    yieldLabel: 'Adicional para dippear',
    price: 1500,
    badge: 'Ahumada',
    isWholesale: false,
    description: 'Morrón asado suavemente dulce con un toque ahumado que realza el queso fundido.'
  },
  {
    id: 'salsa-apio',
    category: 'sauce',
    name: 'Salsa de Apio',
    weight: 'Potecito 90 g',
    dozens: 0,
    yieldUnits: 0,
    yieldLabel: 'Adicional para dippear',
    price: 1500,
    badge: 'Fresca',
    isWholesale: false,
    description: 'Salsa fresca y cremosa de apio y hierbas, ideal para cortar lo crocante y darle frescura.'
  }
];

const WHOLESALE_PACK_DEFINITIONS = [
  {
    id: 'mayorista-10doc',
    category: 'pack',
    name: 'Caja Comercio / Bar & Cancha',
    weight: '10 docenas',
    dozens: 10,
    yieldUnits: 120,
    yieldLabel: '120 tequeños congelados',
    price: 72000,
    pricePerUnitLabel: '$7.200 / docena',
    badge: 'Mínimo mayorista · 10 doc. · Envío GRATIS',
    isWholesale: true,
    description:
      'La caja inicial para cervecerías, canchas de pádel y fútbol 5, proveedurías y almacenes. Combinable en Queso y Jamón y Queso.'
  },
  {
    id: 'mayorista-20doc',
    category: 'pack',
    name: 'Caja Alto Volumen',
    weight: '20 docenas',
    dozens: 20,
    yieldUnits: 240,
    yieldLabel: '240 tequeños congelados',
    price: 132000,
    pricePerUnitLabel: '$6.600 / docena',
    badge: 'Más elegida · Envío GRATIS ★',
    isWholesale: true,
    description:
      'Para comercios, bares y quintas de eventos con alta rotación semanal. Se conservan hasta 90 días en freezer sin merma.'
  },
  {
    id: 'mayorista-30doc',
    category: 'pack',
    name: 'Caja Eventos / Distribuidor',
    weight: '30 docenas',
    dozens: 30,
    yieldUnits: 360,
    yieldLabel: '360 tequeños congelados',
    price: 189000,
    pricePerUnitLabel: '$6.300 / docena',
    badge: 'Mejor costo · Envío GRATIS',
    isWholesale: true,
    description:
      'Máximo margen para salones, caterings y locales de gran movimiento en Zona Norte. Entrega bonificada en toda el área.'
  }
];

/**
 * Calcula dinámicamente todo el catálogo (minorista + mayorista) a partir
 * únicamente de los dos precios base de 1 docena (Queso y Jamón y Queso),
 * conservando los descuentos porcentuales oficiales de cada pack.
 */
export function computeCatalogPricing(basePricesInput = DEFAULT_BASE_PRICES) {
  const { queso12, jyq12 } = normalizeBasePrices(basePricesInput);
  const avgPerDozen = (queso12 + jyq12) / 2;

  const retailPacks = RETAIL_PACK_DEFINITIONS.map((def) => {
    if (def.id === 'queso-12') {
      return {
        ...def,
        price: queso12,
        pricePerDozen: queso12,
        discountPct: 0,
        ratio: null
      };
    }
    if (def.id === 'jyq-12') {
      return {
        ...def,
        price: jyq12,
        pricePerDozen: jyq12,
        discountPct: 0,
        ratio: null
      };
    }

    const ratio = DERIVED_PACK_RATIOS[def.id] ?? 1;
    const pricePerDozen = roundPriceToHundred(avgPerDozen * ratio);
    const price = pricePerDozen * def.dozens;
    const discountPct = Math.round((1 - ratio) * 1000) / 10;

    const description =
      def.id === 'combo-evento-48'
        ? `Cuatro docenas combinables a ${formatARS(pricePerDozen)} cada una con envío en moto GRATIS en los 4 anillos de cobertura.`
        : def.description;

    return {
      ...def,
      price,
      pricePerDozen,
      discountPct,
      ratio,
      yieldLabel: `${def.yieldUnits} tequeños · ${formatARS(pricePerDozen)} c/doc.`,
      description
    };
  });

  const sauces = SAUCE_ADDONS.map((s) => ({ ...s }));
  const retailItems = [...retailPacks, ...sauces];

  const wholesalePacks = WHOLESALE_PACK_DEFINITIONS.map((def) => {
    const ratio = DERIVED_PACK_RATIOS[def.id] ?? 1;
    const pricePerDozen = roundPriceToHundred(avgPerDozen * ratio);
    const price = pricePerDozen * def.dozens;
    const discountPct = Math.round((1 - ratio) * 1000) / 10;

    return {
      ...def,
      price,
      pricePerDozen,
      discountPct,
      ratio,
      pricePerUnitLabel: `${formatARS(pricePerDozen)} / docena`
    };
  });

  const catalogItems = [...retailItems, ...wholesalePacks];

  return {
    basePrices: {
      queso12,
      jyq12,
      avgPerDozen
    },
    retailPacks,
    sauces,
    retailItems,
    wholesalePacks,
    catalogItems,
    retailItemsById: new Map(retailItems.map((p) => [p.id, p])),
    wholesalePacksById: new Map(wholesalePacks.map((p) => [p.id, p])),
    packsById: new Map(catalogItems.map((p) => [p.id, p]))
  };
}

const DEFAULT_PRICING = computeCatalogPricing(DEFAULT_BASE_PRICES);

export const RETAIL_PACKS = DEFAULT_PRICING.retailPacks;
export const RETAIL_ITEMS = DEFAULT_PRICING.retailItems;
export const WHOLESALE_PACKS = DEFAULT_PRICING.wholesalePacks;
export const CATALOG_ITEMS = DEFAULT_PRICING.catalogItems;
export const RETAIL_ITEMS_BY_ID = DEFAULT_PRICING.retailItemsById;
export const WHOLESALE_PACKS_BY_ID = DEFAULT_PRICING.wholesalePacksById;
export const PACKS_BY_ID = DEFAULT_PRICING.packsById;

/**
 * Construye el texto prearmado de WhatsApp SOLO para órdenes ya verificadas como pagas.
 */
export function buildVerifiedWhatsAppMessage(order) {
  const lines = (order.items || []).map((item) => {
    const flavorInfo =
      item.flavors_label && item.dozens > 1 ? ` [${item.flavors_label}]` : '';
    return `• ${item.qty} × ${item.name} (${item.weight})${flavorInfo} — ${formatARS(item.subtotal)}`;
  });

  const mapsLink = buildGoogleMapsLink(order.delivery_lat, order.delivery_lng);
  let deliveryLine = '🛍️ Entrega: Retiro en Matheu (sin cargo)';

  if (order.delivery_mode === 'envio') {
    const ringTag = order.shipping_ring ? ` · ${order.shipping_ring}` : '';
    const distTag = Number.isFinite(Number(order.shipping_distance_km)) && Number(order.shipping_distance_km) > 0
      ? ` (${Number(order.shipping_distance_km).toFixed(1)} km)`
      : '';
    const costTag = Number(order.shipping_ars || 0) > 0
      ? `Envío incluido: ${formatARS(order.shipping_ars)}`
      : 'Envío BONIFICADO (GRATIS)';
    const lotTag = order.delivery_lot ? ` · ${order.delivery_lot}` : '';
    deliveryLine = `🛵 Entrega: ${order.delivery_address || order.barrio}${lotTag}${ringTag}${distTag} — ${costTag}`;
  }

  const fullName = [order.customer_name, order.customer_lastname].filter(Boolean).join(' ');
  const isWholesale = order.order_type === 'wholesale' || order.has_wholesale;

  return [
    isWholesale
      ? `¡Hola TequeClub! 🧀 Ya aboné mi pedido MAYORISTA #${order.id}:`
      : `¡Hola TequeClub! 🧀 Ya aboné mi pedido #${order.id}:`,
    '',
    ...lines,
    '',
    `👤 Contacto: ${fullName}`,
    order.business_name
      ? `🏪 Comercio: ${order.business_name}${order.business_type ? ` (${order.business_type})` : ''}`
      : null,
    order.business_cuit ? `🧾 CUIT/CUIL: ${order.business_cuit}` : null,
    `📦 Formato: ${order.format}`,
    deliveryLine,
    mapsLink ? `📍 Pin en Google Maps: ${mapsLink}` : null,
    order.note ? `📝 Nota: ${order.note}` : null,
    `✅ Total abonado: ${formatARS(order.total_ars)} (${order.total_dozens || 0} doc. · ${order.total_units || 0} tequeños)`,
    order.mp_payment_id ? `💳 Operación Mercado Pago: #${order.mp_payment_id}` : null,
    '',
    '¿Coordinamos franja horaria de entrega? ¡Gracias!'
  ]
    .filter((line) => line !== null)
    .join('\n');
}
