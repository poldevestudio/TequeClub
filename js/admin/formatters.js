/**
 * ============================================================================
 * TEQUECLUB · FORMATEADORES Y TRADUCCIONES PARA USUARIO FINAL (js/admin)
 * ============================================================================
 * Funciones puras responsables de traducir datos técnicos de la base de datos
 * a textos claros en español argentino, badges legibles y links de WhatsApp.
 */

export const CRM_STATUS_META = {
  nuevo: { label: 'Nuevo', tone: 'tone-new' },
  contactado: { label: 'Contactado', tone: 'tone-info' },
  negociando: { label: 'En conversación', tone: 'tone-warning' },
  cliente: { label: 'Cliente', tone: 'tone-success' },
  descartado: { label: 'Descartado', tone: 'tone-muted' }
};

export const FULFILLMENT_STATUS_META = {
  por_coordinar: { label: 'Por coordinar', tone: 'tone-warning' },
  en_preparacion: { label: 'En preparación', tone: 'tone-info' },
  entregado: { label: 'Entregado', tone: 'tone-success' }
};

export const PAYMENT_STATUS_META = {
  pending: { label: 'Sin pagar aún', tone: 'tone-warning' },
  pending_payment: { label: 'Pago en proceso', tone: 'tone-info' },
  rejected: { label: 'Pago rechazado', tone: 'tone-danger' },
  paid: { label: 'Pago aprobado', tone: 'tone-success' }
};

export const CONVERSION_STATE_META = {
  solo_consulta: { label: 'Consultó lista', tone: 'tone-muted' },
  intento_pendiente: { label: 'Armó pedido sin pagar', tone: 'tone-warning' },
  compro: { label: 'Ya compró', tone: 'tone-success' }
};

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatARS(amount) {
  return '$' + Number(amount || 0).toLocaleString('es-AR');
}

export function formatDateTimeAR(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';

  try {
    return new Intl.DateTimeFormat('es-AR', {
      timeZone: 'America/Argentina/Buenos_Aires',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(date);
  } catch {
    return date.toLocaleString('es-AR');
  }
}

export function formatRelativeTime(isoString) {
  if (!isoString) return '';
  const ts = Date.parse(isoString);
  if (!Number.isFinite(ts)) return '';

  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return 'Recién';
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Hace ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Ayer';
  if (diffDays < 30) return `Hace ${diffDays} días`;
  return '';
}

export function formatDeliveryLabel(order) {
  if (order.delivery_mode === 'retiro') {
    return 'Retiro en Matheu (Gratis)';
  }
  const ring = order.shipping_ring ? ` (${order.shipping_ring})` : '';
  const loc = order.delivery_address || order.barrio || 'Zona Norte';
  return `Envío · ${loc}${ring}`;
}

export function summarizeItems(items) {
  if (!Array.isArray(items) || items.length === 0) return 'Sin packs registrados';
  return items
    .map((item) => {
      const fl = item.flavors_label && Number(item.dozens || 0) > 1 ? ` [${item.flavors_label}]` : '';
      return `${item.qty} × ${item.name}${item.weight ? ` (${item.weight})` : ''}${fl}`;
    })
    .join(', ');
}

export function getFullName(firstName, lastName) {
  return [firstName, lastName].filter(Boolean).join(' ').trim() || 'Sin nombre';
}

export function normalizeArgentinaPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('549')) return digits;
  if (digits.startsWith('54')) return `549${digits.slice(2)}`;
  if (digits.startsWith('0')) return `549${digits.slice(1)}`;
  return `549${digits}`;
}

export function buildWhatsAppUrl(phone, message) {
  const normalized = normalizeArgentinaPhone(phone);
  if (!normalized) return '';
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function buildRetailLeadWaUrl(order) {
  const name = order.customer_name || 'hola';
  const summary = summarizeItems(order.items);
  const text = `¡Hola ${name}! 🧀 Soy de TequeClub. Vi que estabas armando un pedido (${summary}) en nuestra web y todavía no se concretó el pago. ¿Te quedó alguna duda o te ayudo a coordinarlo?`;
  return buildWhatsAppUrl(order.customer_phone, text);
}

export function buildWholesaleLeadWaUrl(lead) {
  const name = lead.first_name || 'hola';
  const business = lead.business_name ? ` para ${lead.business_name}` : '';
  const text = `¡Hola ${name}! 🧀 Soy de TequeClub. Vi que consultaste nuestra lista mayorista${business}. ¿Querés que te asesore con las cajas desde 10 docenas con envío gratis?`;
  return buildWhatsAppUrl(lead.phone, text);
}

export function buildCompletedOrderWaUrl(order) {
  const name = order.customer_name || 'hola';
  const text = `¡Hola ${name}! 🧀 Recibimos tu pago del pedido #${order.id} de TequeClub. ¿Qué franja horaria te queda bien para coordinar la entrega en moto?`;
  return buildWhatsAppUrl(order.customer_phone, text);
}

export function renderBadge(meta, fallbackLabel = '—') {
  const label = meta?.label || fallbackLabel;
  const tone = meta?.tone || 'tone-muted';
  return `<span class="admin-badge ${tone}">${escapeHtml(label)}</span>`;
}
