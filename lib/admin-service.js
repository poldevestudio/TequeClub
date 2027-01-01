/**
 * ============================================================================
 * TEQUECLUB · SERVICIO DE DOMINIO DEL PANEL DE ADMINISTRACIÓN
 * ============================================================================
 */
import { computeCatalogPricing } from './catalog.js';
import { sanitizeText } from './security.js';
import { buildGoogleMapsLink } from './shipping.js';

export const CRM_STATUS_VALUES = ['nuevo', 'contactado', 'negociando', 'cliente', 'descartado'];

export const FULFILLMENT_STATUS_VALUES = ['por_coordinar', 'en_preparacion', 'entregado'];

function normalizeCrmStatus(value) {
  return CRM_STATUS_VALUES.includes(value) ? value : 'nuevo';
}

function normalizeFulfillmentStatus(value) {
  return FULFILLMENT_STATUS_VALUES.includes(value) ? value : 'por_coordinar';
}

function normalizeItems(items) {
  if (!Array.isArray(items)) return [];
  return items.map((item) => ({
    id: String(item?.id || ''),
    category: String(item?.category || 'pack'),
    name: String(item?.name || 'Pack'),
    weight: String(item?.weight || ''),
    qty: Number(item?.qty || 0),
    unit_price: Number(item?.unit_price || 0),
    subtotal: Number(item?.subtotal || 0),
    dozens: Number(item?.dozens || 0),
    yield_units: Number(item?.yield_units || 0),
    flavors: item?.flavors || null,
    flavors_label: String(item?.flavors_label || ''),
    is_wholesale: Boolean(item?.is_wholesale)
  }));
}

export function sanitizeOrderForAdmin(order) {
  const orderType = order?.order_type === 'wholesale' || order?.has_wholesale ? 'wholesale' : 'retail';
  const lat = order?.delivery_lat != null ? Number(order.delivery_lat) : null;
  const lng = order?.delivery_lng != null ? Number(order.delivery_lng) : null;

  return {
    id: String(order?.id || ''),
    order_type: orderType,
    lead_id: order?.lead_id || null,
    status: String(order?.status || 'pending'),
    items: normalizeItems(order?.items),
    subtotal_ars: Number(order?.subtotal_ars ?? order?.total_ars ?? 0),
    shipping_ars: Number(order?.shipping_ars || 0),
    shipping_ring: String(order?.shipping_ring || ''),
    shipping_distance_km: order?.shipping_distance_km != null ? Number(order.shipping_distance_km) : null,
    total_ars: Number(order?.total_ars || 0),
    total_units: Number(order?.total_units || 0),
    total_dozens: Number(order?.total_dozens || 0),
    delivery_mode: order?.delivery_mode === 'retiro' ? 'retiro' : 'envio',
    barrio: String(order?.barrio || ''),
    delivery_address: String(order?.delivery_address || ''),
    delivery_lot: String(order?.delivery_lot || ''),
    maps_url: buildGoogleMapsLink(lat, lng),
    format: String(order?.format || ''),
    note: String(order?.note || ''),
    customer_name: String(order?.customer_name || ''),
    customer_lastname: String(order?.customer_lastname || ''),
    customer_phone: String(order?.customer_phone || ''),
    customer_email: String(order?.customer_email || ''),
    business_name: String(order?.business_name || ''),
    business_type: String(order?.business_type || ''),
    business_cuit: String(order?.business_cuit || ''),
    business_social: String(order?.business_social || ''),
    mp_payment_id: order?.mp_payment_id ? String(order.mp_payment_id) : '',
    mp_payment_status: order?.mp_payment_status ? String(order.mp_payment_status) : '',
    paid_at: order?.paid_at || null,
    crm_status: normalizeCrmStatus(order?.crm_status),
    fulfillment_status: normalizeFulfillmentStatus(order?.fulfillment_status),
    owner_notes: String(order?.owner_notes || ''),
    created_at: order?.created_at || null,
    updated_at: order?.updated_at || null
  };
}

