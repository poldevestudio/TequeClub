/**
 * ============================================================================
 * TEQUECLUB · EXPORTACIÓN CSV COMPATIBLE CON EXCEL EN ESPAÑOL (js/admin)
 * ============================================================================
 * Usa BOM UTF-8 y separador ";" para que Excel en Argentina abra tildes y
 * columnas correctamente sin configuración manual. Previene CSV injection.
 */
import {
  CONVERSION_STATE_META,
  CRM_STATUS_META,
  FULFILLMENT_STATUS_META,
  PAYMENT_STATUS_META,
  formatDateTimeAR,
  formatDeliveryLabel,
  getFullName,
  summarizeItems
} from './formatters.js';

function sanitizeCsvCell(raw) {
  let str = String(raw ?? '').replace(/\r?\n/g, ' ').trim();
  // Protección contra fórmulas maliciosas al abrir en Excel
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

function buildCsvContent(headers, matrix) {
  const lines = [
    headers.map(sanitizeCsvCell).join(';'),
    ...matrix.map((row) => row.map(sanitizeCsvCell).join(';'))
  ];
  return '\uFEFF' + lines.join('\r\n');
}

function triggerDownload(filename, csvContent) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function todayStamp() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function exportTabToCsv(tabKey, rows) {
  if (!Array.isArray(rows) || rows.length === 0) return false;

  if (tabKey === 'retail_leads') {
    const headers = [
      'Código',
      'Fecha',
      'Cliente',
      'WhatsApp',
      'Entrega / Barrio',
      'Formato',
      'Detalle de packs',
      'Total estimado (ARS)',
      'Estado de pago',
      'Seguimiento',
      'Nota del cliente',
      'Notas internas'
    ];
    const matrix = rows.map((o) => [
      o.id,
      formatDateTimeAR(o.created_at),
      getFullName(o.customer_name, o.customer_lastname),
      o.customer_phone,
      formatDeliveryLabel(o),
      o.format,
      summarizeItems(o.items),
      o.total_ars,
      PAYMENT_STATUS_META[o.status]?.label || o.status,
      CRM_STATUS_META[o.crm_status]?.label || o.crm_status,
      o.note,
      o.owner_notes
    ]);
    triggerDownload(`tequeclub-leads-minoristas-${todayStamp()}.csv`, buildCsvContent(headers, matrix));
    return true;
  }

  if (tabKey === 'wholesale_leads') {
    const headers = [
      'Código',
      'Fecha de registro',
      'Comercio',
      'Rubro',
      'Contacto',
      'WhatsApp',
      'Email',
      'Barrio',
      'CUIT',
      'Instagram / Dirección',
      'Situación comercial',
      'Pedidos pagos',
      'Seguimiento',
      'Notas internas'
    ];
    const matrix = rows.map((l) => [
      l.id,
      formatDateTimeAR(l.created_at),
      l.business_name,
      l.business_type,
      getFullName(l.first_name, l.last_name),
      l.phone,
      l.email,
      l.barrio,
      l.cuit,
      l.social_or_address,
      CONVERSION_STATE_META[l.conversion_state]?.label || l.conversion_state,
      l.paid_orders_count,
      CRM_STATUS_META[l.crm_status]?.label || l.crm_status,
      l.owner_notes
    ]);
    triggerDownload(`tequeclub-leads-mayoristas-${todayStamp()}.csv`, buildCsvContent(headers, matrix));
    return true;
  }

  const headers = [
    'Código',
    'Fecha de pago',
    'Tipo',
    'Cliente',
    'Comercio',
    'WhatsApp',
    'Email',
    'Entrega / Barrio',
    'Formato',
    'Detalle de packs',
    'Tequeños',
    'Envío (ARS)',
    'Total abonado (ARS)',
    'Operación Mercado Pago',
    'Estado de entrega',
    'Link Google Maps',
    'Nota del cliente',
    'Notas internas'
  ];
  const matrix = rows.map((o) => [
    o.id,
    formatDateTimeAR(o.paid_at || o.created_at),
    o.order_type === 'wholesale' ? 'Mayorista' : 'Minorista',
    getFullName(o.customer_name, o.customer_lastname),
    o.business_name,
    o.customer_phone,
    o.customer_email,
    formatDeliveryLabel(o),
    o.format,
    summarizeItems(o.items),
    o.total_units,
    o.shipping_ars || 0,
    o.total_ars,
    o.mp_payment_id,
    FULFILLMENT_STATUS_META[o.fulfillment_status]?.label || o.fulfillment_status,
    o.maps_url || '',
    o.note,
    o.owner_notes
  ]);
  triggerDownload(`tequeclub-pedidos-realizados-${todayStamp()}.csv`, buildCsvContent(headers, matrix));
  return true;
}
