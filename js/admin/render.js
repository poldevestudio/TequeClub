/**
 * ============================================================================
 * TEQUECLUB · RENDERIZADORES DE INTERFAZ DEL PANEL (js/admin/render.js)
 * ============================================================================
 * Módulo de vista puro: transforma el estado en HTML seguro (escapado) para:
 *  - Tarjetas resumen (KPIs)
 *  - Pestaña 1: Leads (Minoristas con pedido iniciado sin pagar)
 *  - Pestaña 2: Leads Mayoristas (Comercios registrados en mayorista.html)
 *  - Pestaña 3: Pedidos Realizados (Confirmados / Pagos por Mercado Pago)
 *  - Modal de detalle completo
 */
import {
  CONVERSION_STATE_META,
  CRM_STATUS_META,
  FULFILLMENT_STATUS_META,
  PAYMENT_STATUS_META,
  buildCompletedOrderWaUrl,
  buildRetailLeadWaUrl,
  buildWholesaleLeadWaUrl,
  escapeHtml,
  formatARS,
  formatDateTimeAR,
  formatDeliveryLabel,
  formatRelativeTime,
  getFullName,
  renderBadge,
  summarizeItems
} from './formatters.js';

const TAB_DESCRIPTIONS = {
  retail_leads:
    '<strong>Leads minoristas:</strong> personas que armaron su pedido en la tienda y dejaron su WhatsApp, pero todavía no completaron el pago en Mercado Pago. Podés escribirles directo para ayudarlas a cerrar la compra.',
  wholesale_leads:
    '<strong>Leads mayoristas (+10 docenas):</strong> bares, canchas, almacenes y eventos de Zona Norte que se registraron para ver tu lista mayorista. Incluye teléfono, email, rubro, localidad y si ya compraron.',
  completed_orders:
    '<strong>Pedidos ya realizados:</strong> compras minoristas y mayoristas con pago aprobado por Mercado Pago. Desde acá podés coordinar la entrega por WhatsApp y marcar cuáles ya entregaste.',
  inventory:
    '<strong>Stock privado, precios y pausa de tienda:</strong> tus clientes <strong>nunca ven las cantidades de stock</strong>. Al acreditarse un pago en Mercado Pago, el stock se descuenta solo. Además podés ajustar el precio de 1 docena de Queso y 1 docena de Jamón y Queso y el resto de los packs se recalculan automáticamente.'
};

export function renderTabIntro(tabKey) {
  return TAB_DESCRIPTIONS[tabKey] || '';
}

export function getFilterConfigsForTab(tabKey, allWholesaleLeads = []) {
  if (tabKey === 'retail_leads') {
    return {
      primaryLabel: 'Seguimiento',
      primaryOptions: [
        { value: 'all', label: 'Todos los seguimientos' },
        { value: 'nuevo', label: 'Nuevos (sin contactar)' },
        { value: 'contactado', label: 'Contactados' },
        { value: 'negociando', label: 'En conversación' },
        { value: 'cliente', label: 'Convertidos en cliente' },
        { value: 'descartado', label: 'Descartados' }
      ],
      secondaryOptions: [
        { value: 'all', label: 'Todos los estados de pago' },
        { value: 'pending', label: 'Sin pagar aún' },
        { value: 'pending_payment', label: 'Pago en proceso' },
        { value: 'rejected', label: 'Pago rechazado' }
      ]
    };
  }

  if (tabKey === 'wholesale_leads') {
    const rubros = Array.from(
      new Set(allWholesaleLeads.map((l) => l.business_type).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b, 'es'));

    return {
      primaryLabel: 'Seguimiento',
      primaryOptions: [
        { value: 'all', label: 'Todos los seguimientos' },
        { value: 'nuevo', label: 'Nuevos (sin contactar)' },
        { value: 'contactado', label: 'Contactados' },
        { value: 'negociando', label: 'En conversación' },
        { value: 'cliente', label: 'Clientes activos' },
        { value: 'descartado', label: 'Descartados' }
      ],
      secondaryOptions: [
        { value: 'all', label: 'Todos los rubros y estados' },
        { value: 'conv:compro', label: '✓ Ya compraron' },
        { value: 'conv:intento_pendiente', label: '⏳ Con pedido sin pagar' },
        { value: 'conv:solo_consulta', label: '👀 Solo consultaron lista' },
        ...rubros.map((r) => ({ value: `rubro:${r}`, label: `Rubro: ${r}` }))
      ]
    };
  }

  return {
    primaryLabel: 'Entrega',
    primaryOptions: [
      { value: 'all', label: 'Todas las entregas' },
      { value: 'por_coordinar', label: 'Por coordinar' },
      { value: 'en_preparacion', label: 'En preparación' },
      { value: 'entregado', label: 'Entregados' }
    ],
    secondaryOptions: [
      { value: 'all', label: 'Todos los canales' },
      { value: 'retail', label: 'Solo minoristas' },
      { value: 'wholesale', label: 'Solo mayoristas (+10 doc.)' }
    ]
  };
}

