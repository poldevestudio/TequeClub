/**
 * ============================================================================
 * TEQUECLUB · VERIFICACIÓN POST-CHECKOUT (gracias.html)
 * ============================================================================
 */
(function initGraciasPage() {
  const params = new URLSearchParams(window.location.search);
  const orderId = params.get('order') || '';
  const token = params.get('token') || '';
  const hint = params.get('hint') || '';
  const isSimRequested = params.get('sim') === '1';

  const iconWrap = document.getElementById('statusIconWrap');
  const kickerEl = document.getElementById('statusKicker');
  const titleEl = document.getElementById('statusTitle');
  const msgEl = document.getElementById('statusMessage');
  const receiptBox = document.getElementById('receiptBox');
  const receiptOrderId = document.getElementById('receiptOrderId');
  const receiptStatusPill = document.getElementById('receiptStatusPill');
  const receiptItems = document.getElementById('receiptItems');
  const receiptMeta = document.getElementById('receiptMeta');
  const receiptSubtotal = document.getElementById('receiptSubtotal');
  const receiptShippingLabel = document.getElementById('receiptShippingLabel');
  const receiptShipping = document.getElementById('receiptShipping');
  const receiptTotal = document.getElementById('receiptTotal');
  const waBtn = document.getElementById('verifiedWhatsappBtn');
  const recheckBtn = document.getElementById('recheckBtn');
  const backToShopBtn = document.getElementById('backToShopBtn');
  const backupNote = document.getElementById('backupNote');
  const simBanner = document.getElementById('simBanner');

  let pollAttempts = 0;
  let pollTimerId = null;
  const MAX_AUTO_POLLS = 14;

  function formatARS(amount) {
    return '$' + Number(amount || 0).toLocaleString('es-AR');
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = String(text || '');
    return div.innerHTML;
  }

  function setStatusIcon(state) {
    iconWrap.className = `status-icon-wrap is-${state}`;
    if (state === 'loading') {
      iconWrap.innerHTML = '<span class="status-spinner"></span>';
    } else if (state === 'paid') {
      iconWrap.innerHTML = '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';
    } else if (state === 'pending') {
      iconWrap.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>';
    } else {
      iconWrap.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
    }
  }

  function renderReceipt(order) {
    receiptBox.hidden = false;
    receiptOrderId.textContent = `#${order.id}`;
    if (receiptSubtotal) receiptSubtotal.textContent = formatARS(order.subtotalArs ?? order.totalArs);
    if (receiptShippingLabel) {
      receiptShippingLabel.textContent =
        order.deliveryMode === 'retiro'
          ? 'Retiro en Matheu'
          : `Envío (${order.shippingRing || order.barrio || 'Zona'})`;
    }
    if (receiptShipping) {
      const fee = Number(order.shippingArs || 0);
      receiptShipping.textContent = fee > 0 ? formatARS(fee) : 'GRATIS';
      receiptShipping.classList.toggle('is-free-val', fee === 0);
    }
    receiptTotal.textContent = formatARS(order.totalArs);

    const statusLabels = {
      paid: { text: 'Pago verificado ✓', cls: 'is-paid' },
      pending: { text: 'Esperando pago', cls: 'is-pending' },
      pending_payment: { text: 'Acreditación en proceso', cls: 'is-pending' },
      rejected: { text: 'No completado', cls: 'is-rejected' }
    };
    const badge = statusLabels[order.status] || statusLabels.pending;
    receiptStatusPill.textContent = badge.text;
    receiptStatusPill.className = `receipt-pill ${badge.cls}`;

    receiptItems.innerHTML = (order.items || [])
      .map((item) => {
        const flavorBadge =
          item.flavors_label && Number(item.dozens || 0) > 1
            ? ` · ${escapeHtml(item.flavors_label)}`
            : '';
        return `
      <li>
        <span><strong>${Number(item.qty)} × ${escapeHtml(item.name)}</strong> (${escapeHtml(item.weight)}${flavorBadge})</span>
        <strong>${formatARS(item.subtotal)}</strong>
      </li>
    `;
      })
      .join('');

    const deliverySummary =
      order.deliveryMode === 'envio'
        ? `${order.deliveryAddress || order.barrio}${order.deliveryLot ? ` · ${order.deliveryLot}` : ''} (${order.shippingRing || ''}${order.shippingDistanceKm ? ` · ${order.shippingDistanceKm} km` : ''})`
        : 'Retiro en Matheu (sin cargo)';

    const metaRows = [
      `<span><strong>Contacto:</strong> ${escapeHtml(order.customerName)}</span>`,
      order.businessName
        ? `<span><strong>Comercio:</strong> ${escapeHtml(order.businessName)}${order.businessType ? ` (${escapeHtml(order.businessType)})` : ''}</span>`
        : null,
      `<span><strong>Presentación:</strong> ${escapeHtml(order.format)}</span>`,
      `<span><strong>Entrega:</strong> ${escapeHtml(deliverySummary)}</span>`
    ].filter(Boolean);

    if (order.mpPaymentId) {
      metaRows.push(`<span><strong>Operación Mercado Pago:</strong> #${escapeHtml(order.mpPaymentId)}</span>`);
    }
    if (order.note) {
      metaRows.push(`<span><strong>Nota:</strong> ${escapeHtml(order.note)}</span>`);
    }
    receiptMeta.innerHTML = metaRows.join('');

    if (backToShopBtn) {
      backToShopBtn.href = order.orderType === 'wholesale' ? 'mayorista.html' : 'pedir.html';
    }
  }

  function renderOrderState(order) {
    renderReceipt(order);

    waBtn.hidden = true;
    recheckBtn.hidden = true;
    backToShopBtn.hidden = true;
    backupNote.hidden = true;

    if (order.status === 'paid') {
      stopPolling();
      try {
        const trackedKey = `tc_ga_purchase_${order.id}`;
        if (typeof window.gtag === 'function' && !sessionStorage.getItem(trackedKey)) {
          sessionStorage.setItem(trackedKey, '1');
          window.gtag('event', 'purchase', {
            transaction_id: order.id,
            currency: 'ARS',
            value: Number(order.totalArs || 0),
            shipping: Number(order.shippingArs || 0),
            items: (order.items || []).map((it) => ({
              item_id: it.id || it.name,
              item_name: it.name,
              price: Number(it.unit_price || 0),
              quantity: Number(it.qty || 1)
            }))
          });
        }
      } catch {
        // Ignorar si sessionStorage no está disponible
      }
      setStatusIcon('paid');
      kickerEl.textContent = 'Pago acreditado con éxito';
      titleEl.textContent = '¡Gracias por tu pedido! Ya podés coordinar la entrega';
      msgEl.textContent =
        'Confirmamos tu pago en Mercado Pago. Tocá el botón de abajo para mandarnos tu código verificado y tu ubicación por WhatsApp y coordinar la entrega en moto.';
      if (order.whatsappUrl) {
        waBtn.href = order.whatsappUrl;
        waBtn.hidden = false;
      }
      backupNote.hidden = false;
      return;
    }

    if (order.status === 'rejected') {
      stopPolling();
      setStatusIcon('rejected');
      kickerEl.textContent = 'Pago no completado';
      titleEl.textContent = 'No pudimos acreditar tu pago';
      msgEl.textContent =
        'El intento en Mercado Pago fue rechazado o cancelado, así que no se generó ningún cargo. Podés volver a la tienda e intentar nuevamente.';
      backToShopBtn.hidden = false;
      return;
    }

    setStatusIcon(pollAttempts < MAX_AUTO_POLLS && !isSimRequested ? 'loading' : 'pending');
    kickerEl.textContent = order.status === 'pending_payment' ? 'Pago en proceso' : 'Aguardando confirmación';
    titleEl.textContent =
      hint === 'failure'
        ? 'El pago quedó sin finalizar'
        : 'Todavía estamos esperando la confirmación de Mercado Pago';
    msgEl.textContent =
      order.status === 'pending_payment'
        ? 'Tu pago está siendo procesado por Mercado Pago. Apenas se acredite, se desbloquea el botón de WhatsApp automáticamente.'
        : 'Apenas Mercado Pago nos confirme el pago aprobado, se habilita el botón de WhatsApp con tu código de pedido.';

    recheckBtn.hidden = false;
    backToShopBtn.hidden = false;
  }

  function renderError(text) {
    stopPolling();
    setStatusIcon('rejected');
    kickerEl.textContent = 'Enlace inválido';
    titleEl.textContent = 'No encontramos ese pedido';
    msgEl.textContent = text;
    backToShopBtn.hidden = false;
  }

  function stopPolling() {
    if (pollTimerId) {
      clearTimeout(pollTimerId);
      pollTimerId = null;
    }
  }

  async function checkOrderStatus(scheduleNext = true) {
    if (!orderId || !token) {
      renderError('Falta el código de verificación del pedido. Volvé a la tienda para armar un pedido nuevo.');
      return;
    }

    try {
      const res = await fetch(
        `/api/order-status?id=${encodeURIComponent(orderId)}&token=${encodeURIComponent(token)}`,
        { cache: 'no-store' }
      );
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        renderError(data.error || 'No pudimos validar este pedido.');
        return;
      }

      renderOrderState(data);

      if (scheduleNext && data.status !== 'paid' && data.status !== 'rejected' && !isSimRequested) {
        pollAttempts++;
        if (pollAttempts < MAX_AUTO_POLLS) {
          const delay = Math.min(5000, 1800 + pollAttempts * 450);
          pollTimerId = setTimeout(() => checkOrderStatus(true), delay);
        } else {
          setStatusIcon('pending');
        }
      }
    } catch {
      renderError('No pudimos conectarnos con el servidor para verificar tu pago. Probá recargar en unos segundos.');
      recheckBtn.hidden = false;
    }
  }

  async function initLocalSimBannerIfAllowed() {
    if (!isSimRequested || !simBanner) return;
    try {
      const res = await fetch('/api/catalog', { cache: 'no-store' });
      const data = await res.json();
      if (data.paymentMode === 'local_simulation') {
        simBanner.hidden = false;
        simBanner.addEventListener('click', async (e) => {
          const btn = e.target.closest('[data-sim]');
          if (!btn) return;
          btn.disabled = true;
          try {
            await fetch('/__local/simulate-payment', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ orderId, token, outcome: btn.dataset.sim })
            });
            await checkOrderStatus(false);
          } finally {
            btn.disabled = false;
          }
        });
      }
    } catch {
      // Silencio seguro
    }
  }

  if (recheckBtn) {
    recheckBtn.addEventListener('click', () => {
      pollAttempts = 0;
      setStatusIcon('loading');
      checkOrderStatus(true);
    });
  }

  initLocalSimBannerIfAllowed();
  checkOrderStatus(true);
})();
