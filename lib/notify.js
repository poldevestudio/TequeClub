/**
 * ============================================================================
 * TEQUECLUB · NOTIFICACIONES DE RESPALDO AL DUEÑO (SOLO PAGOS VERIFICADOS)
 * ============================================================================
 * Incluye desglose de productos, anillo de envío, dirección/lote y link directo
 * a Google Maps para salir directo con el GPS de la moto.
 */
import { formatARS } from './catalog.js';
import { buildGoogleMapsLink } from './shipping.js';

function buildCustomerWaLink(phone, order) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  const normalized = digits.startsWith('54') ? digits : `549${digits}`;
  const greeting = `¡Hola ${order.customer_name}! 🧀 Recibimos tu pago del pedido #${order.id} de TequeClub. ¿Qué franja horaria te queda bien para la entrega?`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(greeting)}`;
}

function buildOwnerSummaryText(order) {
  const itemsText = (order.items || [])
    .map((i) => {
      const fl = i.flavors_label && Number(i.dozens || 0) > 1 ? ` [${i.flavors_label}]` : '';
      return `• ${i.qty} × ${i.name} (${i.weight})${fl} — ${formatARS(i.subtotal)}`;
    })
    .join('\n');

  const mapsLink = buildGoogleMapsLink(order.delivery_lat, order.delivery_lng);
  const shippingCost = Number(order.shipping_ars || 0);
  const deliveryText =
    order.delivery_mode === 'envio'
      ? `Envío en moto (${order.shipping_ring || order.barrio}${order.shipping_distance_km ? ` · ${order.shipping_distance_km} km` : ''}) — ${shippingCost > 0 ? formatARS(shippingCost) : 'GRATIS'}\nDirección: ${order.delivery_address || order.barrio}${order.delivery_lot ? ` (${order.delivery_lot})` : ''}`
      : 'Retiro en Matheu (sin cargo)';

  const waClient = buildCustomerWaLink(order.customer_phone, order);
  const fullName = [order.customer_name, order.customer_lastname].filter(Boolean).join(' ');

  return [
    order.has_wholesale
      ? `🧀 NUEVO PEDIDO MAYORISTA PAGO #${order.id}`
      : `🧀 NUEVO PEDIDO PAGO #${order.id}`,
    '',
    `Cliente: ${fullName}`,
    order.business_name
      ? `Comercio: ${order.business_name}${order.business_type ? ` (${order.business_type})` : ''}`
      : null,
    order.business_cuit ? `CUIT/CUIL: ${order.business_cuit}` : null,
    order.business_social ? `IG / Dirección: ${order.business_social}` : null,
    order.customer_email ? `Email: ${order.customer_email}` : null,
    `WhatsApp cliente: ${order.customer_phone}`,
    `Entrega: ${deliveryText}`,
    mapsLink ? `GPS Google Maps: ${mapsLink}` : null,
    order.note ? `Nota: ${order.note}` : null,
    '',
    'Detalle:',
    itemsText,
    '',
    `Subtotal productos: ${formatARS(order.subtotal_ars ?? order.total_ars)}`,
    `Envío: ${shippingCost > 0 ? formatARS(shippingCost) : 'GRATIS'}`,
    `TOTAL COBRADO: ${formatARS(order.total_ars)} (${order.total_dozens || 0} doc. · ${order.total_units || 0} tequeños)`,
    order.mp_payment_id ? `Operación Mercado Pago: #${order.mp_payment_id}` : null,
    waClient ? `\nEscribirle al cliente por WhatsApp:\n${waClient}` : null
  ]
    .filter(Boolean)
    .join('\n');
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function sendResendEmail(order) {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.NOTIFY_EMAIL_TO;
  const from = process.env.NOTIFY_EMAIL_FROM || 'TequeClub <onboarding@resend.dev>';
  if (!apiKey || !to) return { channel: 'email', sent: false, reason: 'not_configured' };

  const waClient = buildCustomerWaLink(order.customer_phone, order);
  const mapsLink = buildGoogleMapsLink(order.delivery_lat, order.delivery_lng);
  const shippingCost = Number(order.shipping_ars || 0);

  const itemsHtml = (order.items || [])
    .map((i) => {
      const fl =
        i.flavors_label && Number(i.dozens || 0) > 1
          ? ` <span style="color:#6F4C3C;">(${escapeHtml(i.flavors_label)})</span>`
          : '';
      return `<li><strong>${i.qty} × ${escapeHtml(i.name)} (${escapeHtml(i.weight)})</strong>${fl} — ${escapeHtml(formatARS(i.subtotal))}</li>`;
    })
    .join('');

  const deliveryText =
    order.delivery_mode === 'envio'
      ? `Envío en moto (${escapeHtml(order.shipping_ring || order.barrio)} · ${shippingCost > 0 ? escapeHtml(formatARS(shippingCost)) : 'GRATIS'})<br><strong>Dirección:</strong> ${escapeHtml(order.delivery_address || order.barrio)}${order.delivery_lot ? ` · ${escapeHtml(order.delivery_lot)}` : ''}`
      : 'Retiro en Matheu (sin cargo)';

  const fullName = [order.customer_name, order.customer_lastname].filter(Boolean).join(' ');
  const html = `
    <div style="font-family: sans-serif; color: #3B1E13; max-width: 560px; margin: 0 auto; background: #FDF6E8; padding: 24px; border-radius: 16px; border: 2px solid #C8431B;">
      <h2 style="margin-top: 0; color: #5A1C0A;">🧀 Nuevo pedido ${order.has_wholesale ? 'MAYORISTA ' : ''}pago #${escapeHtml(order.id)}</h2>
      <p><strong>Contacto:</strong> ${escapeHtml(fullName)} (${escapeHtml(order.customer_phone)})${order.customer_email ? `<br><strong>Email:</strong> ${escapeHtml(order.customer_email)}` : ''}</p>
      ${order.business_name ? `<p><strong>Comercio:</strong> ${escapeHtml(order.business_name)}${order.business_type ? ` (${escapeHtml(order.business_type)})` : ''}</p>` : ''}
      <p><strong>Entrega:</strong> ${deliveryText}</p>
      ${mapsLink ? `<p><a href="${mapsLink}" style="color:#C8431B;font-weight:bold;">📍 Abrir ubicación exacta en Google Maps</a></p>` : ''}
      ${order.note ? `<p><strong>Nota:</strong> ${escapeHtml(order.note)}</p>` : ''}
      <ul style="padding-left: 18px;">${itemsHtml}</ul>
      <p style="font-size: 18px;"><strong>Total abonado:</strong> ${escapeHtml(formatARS(order.total_ars))} <span style="font-size: 13px; color: #6F4C3C;">(${order.total_dozens || 0} doc. · ${order.total_units || 0} tequeños)</span></p>
      ${order.mp_payment_id ? `<p style="font-size: 13px; color: #6F4C3C;">Operación Mercado Pago: #${escapeHtml(order.mp_payment_id)}</p>` : ''}
      ${waClient ? `<p style="margin-top: 20px;"><a href="${waClient}" style="display:inline-block;background:#1F8A4C;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:bold;">Escribirle a ${escapeHtml(fullName)} por WhatsApp</a></p>` : ''}
    </div>
  `;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: `${order.has_wholesale ? '[MAYORISTA] ' : ''}Nuevo pedido pago #${order.id} · ${order.customer_name}`,
      html,
      text: buildOwnerSummaryText(order)
    })
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    return { channel: 'email', sent: false, reason: `http_${res.status}:${errText.slice(0, 120)}` };
  }
  return { channel: 'email', sent: true };
}

async function sendTelegramAlert(order) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!botToken || !chatId) return { channel: 'telegram', sent: false, reason: 'not_configured' };

  const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: buildOwnerSummaryText(order),
      disable_web_page_preview: true
    })
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    return { channel: 'telegram', sent: false, reason: `http_${res.status}:${errText.slice(0, 120)}` };
  }
  return { channel: 'telegram', sent: true };
}

export async function notifyOwnerOrderPaid(order) {
  const results = await Promise.allSettled([sendResendEmail(order), sendTelegramAlert(order)]);
  const summary = results.map((r) =>
    r.status === 'fulfilled' ? r.value : { sent: false, reason: r.reason?.message || 'unknown_error' }
  );
  console.info('[notifyOwnerOrderPaid]', order.id, JSON.stringify(summary));
  return summary;
}