export function renderKpis(summary, activeTab) {
  const s = summary || {};
  return `
    <button type="button" class="admin-kpi-card ${activeTab === 'retail_leads' ? 'is-highlighted' : ''}" data-jump-tab="retail_leads">
      <div class="admin-kpi-top">
        <span class="admin-kpi-label">Leads Minoristas</span>
        <span class="admin-kpi-pill">${s.retailLeadsPendingContact || 0} nuevos</span>
      </div>
      <div class="admin-kpi-value">${s.retailLeadsCount || 0}</div>
      <div class="admin-kpi-sub">Pedidos iniciados sin completar pago</div>
    </button>

    <button type="button" class="admin-kpi-card ${activeTab === 'wholesale_leads' ? 'is-highlighted' : ''}" data-jump-tab="wholesale_leads">
      <div class="admin-kpi-top">
        <span class="admin-kpi-label">Leads Mayoristas</span>
        <span class="admin-kpi-pill">${s.wholesaleLeadsPendingContact || 0} nuevos</span>
      </div>
      <div class="admin-kpi-value">${s.wholesaleLeadsCount || 0}</div>
      <div class="admin-kpi-sub">Comercios que pidieron lista +10 doc.</div>
    </button>

    <button type="button" class="admin-kpi-card ${activeTab === 'completed_orders' ? 'is-highlighted' : ''}" data-jump-tab="completed_orders">
      <div class="admin-kpi-top">
        <span class="admin-kpi-label">Pedidos Realizados</span>
        <span class="admin-kpi-pill is-green">${s.completedPendingDelivery || 0} por entregar</span>
      </div>
      <div class="admin-kpi-value">${s.completedOrdersCount || 0}</div>
      <div class="admin-kpi-sub">${s.completedRetailCount || 0} minoristas · ${s.completedWholesaleCount || 0} mayoristas</div>
    </button>

    <button type="button" class="admin-kpi-card" data-jump-tab="completed_orders">
      <div class="admin-kpi-top">
        <span class="admin-kpi-label">Ventas Confirmadas</span>
        <span class="admin-kpi-pill is-green">Mercado Pago</span>
      </div>
      <div class="admin-kpi-value">${escapeHtml(formatARS(s.confirmedRevenueArs || 0))}</div>
      <div class="admin-kpi-sub">Total cobrado en pedidos aprobados</div>
    </button>
  `;
}

function renderEmptyState(title, message) {
  return `
    <div class="admin-empty-state">
      <img src="images/tequeno-sprite-1.png" alt="" width="56" height="50" style="margin: 0 auto;" aria-hidden="true">
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(message)}</p>
    </div>
  `;
}

function renderOwnerNotePreview(note) {
  if (!note) return '';
  return `<div class="admin-note-preview">📝 ${escapeHtml(note)}</div>`;
}

/* ==========================================================================
   PESTAÑA 1: LEADS MINORISTAS (Pedidos iniciados sin pagar)
   ========================================================================== */