export function sanitizeWholesaleLeadForAdmin(lead, stats = null) {
  const paidOrdersCount = stats?.paidOrdersCount || 0;
  const unpaidOrdersCount = stats?.unpaidOrdersCount || 0;
  const totalSpentArs = stats?.totalSpentArs || 0;

  let conversionState = 'solo_consulta';
  if (paidOrdersCount > 0) {
    conversionState = 'compro';
  } else if (unpaidOrdersCount > 0) {
    conversionState = 'intento_pendiente';
  }

  return {
    id: String(lead?.id || ''),
    first_name: String(lead?.first_name || ''),
    last_name: String(lead?.last_name || ''),
    business_name: String(lead?.business_name || ''),
    business_type: String(lead?.business_type || ''),
    phone: String(lead?.phone || ''),
    email: String(lead?.email || ''),
    barrio: String(lead?.barrio || ''),
    cuit: String(lead?.cuit || ''),
    social_or_address: String(lead?.social_or_address || ''),
    crm_status: normalizeCrmStatus(lead?.crm_status),
    owner_notes: String(lead?.owner_notes || ''),
    created_at: lead?.created_at || null,
    updated_at: lead?.updated_at || null,
    paid_orders_count: paidOrdersCount,
    unpaid_orders_count: unpaidOrdersCount,
    total_spent_ars: totalSpentArs,
    last_order_at: stats?.lastOrderAt || null,
    conversion_state: conversionState
  };
}

export function buildAdminDashboardData({
  orders = [],
  wholesaleLeads = [],
  inventory = null,
  storeSettings = null,
  inventoryReady = true,
  pricingReady = true
} = {}) {
  const safeOrders = Array.isArray(orders) ? orders : [];
  const safeLeads = Array.isArray(wholesaleLeads) ? wholesaleLeads : [];

  const statsByLeadId = new Map();
  for (const rawOrder of safeOrders) {
    if (!rawOrder?.lead_id) continue;
    const current = statsByLeadId.get(rawOrder.lead_id) || {
      paidOrdersCount: 0,
      unpaidOrdersCount: 0,
      totalSpentArs: 0,
      lastOrderAt: null
    };

    if (rawOrder.status === 'paid') {
      current.paidOrdersCount += 1;
      current.totalSpentArs += Number(rawOrder.total_ars || 0);
    } else {
      current.unpaidOrdersCount += 1;
    }

    const orderDate = rawOrder.paid_at || rawOrder.created_at || null;
    if (orderDate && (!current.lastOrderAt || Date.parse(orderDate) > Date.parse(current.lastOrderAt))) {
      current.lastOrderAt = orderDate;
    }
    statsByLeadId.set(rawOrder.lead_id, current);
  }

  const retailLeads = [];
  const completedOrders = [];

  for (const rawOrder of safeOrders) {
    const clean = sanitizeOrderForAdmin(rawOrder);
    if (clean.status === 'paid') {
      completedOrders.push(clean);
    } else if (clean.order_type === 'retail') {
      retailLeads.push(clean);
    }
  }

  const enrichedWholesaleLeads = safeLeads.map((lead) =>
    sanitizeWholesaleLeadForAdmin(lead, statsByLeadId.get(lead.id))
  );

  completedOrders.sort((a, b) => {
    const tA = Date.parse(a.paid_at || a.created_at || 0) || 0;
    const tB = Date.parse(b.paid_at || b.created_at || 0) || 0;
    return tB - tA;
  });

  const confirmedRevenueArs = completedOrders.reduce((acc, o) => acc + o.total_ars, 0);
  const completedRetailCount = completedOrders.filter((o) => o.order_type === 'retail').length;
  const completedWholesaleCount = completedOrders.filter((o) => o.order_type === 'wholesale').length;
  const completedPendingDelivery = completedOrders.filter((o) => o.fulfillment_status !== 'entregado').length;

  const retailLeadsPendingContact = retailLeads.filter((l) => l.crm_status === 'nuevo').length;
  const wholesaleLeadsPendingContact = enrichedWholesaleLeads.filter((l) => l.crm_status === 'nuevo').length;

  const hasOrderCrmColumns =
    safeOrders.length === 0 || Object.prototype.hasOwnProperty.call(safeOrders[0], 'fulfillment_status');
  const hasLeadCrmColumns =
    safeLeads.length === 0 || Object.prototype.hasOwnProperty.call(safeLeads[0], 'crm_status');

  const pricingSummary = buildAdminPricingSummary(storeSettings);

  return {
    summary: {
      retailLeadsCount: retailLeads.length,
      retailLeadsPendingContact,
      wholesaleLeadsCount: enrichedWholesaleLeads.length,
      wholesaleLeadsPendingContact,
      completedOrdersCount: completedOrders.length,
      completedRetailCount,
      completedWholesaleCount,
      completedPendingDelivery,
      confirmedRevenueArs
    },
    retailLeads,
    wholesaleLeads: enrichedWholesaleLeads,
    completedOrders,
    inventory: inventory || null,
    storeSettings: storeSettings || null,
    pricing: pricingSummary,
    meta: {
      crmColumnsReady: hasOrderCrmColumns && hasLeadCrmColumns,
      inventoryReady: Boolean(inventoryReady),
      pricingReady: Boolean(pricingReady),
      generatedAt: new Date().toISOString()
    }
  };
}

