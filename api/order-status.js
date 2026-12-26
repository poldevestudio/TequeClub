/**
 * GET /api/order-status?id=TC-...&token=...
 * Consulta segura usada por gracias.html para verificar el estado real del pago.
 */
import { buildVerifiedWhatsAppMessage, getWhatsAppPhone } from '../lib/catalog.js';
import { buildGoogleMapsLink } from '../lib/shipping.js';
import { getQueryParam, safeEqual, sendJson } from '../lib/security.js';
import { getOrderById } from '../lib/store.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  const orderId = getQueryParam(req, 'id');
  const token = getQueryParam(req, 'token');

  if (!orderId || !token) {
    return sendJson(res, 400, { error: 'Faltan parámetros de verificación del pedido.' });
  }

  try {
    const order = await getOrderById(orderId);
    if (!order || !safeEqual(order.status_token, token)) {
      return sendJson(res, 404, { error: 'Pedido no encontrado.' });
    }

    const whatsappPhone = getWhatsAppPhone();
    const isPaid = order.status === 'paid';
    const whatsappMessage = isPaid ? buildVerifiedWhatsAppMessage(order) : null;
    const whatsappUrl = isPaid
      ? `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(whatsappMessage)}`
      : null;

    return sendJson(res, 200, {
      id: order.id,
      orderType: order.order_type || (order.has_wholesale ? 'wholesale' : 'retail'),
      status: order.status,
      subtotalArs: order.subtotal_ars ?? order.total_ars,
      shippingArs: Number(order.shipping_ars || 0),
      shippingRing: order.shipping_ring || '',
      shippingDistanceKm: order.shipping_distance_km ?? null,
      totalArs: order.total_ars,
      totalUnits: order.total_units,
      totalDozens: order.total_dozens || 0,
      hasWholesale: order.has_wholesale,
      deliveryMode: order.delivery_mode,
      barrio: order.barrio,
      deliveryAddress: order.delivery_address || '',
      deliveryLot: order.delivery_lot || '',
      mapsUrl: buildGoogleMapsLink(order.delivery_lat, order.delivery_lng),
      format: order.format,
      note: order.note,
      customerName: [order.customer_name, order.customer_lastname].filter(Boolean).join(' '),
      businessName: order.business_name || '',
      businessType: order.business_type || '',
      items: order.items,
      mpPaymentId: isPaid ? order.mp_payment_id : null,
      paidAt: isPaid ? order.paid_at : null,
      whatsappUrl,
      whatsappMessage
    });
  } catch (err) {
    console.error('[order-status] Error:', err);
    return sendJson(res, 500, { error: 'No pudimos consultar el estado del pedido.' });
  }
}