export function renderRetailLeadsTab(rows, hasActiveFilters) {
  if (!rows.length) {
    return hasActiveFilters
      ? renderEmptyState('Sin coincidencias', 'Probá borrando el buscador o cambiando los filtros seleccionados.')
      : renderEmptyState('Todavía no hay leads minoristas pendientes', 'Cuando un cliente arme un pedido en la web y no termine el pago en Mercado Pago, aparecerá acá para que puedas contactarlo.');
  }

  const tableRows = rows.map((order) => {
    const fullName = getFullName(order.customer_name, order.customer_lastname);
    const waUrl = buildRetailLeadWaUrl(order);
    const relTime = formatRelativeTime(order.created_at);

    return `
      <tr>
        <td>
          <div class="admin-cell-primary">${escapeHtml(formatDateTimeAR(order.created_at))}</div>
          ${relTime ? `<div class="admin-cell-sub">${escapeHtml(relTime)}</div>` : ''}
          <div class="admin-cell-sub"><span class="admin-code-chip">${escapeHtml(order.id)}</span></div>
        </td>
        <td>
          <div class="admin-cell-primary">${escapeHtml(fullName)}</div>
          <div class="admin-cell-sub">📱 ${escapeHtml(order.customer_phone || '—')}</div>
        </td>
        <td>
          <div class="admin-cell-primary">${escapeHtml(formatDeliveryLabel(order))}</div>
          <div class="admin-cell-sub">${escapeHtml(order.format || '—')}</div>
        </td>
        <td>
          <div class="admin-cell-primary">${escapeHtml(summarizeItems(order.items))}</div>
          <div class="admin-cell-sub"><span class="admin-amount">${escapeHtml(formatARS(order.total_ars))}</span> · ${order.total_units} tequeños</div>
          ${order.note ? `<div class="admin-cell-sub">Cliente: “${escapeHtml(order.note)}”</div>` : ''}
          ${renderOwnerNotePreview(order.owner_notes)}
        </td>
        <td>
          <div class="admin-badge-stack">
            ${renderBadge(CRM_STATUS_META[order.crm_status], 'Nuevo')}
            ${renderBadge(PAYMENT_STATUS_META[order.status], order.status)}
          </div>
        </td>
        <td>
          <div class="admin-row-actions">
            ${waUrl ? `<a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer" class="admin-btn admin-btn-whatsapp admin-btn-xs">WhatsApp</a>` : ''}
            <button type="button" class="admin-btn admin-btn-secondary admin-btn-xs" data-open-detail="retail_lead" data-id="${escapeHtml(order.id)}">Ver / Seguimiento</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  const mobileCards = rows.map((order) => {
    const fullName = getFullName(order.customer_name, order.customer_lastname);
    const waUrl = buildRetailLeadWaUrl(order);

    return `
      <article class="admin-mobile-card">
        <div class="admin-mobile-card-head">
          <div>
            <div class="admin-cell-primary">${escapeHtml(fullName)}</div>
            <div class="admin-cell-sub">${escapeHtml(formatDateTimeAR(order.created_at))} · <span class="admin-code-chip">${escapeHtml(order.id)}</span></div>
          </div>
          ${renderBadge(CRM_STATUS_META[order.crm_status], 'Nuevo')}
        </div>

        <dl class="admin-mobile-meta">
          <div><dt>WhatsApp</dt><dd>${escapeHtml(order.customer_phone || '—')}</dd></div>
          <div><dt>Entrega</dt><dd>${escapeHtml(formatDeliveryLabel(order))}</dd></div>
          <div><dt>Total estimado</dt><dd>${escapeHtml(formatARS(order.total_ars))}</dd></div>
          <div><dt>Pago</dt><dd>${renderBadge(PAYMENT_STATUS_META[order.status], order.status)}</dd></div>
        </dl>

        <div class="admin-cell-sub"><strong>Quería pedir:</strong> ${escapeHtml(summarizeItems(order.items))}</div>
        ${renderOwnerNotePreview(order.owner_notes)}

        <div class="admin-mobile-card-actions">
          ${waUrl ? `<a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer" class="admin-btn admin-btn-whatsapp admin-btn-xs">WhatsApp</a>` : '<span></span>'}
          <button type="button" class="admin-btn admin-btn-secondary admin-btn-xs" data-open-detail="retail_lead" data-id="${escapeHtml(order.id)}">Ver / Seguimiento</button>
        </div>
      </article>
    `;
  }).join('');

  return `
    <div class="admin-table-wrap">
      <table class="admin-table">
        <thead>
          <tr>
            <th>Fecha y código</th>
            <th>Cliente</th>
            <th>Entrega y formato</th>
            <th>Pedido armado</th>
            <th>Estado</th>
            <th style="text-align:right;">Acciones</th>
          </tr>
        </thead>
        <tbody>${tableRows}</tbody>
      </table>
    </div>
    <div class="admin-cards-list">${mobileCards}</div>
  `;
}

/* ==========================================================================
   PESTAÑA 2: LEADS MAYORISTAS (Comercios registrados en mayorista.html)
   ========================================================================== */
export function renderWholesaleLeadsTab(rows, hasActiveFilters) {
  if (!rows.length) {
    return hasActiveFilters
      ? renderEmptyState('Sin coincidencias', 'No encontramos comercios que coincidan con ese filtro o búsqueda.')
      : renderEmptyState('Todavía no hay comercios registrados', 'Cuando una cafetería, bar o local complete el formulario en la sección Mayorista, aparecerá acá al instante.');
  }

  const tableRows = rows.map((lead) => {
    const fullName = getFullName(lead.first_name, lead.last_name);
    const waUrl = buildWholesaleLeadWaUrl(lead);
    const relTime = formatRelativeTime(lead.created_at);
    const convMeta = CONVERSION_STATE_META[lead.conversion_state];

    return `
      <tr>
        <td>
          <div class="admin-cell-primary">${escapeHtml(formatDateTimeAR(lead.created_at))}</div>
          ${relTime ? `<div class="admin-cell-sub">${escapeHtml(relTime)}</div>` : ''}
          <div class="admin-cell-sub"><span class="admin-code-chip">${escapeHtml(lead.id)}</span></div>
        </td>
        <td>
          <div class="admin-cell-primary">${escapeHtml(lead.business_name)}</div>
          <div class="admin-cell-sub">${escapeHtml(lead.business_type)} · 📍 ${escapeHtml(lead.barrio)}</div>
          ${lead.social_or_address ? `<div class="admin-cell-sub">🔗 ${escapeHtml(lead.social_or_address)}</div>` : ''}
          ${lead.cuit ? `<div class="admin-cell-sub">CUIT: ${escapeHtml(lead.cuit)}</div>` : ''}
        </td>
        <td>
          <div class="admin-cell-primary">${escapeHtml(fullName)}</div>
          <div class="admin-cell-sub">📱 ${escapeHtml(lead.phone)}</div>
          <div class="admin-cell-sub">✉️ ${escapeHtml(lead.email)}</div>
          ${renderOwnerNotePreview(lead.owner_notes)}
        </td>
        <td>
          <div class="admin-badge-stack">
            ${renderBadge(CRM_STATUS_META[lead.crm_status], 'Nuevo')}
            ${renderBadge(convMeta, 'Consultó lista')}
            ${lead.paid_orders_count > 0 ? `<span class="admin-cell-sub">${lead.paid_orders_count} compra(s) · ${escapeHtml(formatARS(lead.total_spent_ars))}</span>` : ''}
          </div>
        </td>
        <td>
          <div class="admin-row-actions">
            ${waUrl ? `<a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer" class="admin-btn admin-btn-whatsapp admin-btn-xs">WhatsApp</a>` : ''}
            <button type="button" class="admin-btn admin-btn-secondary admin-btn-xs" data-open-detail="wholesale_lead" data-id="${escapeHtml(lead.id)}">Ver / Seguimiento</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  const mobileCards = rows.map((lead) => {
    const fullName = getFullName(lead.first_name, lead.last_name);
    const waUrl = buildWholesaleLeadWaUrl(lead);

    return `
      <article class="admin-mobile-card">
        <div class="admin-mobile-card-head">
          <div>
            <div class="admin-cell-primary">${escapeHtml(lead.business_name)}</div>
            <div class="admin-cell-sub">${escapeHtml(lead.business_type)} · ${escapeHtml(lead.barrio)}</div>
          </div>
          ${renderBadge(CRM_STATUS_META[lead.crm_status], 'Nuevo')}
        </div>

        <dl class="admin-mobile-meta">
          <div><dt>Contacto</dt><dd>${escapeHtml(fullName)}</dd></div>
          <div><dt>WhatsApp</dt><dd>${escapeHtml(lead.phone)}</dd></div>
          <div><dt>Email</dt><dd>${escapeHtml(lead.email)}</dd></div>
          <div><dt>Situación</dt><dd>${renderBadge(CONVERSION_STATE_META[lead.conversion_state], 'Consultó lista')}</dd></div>
        </dl>

        <div class="admin-cell-sub">Registrado: ${escapeHtml(formatDateTimeAR(lead.created_at))} · <span class="admin-code-chip">${escapeHtml(lead.id)}</span></div>
        ${renderOwnerNotePreview(lead.owner_notes)}

        <div class="admin-mobile-card-actions">
          ${waUrl ? `<a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer" class="admin-btn admin-btn-whatsapp admin-btn-xs">WhatsApp</a>` : '<span></span>'}
          <button type="button" class="admin-btn admin-btn-secondary admin-btn-xs" data-open-detail="wholesale_lead" data-id="${escapeHtml(lead.id)}">Ver / Seguimiento</button>
        </div>
      </article>
    `;
  }).join('');

  return `
    <div class="admin-table-wrap">
      <table class="admin-table">
        <thead>
          <tr>
            <th>Registro</th>
            <th>Comercio</th>
            <th>Contacto</th>
            <th>Estado comercial</th>
            <th style="text-align:right;">Acciones</th>
          </tr>
        </thead>
        <tbody>${tableRows}</tbody>
      </table>
    </div>
    <div class="admin-cards-list">${mobileCards}</div>
  `;
}

/* ==========================================================================
   PESTAÑA 3: PEDIDOS REALIZADOS (Pagos aprobados minoristas y mayoristas)
   ========================================================================== */
export function renderCompletedOrdersTab(rows, hasActiveFilters) {
  if (!rows.length) {
    return hasActiveFilters
      ? renderEmptyState('Sin coincidencias', 'No encontramos pedidos confirmados con esos filtros.')
      : renderEmptyState('Todavía no hay pedidos confirmados', 'Apenas un cliente pague por Mercado Pago (minorista o mayorista), el pedido verificado aparecerá acá listo para coordinar la entrega.');
  }

  const tableRows = rows.map((order) => {
    const fullName = getFullName(order.customer_name, order.customer_lastname);
    const waUrl = buildCompletedOrderWaUrl(order);
    const isWholesale = order.order_type === 'wholesale';
    const paidDate = order.paid_at || order.created_at;

    return `
      <tr>
        <td>
          <div class="admin-cell-primary">${escapeHtml(formatDateTimeAR(paidDate))}</div>
          <div class="admin-cell-sub"><span class="admin-code-chip">${escapeHtml(order.id)}</span></div>
          <div class="admin-cell-sub" style="margin-top:5px;">
            ${isWholesale ? '<span class="admin-badge tone-info">Mayorista</span>' : '<span class="admin-badge tone-muted">Minorista</span>'}
          </div>
        </td>
        <td>
          <div class="admin-cell-primary">${escapeHtml(fullName)}</div>
          ${order.business_name ? `<div class="admin-cell-sub">🏪 ${escapeHtml(order.business_name)}${order.business_type ? ` (${escapeHtml(order.business_type)})` : ''}</div>` : ''}
          <div class="admin-cell-sub">📱 ${escapeHtml(order.customer_phone)}</div>
          ${order.customer_email ? `<div class="admin-cell-sub">✉️ ${escapeHtml(order.customer_email)}</div>` : ''}
        </td>
        <td>
          <div class="admin-cell-primary">${escapeHtml(summarizeItems(order.items))}</div>
          <div class="admin-cell-sub">${escapeHtml(formatDeliveryLabel(order))} · ${escapeHtml(order.format)}</div>
          ${order.note ? `<div class="admin-cell-sub">Nota cliente: “${escapeHtml(order.note)}”</div>` : ''}
          ${renderOwnerNotePreview(order.owner_notes)}
        </td>
        <td>
          <div class="admin-amount">${escapeHtml(formatARS(order.total_ars))}</div>
          <div class="admin-cell-sub">${order.total_units} tequeños (${order.total_dozens || 0} doc.)</div>
          ${order.mp_payment_id ? `<div class="admin-cell-sub">MP #${escapeHtml(order.mp_payment_id)}</div>` : ''}
        </td>
        <td>
          <div class="admin-badge-stack">
            ${renderBadge(FULFILLMENT_STATUS_META[order.fulfillment_status], 'Por coordinar')}
            ${renderBadge(PAYMENT_STATUS_META.paid)}
          </div>
        </td>
        <td>
          <div class="admin-row-actions">
            ${order.maps_url ? `<a href="${escapeHtml(order.maps_url)}" target="_blank" rel="noopener noreferrer" class="admin-btn admin-btn-ghost admin-btn-xs">📍 Maps</a>` : ''}
            ${waUrl ? `<a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer" class="admin-btn admin-btn-whatsapp admin-btn-xs">Coordinar WA</a>` : ''}
            <button type="button" class="admin-btn admin-btn-secondary admin-btn-xs" data-open-detail="completed_order" data-id="${escapeHtml(order.id)}">Ver / Entrega</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  const mobileCards = rows.map((order) => {
    const fullName = getFullName(order.customer_name, order.customer_lastname);
    const waUrl = buildCompletedOrderWaUrl(order);
    const isWholesale = order.order_type === 'wholesale';

    return `
      <article class="admin-mobile-card">
        <div class="admin-mobile-card-head">
          <div>
            <div class="admin-cell-primary">${escapeHtml(order.business_name || fullName)}</div>
            <div class="admin-cell-sub">
              <span class="admin-code-chip">${escapeHtml(order.id)}</span> · ${isWholesale ? 'Mayorista' : 'Minorista'}
            </div>
          </div>
          ${renderBadge(FULFILLMENT_STATUS_META[order.fulfillment_status], 'Por coordinar')}
        </div>

        <dl class="admin-mobile-meta">
          <div><dt>Cliente</dt><dd>${escapeHtml(fullName)}</dd></div>
          <div><dt>Total pago</dt><dd>${escapeHtml(formatARS(order.total_ars))}</dd></div>
          <div><dt>Entrega</dt><dd>${escapeHtml(formatDeliveryLabel(order))}</dd></div>
          <div><dt>Fecha pago</dt><dd>${escapeHtml(formatDateTimeAR(order.paid_at || order.created_at))}</dd></div>
        </dl>

        <div class="admin-cell-sub"><strong>Detalle:</strong> ${escapeHtml(summarizeItems(order.items))}</div>
        ${renderOwnerNotePreview(order.owner_notes)}

        <div class="admin-mobile-card-actions">
          ${waUrl ? `<a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer" class="admin-btn admin-btn-whatsapp admin-btn-xs">Coordinar WA</a>` : '<span></span>'}
          <button type="button" class="admin-btn admin-btn-secondary admin-btn-xs" data-open-detail="completed_order" data-id="${escapeHtml(order.id)}">Ver / Entrega</button>
        </div>
      </article>
    `;
  }).join('');

  return `
    <div class="admin-table-wrap">
      <table class="admin-table">
        <thead>
          <tr>
            <th>Pago y tipo</th>
            <th>Cliente / Comercio</th>
            <th>Pedido y entrega</th>
            <th>Total cobrado</th>
            <th>Entrega</th>
            <th style="text-align:right;">Acciones</th>
          </tr>
        </thead>
        <tbody>${tableRows}</tbody>
      </table>
    </div>
    <div class="admin-cards-list">${mobileCards}</div>
  `;
}

/* ==========================================================================
   MODAL DE DETALLE COMPLETO
   ========================================================================== */
export function renderDetailModalBody(kind, record) {
  if (kind === 'wholesale_lead') {
    const fullName = getFullName(record.first_name, record.last_name);
    return `
      <div class="admin-detail-grid">
        <div class="admin-detail-item"><span>Código</span><strong>${escapeHtml(record.id)}</strong></div>
        <div class="admin-detail-item"><span>Fecha de registro</span><strong>${escapeHtml(formatDateTimeAR(record.created_at))}</strong></div>
        <div class="admin-detail-item"><span>Comercio</span><strong>${escapeHtml(record.business_name)}</strong></div>
        <div class="admin-detail-item"><span>Rubro</span><strong>${escapeHtml(record.business_type)}</strong></div>
        <div class="admin-detail-item"><span>Persona de contacto</span><strong>${escapeHtml(fullName)}</strong></div>
        <div class="admin-detail-item"><span>Localidad / Zona</span><strong>${escapeHtml(record.barrio)}</strong></div>
        <div class="admin-detail-item"><span>WhatsApp</span><strong>${escapeHtml(record.phone)}</strong></div>
        <div class="admin-detail-item"><span>Email</span><strong>${escapeHtml(record.email)}</strong></div>
        <div class="admin-detail-item"><span>CUIT / CUIL</span><strong>${escapeHtml(record.cuit || 'No informado')}</strong></div>
        <div class="admin-detail-item"><span>Instagram / Dirección</span><strong>${escapeHtml(record.social_or_address || 'No informado')}</strong></div>
        <div class="admin-detail-item"><span>Situación comercial</span><strong>${renderBadge(CONVERSION_STATE_META[record.conversion_state], 'Consultó lista')}</strong></div>
        <div class="admin-detail-item"><span>Compras confirmadas</span><strong>${record.paid_orders_count} pedido(s) · ${escapeHtml(formatARS(record.total_spent_ars))}</strong></div>
      </div>
    `;
  }

  const fullName = getFullName(record.customer_name, record.customer_lastname);
  const isCompleted = kind === 'completed_order';
  const itemsHtml = (record.items || [])
    .map((item) => {
      const fl =
        item.flavors_label && Number(item.dozens || 0) > 1
          ? ` · ${escapeHtml(item.flavors_label)}`
          : '';
      return `
        <li>
          <span><strong>${item.qty} × ${escapeHtml(item.name)}</strong> ${item.weight ? `(${escapeHtml(item.weight)}${fl})` : ''}</span>
          <strong>${escapeHtml(formatARS(item.subtotal))}</strong>
        </li>
      `;
    })
    .join('');

  return `
    <div class="admin-detail-grid">
      <div class="admin-detail-item"><span>Código de pedido</span><strong>${escapeHtml(record.id)}</strong></div>
      <div class="admin-detail-item"><span>${isCompleted ? 'Fecha de pago' : 'Fecha de inicio'}</span><strong>${escapeHtml(formatDateTimeAR(isCompleted ? (record.paid_at || record.created_at) : record.created_at))}</strong></div>
      <div class="admin-detail-item"><span>Cliente</span><strong>${escapeHtml(fullName)}</strong></div>
      <div class="admin-detail-item"><span>WhatsApp</span><strong>${escapeHtml(record.customer_phone)}</strong></div>
      ${record.business_name ? `<div class="admin-detail-item"><span>Comercio</span><strong>${escapeHtml(record.business_name)}${record.business_type ? ` (${escapeHtml(record.business_type)})` : ''}</strong></div>` : ''}
      ${record.customer_email ? `<div class="admin-detail-item"><span>Email</span><strong>${escapeHtml(record.customer_email)}</strong></div>` : ''}
      ${record.business_cuit ? `<div class="admin-detail-item"><span>CUIT / CUIL</span><strong>${escapeHtml(record.business_cuit)}</strong></div>` : ''}
      ${record.business_social ? `<div class="admin-detail-item"><span>Instagram / Dirección</span><strong>${escapeHtml(record.business_social)}</strong></div>` : ''}
      <div class="admin-detail-item"><span>Modalidad de entrega</span><strong>${escapeHtml(formatDeliveryLabel(record))}${record.delivery_lot ? ` · ${escapeHtml(record.delivery_lot)}` : ''}</strong></div>
      ${record.maps_url ? `<div class="admin-detail-item"><span>Ubicación GPS</span><strong><a href="${escapeHtml(record.maps_url)}" target="_blank" rel="noopener noreferrer" style="color:var(--terracotta);text-decoration:underline;">📍 Abrir pin en Google Maps</a></strong></div>` : ''}
      <div class="admin-detail-item"><span>Formato</span><strong>${escapeHtml(record.format || '—')}</strong></div>
      <div class="admin-detail-item"><span>Estado del pago</span><strong>${renderBadge(PAYMENT_STATUS_META[record.status], record.status)}</strong></div>
      ${record.mp_payment_id ? `<div class="admin-detail-item"><span>Operación Mercado Pago</span><strong>#${escapeHtml(record.mp_payment_id)}</strong></div>` : ''}
      ${record.note ? `<div class="admin-detail-item" style="grid-column: 1 / -1;"><span>Nota del cliente</span><strong>${escapeHtml(record.note)}</strong></div>` : ''}
    </div>

    <div class="admin-detail-items-box">
      <h3>Detalle de productos (${record.total_dozens || 0} doc. · ${record.total_units || 0} tequeños)</h3>
      <ul class="admin-detail-items-list">${itemsHtml || '<li><span>Sin ítems</span><strong>—</strong></li>'}</ul>
      <div class="admin-detail-total" style="font-size:0.92rem;font-weight:600;border-bottom:1px solid rgba(90,28,10,0.08);padding-bottom:6px;margin-bottom:6px;">
        <span>Envío (${escapeHtml(record.shipping_ring || 'Retiro')})</span>
        <span>${Number(record.shipping_ars || 0) > 0 ? escapeHtml(formatARS(record.shipping_ars)) : 'GRATIS'}</span>
      </div>
      <div class="admin-detail-total">
        <span>Total cobrado</span>
        <span>${escapeHtml(formatARS(record.total_ars))}</span>
      </div>
    </div>
  `;
}

/* ==========================================================================
   PESTAÑA 4: STOCK PRIVADO, PRECIOS BASE Y PAUSA DE TIENDA
   ========================================================================== */
const FALLBACK_DERIVED_PACKS = [
  { id: 'combo-juntada-24', name: 'Combo Juntada', weight: '2 docenas', dozens: 2, ratio: 11500 / 12250, isWholesale: false },
  { id: 'combo-freezer-36', name: 'Combo Freezer', weight: '3 docenas', dozens: 3, ratio: 11000 / 12250, isWholesale: false },
  { id: 'combo-evento-48', name: 'Combo Evento / Cumple', weight: '4 docenas', dozens: 4, ratio: 10500 / 12250, isWholesale: false },
  { id: 'mayorista-10doc', name: 'Caja Comercio / Bar & Cancha', weight: '10 docenas', dozens: 10, ratio: 7200 / 12250, isWholesale: true },
  { id: 'mayorista-20doc', name: 'Caja Alto Volumen', weight: '20 docenas', dozens: 20, ratio: 6600 / 12250, isWholesale: true },
  { id: 'mayorista-30doc', name: 'Caja Eventos / Distribuidor', weight: '30 docenas', dozens: 30, ratio: 6300 / 12250, isWholesale: true }
];

function roundPriceToHundred(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 100;
  return Math.max(100, Math.round(num / 100) * 100);
}

function formatDiscountBadge(ratio) {
  const pct = Math.round((1 - Number(ratio || 1)) * 1000) / 10;
  if (pct <= 0) return 'Base';
  return `−${pct.toLocaleString('es-AR', { maximumFractionDigits: 1 })}%`;
}

export function renderPricingPreviewMarkup(queso12, jyq12, pricingMeta = null, savedBase = null) {
  const q = Number(queso12);
  const j = Number(jyq12);
  const valid = Number.isFinite(q) && q >= 1000 && Number.isFinite(j) && j >= 1000;

  if (!valid) {
    return `
      <div class="admin-pricing-invalid-note">
        Ingresá valores válidos (desde $1.000) en ambos packs de 1 docena para calcular la conversión automática.
      </div>
    `;
  }

  const avg = (q + j) / 2;
  const savedAvg =
    savedBase && Number.isFinite(savedBase.queso12) && Number.isFinite(savedBase.jyq12)
      ? (savedBase.queso12 + savedBase.jyq12) / 2
      : avg;

  const retailSource =
    pricingMeta?.retailPacks?.filter((p) => Number(p.dozens || 0) > 1 && p.ratio) ||
    FALLBACK_DERIVED_PACKS.filter((p) => !p.isWholesale);

  const wholesaleSource =
    pricingMeta?.wholesalePacks?.filter((p) => p.ratio) ||
    FALLBACK_DERIVED_PACKS.filter((p) => p.isWholesale);

  const renderDerivedRow = (pack) => {
    const perDozen = roundPriceToHundred(avg * pack.ratio);
    const total = perDozen * pack.dozens;
    const savedPerDozen = roundPriceToHundred(savedAvg * pack.ratio);
    const savedTotal = savedPerDozen * pack.dozens;
    const changed = total !== savedTotal;

    return `
      <div class="admin-pricing-derived-row ${changed ? 'is-changed' : ''}">
        <div class="admin-pricing-derived-info">
          <div class="admin-cell-primary">
            ${escapeHtml(pack.name)}
            <span class="admin-badge tone-info">${escapeHtml(formatDiscountBadge(pack.ratio))}</span>
          </div>
          <div class="admin-cell-sub">${escapeHtml(pack.weight)} · ${escapeHtml(formatARS(perDozen))} c/doc.</div>
        </div>
        <div class="admin-pricing-derived-price">
          ${changed ? `<span class="admin-pricing-old">${escapeHtml(formatARS(savedTotal))}</span>` : ''}
          <strong>${escapeHtml(formatARS(total))}</strong>
        </div>
      </div>
    `;
  };

  const retailRows = retailSource.map(renderDerivedRow).join('');
  const wholesaleRows = wholesaleSource.map(renderDerivedRow).join('');
  const saucePrice = pricingMeta?.saucesPrice ?? 1500;

  return `
    <div class="admin-stock-group-label" style="margin-top:16px;">
      Conversión automática · Combos minoristas (solo lectura)
    </div>
    <div class="admin-pricing-derived-list">${retailRows}</div>

    <details class="admin-pricing-wholesale-details">
      <summary>Ver conversión en cajas mayoristas (10, 20 y 30 doc.) y dips</summary>
      <div class="admin-pricing-derived-list" style="margin-top:10px;">${wholesaleRows}</div>
      <div class="admin-pricing-fixed-note">
        Dips adicionales (potecitos de 90 g: Cheddar, Morrón y Apio): <strong>${escapeHtml(formatARS(saucePrice))} c/u</strong> (precio fijo).
      </div>
    </details>
  `;
}

export function renderInventoryTab(inventory, storeSettings, pricing = null) {
  const inv = inventory || {};
  const settings = storeSettings || {
    store_paused: false,
    pause_message: 'Estamos reponiendo stock y coordinando entregas. ¡Volvemos muy pronto!',
    price_queso_12: 11500,
    price_jyq_12: 13000
  };

  const baseQueso = Number(pricing?.basePrices?.queso12 ?? settings.price_queso_12 ?? 11500);
  const baseJyq = Number(pricing?.basePrices?.jyq12 ?? settings.price_jyq_12 ?? 13000);
  const baseAvg = (baseQueso + baseJyq) / 2;

  const skuOrder = [
    'dozens_queso',
    'dozens_jyq',
    'salsa-cheddar',
    'salsa-morron',
    'salsa-apio'
  ];

  const rowsList = skuOrder
    .map((sku) => inv[sku])
    .filter(Boolean);

  const quesoDozens = inv.dozens_queso?.stock ?? 0;
  const jyqDozens = inv.dozens_jyq?.stock ?? 0;
  const totalDozens = quesoDozens + jyqDozens;
  const totalUnits = totalDozens * 12;

  const renderStockRow = (item) => {
    const qty = Number(item.stock || 0);
    const tone =
      qty === 0 ? 'tone-danger' : qty <= (item.lowThreshold || 3) ? 'tone-warning' : 'tone-success';
    const statusLabel = qty === 0 ? 'Sin stock' : qty <= (item.lowThreshold || 3) ? 'Stock bajo' : 'Disponible';
    return `
      <div class="admin-stock-row" data-stock-sku="${escapeHtml(item.sku)}">
        <div class="admin-stock-info">
          <div class="admin-cell-primary">${escapeHtml(item.label)}</div>
          <div class="admin-stock-meta-line">
            <span class="admin-badge ${tone}">${statusLabel}</span>
            <span class="admin-cell-sub">Unidad: ${escapeHtml(item.unit || 'unidades')}</span>
          </div>
        </div>
        <div class="admin-stock-controls">
          <button type="button" class="admin-stock-step" data-stock-delta="-1" data-sku="${escapeHtml(item.sku)}" aria-label="Restar 1">−1</button>
          <input type="number" class="admin-stock-input" data-stock-input="${escapeHtml(item.sku)}" min="0" max="9999" step="1" value="${qty}" aria-label="Stock de ${escapeHtml(item.label)}">
          <button type="button" class="admin-stock-step" data-stock-delta="1" data-sku="${escapeHtml(item.sku)}" aria-label="Sumar 1">+1</button>
          <button type="button" class="admin-stock-step is-bulk" data-stock-delta="5" data-sku="${escapeHtml(item.sku)}" aria-label="Sumar 5">+5</button>
          <button type="button" class="admin-stock-step is-bulk" data-stock-delta="10" data-sku="${escapeHtml(item.sku)}" aria-label="Sumar 10">+10</button>
        </div>
      </div>
    `;
  };

  const tequenosRows = rowsList.filter((i) => i.category === 'tequenos').map(renderStockRow).join('');
  const sauceRows = rowsList.filter((i) => i.category === 'sauce').map(renderStockRow).join('');

  return `
    <div class="admin-stock-layout">
      <section class="admin-stock-card">
        <div class="admin-stock-card-head">
          <div>
            <h3>Stock en freezer y cocina</h3>
            <p>Solo visible en este panel. Los pagos aprobados de Mercado Pago descuentan automáticamente.</p>
          </div>
          <div class="admin-stock-summary-pill">
            <strong>${totalDozens} doc.</strong>
            <span>(${totalUnits} tequeños)</span>
          </div>
        </div>

        <form id="adminStockForm">
          <div class="admin-stock-group-label">Tequeños congelados (en docenas)</div>
          <div class="admin-stock-list">${tequenosRows}</div>

          <div class="admin-stock-group-label" style="margin-top:18px;">Dips adicionales (potecitos de 90 g)</div>
          <div class="admin-stock-list">${sauceRows}</div>

          <div class="admin-stock-actions">
            <button type="button" class="admin-btn admin-btn-danger-ghost" id="zeroAllStockBtn">Poner todo en 0</button>
            <button type="submit" class="btn btn-primary btn-sm" id="saveStockBtn">Guardar stock</button>
          </div>
        </form>
      </section>

      <section class="admin-stock-card">
        <div class="admin-stock-card-head">
          <div>
            <h3>Estado de la tienda</h3>
            <p>Si pausás la tienda, se bloquean nuevos pedidos y se muestra tu aviso en <code>pedir.html</code> sin sacar la web ni el link de Instagram.</p>
          </div>
          <span class="admin-badge ${settings.store_paused ? 'tone-danger' : 'tone-success'}">
            ${settings.store_paused ? '⏸️ Pausada' : '✓ Abierta'}
          </span>
        </div>

        <form id="adminStoreSettingsForm" class="admin-settings-form">
          <label class="admin-switch-row" for="storePausedToggle">
            <div>
              <strong>Pausar tienda temporalmente</strong>
              <span>Evita que entren compras nuevas mientras resolvés stock o logística.</span>
            </div>
            <input type="checkbox" id="storePausedToggle" class="admin-switch-input" ${settings.store_paused ? 'checked' : ''}>
          </label>

          <div class="admin-field">
            <label for="storePauseMessage">Mensaje visible para los clientes cuando está pausada</label>
            <textarea id="storePauseMessage" rows="3" maxlength="220">${escapeHtml(settings.pause_message)}</textarea>
          </div>

          <div class="admin-stock-actions" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-primary btn-sm" id="saveStoreSettingsBtn">Guardar estado</button>
          </div>
        </form>
      </section>

      <section class="admin-stock-card admin-pricing-card">
        <div class="admin-stock-card-head">
          <div>
            <h3>Precios de la tienda</h3>
            <p>Solo se editan los precios de <strong>1 docena de Queso</strong> y <strong>1 docena de Jamón y Queso</strong>. Los combos y packs mayores se actualizan solos manteniendo los porcentajes vigentes.</p>
          </div>
          <div class="admin-stock-summary-pill">
            <strong id="adminPricingAvgLabel">${escapeHtml(formatARS(Math.round(baseAvg)))}</strong>
            <span>Promedio base / doc.</span>
          </div>
        </div>

        <form id="adminPricingForm" novalidate>
          <div class="admin-pricing-inputs-grid">
            <div class="admin-pricing-base-box">
              <div class="admin-pricing-base-head">
                <span class="admin-pricing-pack-tag">1 docena · 12 tequeños</span>
                <h4>Pack Clásicos de Queso</h4>
              </div>
              <div class="admin-pricing-input-row">
                <label class="admin-currency-input" for="priceQueso12Input">
                  <span>$</span>
                  <input
                    type="number"
                    id="priceQueso12Input"
                    data-price-base="queso12"
                    min="1000"
                    max="500000"
                    step="100"
                    value="${baseQueso}"
                    required
                    aria-label="Precio de 1 docena de Clásicos de Queso"
                  >
                </label>
                <div class="admin-pricing-steppers">
                  <button type="button" class="admin-stock-step" data-price-delta="-500" data-price-target="queso12" aria-label="Restar 500 pesos a Queso">−500</button>
                  <button type="button" class="admin-stock-step is-bulk" data-price-delta="500" data-price-target="queso12" aria-label="Sumar 500 pesos a Queso">+500</button>
                  <button type="button" class="admin-stock-step is-bulk" data-price-delta="1000" data-price-target="queso12" aria-label="Sumar 1000 pesos a Queso">+1000</button>
                </div>
              </div>
            </div>

            <div class="admin-pricing-base-box">
              <div class="admin-pricing-base-head">
                <div class="admin-pricing-badges-row">
                  <span class="admin-pricing-pack-tag">1 docena · 12 tequeños</span>
                  <span class="admin-badge tone-danger">Favorito</span>
                </div>
                <h4>Pack Jamón y Queso</h4>
              </div>
              <div class="admin-pricing-input-row">
                <label class="admin-currency-input" for="priceJyq12Input">
                  <span>$</span>
                  <input
                    type="number"
                    id="priceJyq12Input"
                    data-price-base="jyq12"
                    min="1000"
                    max="500000"
                    step="100"
                    value="${baseJyq}"
                    required
                    aria-label="Precio de 1 docena de Jamón y Queso"
                  >
                </label>
                <div class="admin-pricing-steppers">
                  <button type="button" class="admin-stock-step" data-price-delta="-500" data-price-target="jyq12" aria-label="Restar 500 pesos a Jamón y Queso">−500</button>
                  <button type="button" class="admin-stock-step is-bulk" data-price-delta="500" data-price-target="jyq12" aria-label="Sumar 500 pesos a Jamón y Queso">+500</button>
                  <button type="button" class="admin-stock-step is-bulk" data-price-delta="1000" data-price-target="jyq12" aria-label="Sumar 1000 pesos a Jamón y Queso">+1000</button>
                </div>
              </div>
            </div>
          </div>

          <div id="adminPricingPreview">
            ${renderPricingPreviewMarkup(baseQueso, baseJyq, pricing, { queso12: baseQueso, jyq12: baseJyq })}
          </div>

          <div class="admin-stock-actions">
            <button type="button" class="admin-btn admin-btn-ghost" id="resetPricesBtn" disabled>Descartar cambios</button>
            <button type="submit" class="btn btn-primary btn-sm" id="savePricesBtn">Guardar precios</button>
          </div>
        </form>
      </section>
    </div>
  `;
}
