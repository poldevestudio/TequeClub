/**
 * ============================================================================
 * TEQUECLUB · CLIENTE HTTP NATIVO PARA MERCADO PAGO CHECKOUT PRO
 * ============================================================================
 * Incluye automáticamente el costo de envío calculado por anillo como ítem
 * separado en la preferencia cuando corresponde.
 */

const MP_API_BASE = 'https://api.mercadopago.com';

export async function createCheckoutPreference({ order, baseUrl, accessToken }) {
  if (!accessToken) {
    throw new Error('MP_ACCESS_TOKEN no está configurado.');
  }

  const cleanBase = String(baseUrl || '').replace(/\/+$/, '');
  const isHttps = cleanBase.startsWith('https://');
  const queryBase = `order=${encodeURIComponent(order.id)}&token=${encodeURIComponent(order.status_token)}`;

  const mpItems = order.items.map((item) => {
    const flavorDesc =
      item.flavors_label && Number(item.dozens || 0) > 1 ? ` · ${item.flavors_label}` : '';
    return {
      id: item.id,
      title: `${item.name} (${item.weight}) · TequeClub`,
      description:
        item.category === 'sauce'
          ? 'Adicional TequeClub'
          : `Tequeños artesanales${flavorDesc} · ${order.format}`,
      quantity: item.qty,
      currency_id: 'ARS',
      unit_price: Number(item.unit_price)
    };
  });

  const shippingArs = Number(order.shipping_ars || 0);
  if (order.delivery_mode === 'envio' && shippingArs > 0) {
    mpItems.push({
      id: `envio-${order.shipping_ring_id ?? 'zona'}`,
      title: `Envío en moto · ${order.shipping_ring || order.barrio}`,
      description: `Entrega en ${order.delivery_address || order.barrio}`,
      quantity: 1,
      currency_id: 'ARS',
      unit_price: shippingArs
    });
  }

  const payload = {
    items: mpItems,
    payer: {
      name: order.customer_name,
      ...(order.customer_lastname ? { surname: order.customer_lastname } : {}),
      ...(order.customer_email ? { email: order.customer_email } : {})
    },
    external_reference: order.id,
    statement_descriptor: 'TEQUECLUB',
    back_urls: {
      success: `${cleanBase}/gracias.html?${queryBase}&hint=approved`,
      pending: `${cleanBase}/gracias.html?${queryBase}&hint=pending`,
      failure: `${cleanBase}/gracias.html?${queryBase}&hint=failure`
    },
    metadata: {
      order_id: order.id,
      delivery_mode: order.delivery_mode,
      barrio: order.barrio,
      shipping_ring: order.shipping_ring || '',
      shipping_ars: shippingArs,
      format: order.format,
      has_wholesale: order.has_wholesale
    }
  };

  if (isHttps) {
    payload.auto_return = 'approved';
    payload.notification_url = `${cleanBase}/api/mp-webhook?source_news=webhooks`;
  }

  const res = await fetch(`${MP_API_BASE}/checkout/preferences`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      'X-Idempotency-Key': `pref-${order.id}`
    },
    body: JSON.stringify(payload)
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.message || data?.error || `HTTP ${res.status}`;
    throw new Error(`Mercado Pago preference error: ${msg}`);
  }

  const isSandbox = accessToken.startsWith('TEST-');
  const checkoutUrl = isSandbox ? data.sandbox_init_point || data.init_point : data.init_point;

  return {
    preferenceId: data.id,
    checkoutUrl
  };
}

export async function fetchMercadoPagoPayment({ paymentId, accessToken }) {
  if (!accessToken) {
    throw new Error('MP_ACCESS_TOKEN no está configurado.');
  }

  const res = await fetch(`${MP_API_BASE}/v1/payments/${encodeURIComponent(String(paymentId))}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    }
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.message || data?.error || `HTTP ${res.status}`;
    throw new Error(`Mercado Pago payment lookup error: ${msg}`);
  }

  return data;
}

export function mapMercadoPagoStatus(mpStatus) {
  switch (mpStatus) {
    case 'approved':
      return 'paid';
    case 'pending':
    case 'in_process':
    case 'authorized':
    case 'in_mediation':
      return 'pending_payment';
    case 'rejected':
    case 'cancelled':
    case 'refunded':
    case 'charged_back':
      return 'rejected';
    default:
      return 'pending_payment';
  }
}