export function buildAdminPricingSummary(storeSettings) {
  const computed = computeCatalogPricing({
    queso12: storeSettings?.price_queso_12,
    jyq12: storeSettings?.price_jyq_12
  });

  const pickPack = (p) => ({
    id: p.id,
    name: p.name,
    weight: p.weight,
    dozens: p.dozens,
    price: p.price,
    pricePerDozen: p.pricePerDozen,
    discountPct: p.discountPct,
    ratio: p.ratio,
    isWholesale: Boolean(p.isWholesale)
  });

  return {
    basePrices: computed.basePrices,
    retailPacks: computed.retailPacks.map(pickPack),
    wholesalePacks: computed.wholesalePacks.map(pickPack),
    saucesPrice: computed.sauces[0]?.price ?? 1500
  };
}

export function validateAdminRecordPatch(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Solicitud inválida.' };
  }

  const entity = body.entity === 'wholesale_lead' || body.entity === 'order' ? body.entity : '';
  if (!entity) {
    return { ok: false, error: 'Tipo de registro inválido.' };
  }

  const id = sanitizeText(body.id, 60);
  if (!id) {
    return { ok: false, error: 'Falta el identificador del registro.' };
  }

  const patch = {};

  if (body.crmStatus !== undefined) {
    if (!CRM_STATUS_VALUES.includes(body.crmStatus)) {
      return { ok: false, error: 'Estado de seguimiento inválido.' };
    }
    patch.crm_status = body.crmStatus;
  }

  if (body.fulfillmentStatus !== undefined) {
    if (entity !== 'order') {
      return { ok: false, error: 'El estado de entrega solo aplica a pedidos.' };
    }
    if (!FULFILLMENT_STATUS_VALUES.includes(body.fulfillmentStatus)) {
      return { ok: false, error: 'Estado de entrega inválido.' };
    }
    patch.fulfillment_status = body.fulfillmentStatus;
  }

  if (body.ownerNotes !== undefined) {
    if (typeof body.ownerNotes !== 'string') {
      return { ok: false, error: 'Las notas internas deben ser texto.' };
    }
    patch.owner_notes = sanitizeText(body.ownerNotes, 600);
  }

  if (Object.keys(patch).length === 0) {
    return { ok: false, error: 'No se recibieron cambios para guardar.' };
  }

  return { ok: true, entity, id, patch };
}
