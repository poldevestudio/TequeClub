/**
 * ============================================================================
 * TEQUECLUB · PORTAL MAYORISTA (+10 DOCENAS) — mayorista.html
 * ============================================================================
 * Los precios y el carrito mayorista se desbloquean tras registrar el comercio
 * vía POST /api/wholesale-access. Envío gratis a partir de 10 docenas.
 */
(function initWholesalePortal() {
  const SESSION_KEY = 'tequeclub_wholesale_session_v1';

  const state = {
    leadId: null,
    wholesaleToken: null,
    business: null,
    packs: [],
    shippingConfig: null,
    quantities: {},
    deliveryMode: 'envio',
    format: 'Congelados listos para cocinar',
    note: '',
    shippingQuote: null
  };

  let wShippingWidget = null;

  const gateCard = document.getElementById('wholesaleGateCard');
  const gateForm = document.getElementById('wholesaleGateForm');
  const gateFeedback = document.getElementById('gateFeedback');
  const unlockBtn = document.getElementById('unlockWholesaleBtn');
  const unlockLabel = document.getElementById('unlockWholesaleLabel');
  const waitlistDoneCard = document.getElementById('wholesaleWaitlistDone');
  const waitlistDoneMessage = document.getElementById('waitlistDoneMessage');
  const waitlistDoneMeta = document.getElementById('waitlistDoneMeta');

  const verifiedBar = document.getElementById('verifiedBusinessBar');
  const verifiedTitle = document.getElementById('verifiedBusinessTitle');
  const verifiedMeta = document.getElementById('verifiedBusinessMeta');
  const editBusinessBtn = document.getElementById('editBusinessBtn');

  const storeSection = document.getElementById('wholesaleStore');
  const packsGrid = document.getElementById('wholesalePacksGrid');
  const emptyState = document.getElementById('wOrderEmptyState');
  const itemsList = document.getElementById('wOrderItemsList');
  const yieldTag = document.getElementById('wOrderYieldTag');
  const subtotalEl = document.getElementById('wOrderSubtotalPrice');
  const shippingLabelEl = document.getElementById('wOrderShippingLabel');
  const shippingValueEl = document.getElementById('wOrderShippingPrice');
  const totalPriceEl = document.getElementById('wOrderTotalPrice');
  const orderFeedback = document.getElementById('wOrderFeedback');
  const checkoutBtn = document.getElementById('wCheckoutBtn');
  const checkoutBtnLabel = document.getElementById('wCheckoutBtnLabel');
  const clearBtn = document.getElementById('wClearOrderBtn');
  const noteInput = document.getElementById('wOrderNote');
  const shippingBlock = document.getElementById('wShippingMapBlock');

  function formatARS(amount) {
    return '$' + Number(amount || 0).toLocaleString('es-AR');
  }

  function getTotalDozens() {
    return state.packs.reduce(
      (acc, p) => acc + (state.quantities[p.id] || 0) * Number(p.dozens || 5),
      0
    );
  }

  function showGateError(msg) {
    if (!gateFeedback) return;
    if (!msg) {
      gateFeedback.hidden = true;
      gateFeedback.textContent = '';
      return;
    }
    gateFeedback.textContent = msg;
    gateFeedback.hidden = false;
  }

  function showOrderError(msg) {
    if (!orderFeedback) return;
    if (!msg) {
      orderFeedback.hidden = true;
      orderFeedback.textContent = '';
      return;
    }
    orderFeedback.textContent = msg;
    orderFeedback.hidden = false;
  }

  function saveSession() {
    try {
      sessionStorage.setItem(
        SESSION_KEY,
        JSON.stringify({
          leadId: state.leadId,
          wholesaleToken: state.wholesaleToken,
          business: state.business,
          packs: state.packs,
          shippingConfig: state.shippingConfig
        })
      );
    } catch {
      // Ignorar
    }
  }

  function revealWaitlistConfirmation({ leadId, business, message }) {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // Ignorar
    }
    if (gateCard) gateCard.hidden = true;
    if (verifiedBar) verifiedBar.hidden = true;
    if (storeSection) storeSection.hidden = true;
    if (waitlistDoneCard) waitlistDoneCard.hidden = false;
    if (waitlistDoneMessage && message) {
      waitlistDoneMessage.textContent = message;
    }
    if (waitlistDoneMeta && business) {
      waitlistDoneMeta.textContent = `Registro ${leadId || ''} · ${business.businessName} (${business.barrio})`;
    }
    waitlistDoneCard?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function restoreSessionIfPresent() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return false;
      const saved = JSON.parse(raw);
      if (saved?.waitlistMode) {
        revealWaitlistConfirmation(saved);
        return true;
      }
      if (!saved?.leadId || !saved?.wholesaleToken || !Array.isArray(saved?.packs) || saved.packs.length === 0) {
        return false;
      }
      // Si el portal está en modo lista de espera, no reabrir precios cacheados de sesiones viejas
      if (waitlistDoneCard) {
        sessionStorage.removeItem(SESSION_KEY);
        return false;
      }
      state.leadId = saved.leadId;
      state.wholesaleToken = saved.wholesaleToken;
      state.business = saved.business;
      state.packs = saved.packs;
      state.shippingConfig = saved.shippingConfig || null;
      prefillFormFromBusiness(saved.business);
      revealUnlockedStore(false);
      return true;
    } catch {
      return false;
    }
  }

  function prefillFormFromBusiness(b) {
    if (!b || !gateForm) return;
    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el && val !== undefined) el.value = val;
    };
    setVal('wFirstName', b.firstName || '');
    setVal('wLastName', b.lastName || '');
    setVal('wBusinessName', b.businessName || '');
    setVal('wBusinessType', b.businessType || '');
    setVal('wPhone', b.phone || '');
    setVal('wEmail', b.email || '');
    setVal('wBarrio', b.barrio || '');
    setVal('wCuit', b.cuit || '');
    setVal('wSocial', b.socialOrAddress || '');
  }

  function setQuantity(packId, nextQty) {
    showOrderError('');
    const safe = Math.max(0, nextQty);
    if (safe === 0) {
      delete state.quantities[packId];
    } else {
      state.quantities[packId] = safe;
    }
    updatePackCardUI(packId, safe);
    if (wShippingWidget) state.shippingQuote = wShippingWidget.refresh();
    updateCartSummary();
  }

  let packsListenerBound = false;
  function renderWholesalePacks() {
    if (!packsGrid) return;

    packsGrid.innerHTML = state.packs
      .map((pack) => {
        const qty = state.quantities[pack.id] || 0;
        return `
        <article class="pack-card is-wholesale ${qty > 0 ? 'has-qty' : ''}" data-w-pack-id="${pack.id}">
          ${pack.badge ? `<span class="pack-badge">${pack.badge}</span>` : ''}
          <div>
            <div class="pack-meta-row">
              <span class="pack-weight">${pack.weight}</span>
              ${pack.pricePerUnitLabel ? `<span class="pack-per-kg">${pack.pricePerUnitLabel}</span>` : ''}
              <span class="pack-yield">${pack.yieldLabel}</span>
            </div>
            <h3>${pack.name}</h3>
            <p class="pack-desc">${pack.description}</p>
          </div>
          <div class="pack-footer">
            <span class="pack-price">${formatARS(pack.price)}</span>
            <div class="qty-stepper" aria-label="Cantidad de ${pack.name}">
              <button type="button" class="qty-btn" data-action="dec" data-id="${pack.id}" aria-label="Quitar uno" ${qty === 0 ? 'disabled' : ''}>−</button>
              <span class="qty-value" data-w-qty-for="${pack.id}">${qty}</span>
              <button type="button" class="qty-btn" data-action="inc" data-id="${pack.id}" aria-label="Sumar uno">+</button>
            </div>
          </div>
        </article>
      `;
      })
      .join('');

    if (!packsListenerBound) {
      packsListenerBound = true;
      packsGrid.addEventListener('click', (e) => {
        const btn = e.target.closest('.qty-btn');
        if (!btn) return;
        const id = btn.dataset.id;
        const delta = btn.dataset.action === 'inc' ? 1 : -1;
        setQuantity(id, (state.quantities[id] || 0) + delta);
      });
    }
  }

  function updatePackCardUI(packId, qty) {
    const card = document.querySelector(`[data-w-pack-id="${packId}"]`);
    if (!card) return;
    card.classList.toggle('has-qty', qty > 0);
    const valEl = card.querySelector(`[data-w-qty-for="${packId}"]`);
    const decBtn = card.querySelector('[data-action="dec"]');
    if (valEl) valEl.textContent = qty;
    if (decBtn) decBtn.disabled = qty === 0;
  }

  function updateCartSummary() {
    let subtotalPrice = 0;
    let totalUnits = 0;
    let totalDozens = 0;
    const rows = [];

    state.packs.forEach((pack) => {
      const qty = state.quantities[pack.id] || 0;
      if (qty > 0) {
        const subtotal = qty * pack.price;
        subtotalPrice += subtotal;
        totalUnits += qty * pack.yieldUnits;
        totalDozens += qty * Number(pack.dozens || 5);
        rows.push(`
          <li class="order-item-row">
            <div class="order-item-meta">
              <span class="order-item-name">${qty} × ${pack.name} (${pack.weight})</span>
              <span class="order-item-sub">${qty * pack.yieldUnits} tequeños · Mayorista</span>
            </div>
            <div class="order-item-actions">
              <span class="order-item-price">${formatARS(subtotal)}</span>
              <div class="mini-stepper" aria-label="Ajustar cantidad de ${pack.name}">
                <button type="button" class="mini-qty-btn" data-action="dec" data-id="${pack.id}" aria-label="Quitar uno">−</button>
                <button type="button" class="mini-qty-btn" data-action="inc" data-id="${pack.id}" aria-label="Sumar uno">+</button>
              </div>
            </div>
          </li>
        `);
      }
    });

    if (rows.length === 0) {
      if (emptyState) emptyState.hidden = false;
      if (itemsList) {
        itemsList.hidden = true;
        itemsList.innerHTML = '';
      }
      if (clearBtn) clearBtn.hidden = true;
    } else {
      if (emptyState) emptyState.hidden = true;
      if (itemsList) {
        itemsList.hidden = false;
        itemsList.innerHTML = rows.join('');
      }
      if (clearBtn) clearBtn.hidden = false;
    }

    const q = state.shippingQuote;
    let shippingFee = 0;
    let shippingText = 'A calcular en mapa';
    let shippingLabel = 'Envío en moto';

    if (state.deliveryMode === 'retiro') {
      shippingLabel = 'Retiro en Matheu';
      shippingText = 'GRATIS';
    } else if (q && q.ok) {
      shippingFee = q.feeArs;
      shippingLabel = `Envío (${q.ringName})`;
      shippingText = q.isFree ? 'GRATIS' : formatARS(q.feeArs);
    } else if (q && !q.ok && !q.needsPin) {
      shippingText = 'Fuera de radio';
    }

    if (subtotalEl) subtotalEl.textContent = formatARS(subtotalPrice);
    if (shippingLabelEl) shippingLabelEl.textContent = shippingLabel;
    if (shippingValueEl) {
      shippingValueEl.textContent = shippingText;
      shippingValueEl.classList.toggle('is-free-val', shippingText === 'GRATIS');
    }
    if (totalPriceEl) totalPriceEl.textContent = formatARS(subtotalPrice + (subtotalPrice > 0 ? shippingFee : 0));
    if (yieldTag) {
      yieldTag.textContent = totalDozens > 0 ? `${totalDozens} doc. · ${totalUnits} tequeños` : '0 doc.';
    }
  }

  function ensureWholesaleMapWidget() {
    if (wShippingWidget || typeof window.createTequeShippingWidget !== 'function') return;
    wShippingWidget = window.createTequeShippingWidget({
      config: state.shippingConfig,
      orderType: 'wholesale',
      barrioSelectId: 'wShipBarrioSelect',
      barrioSuggestionsListId: 'wBarrioSuggestions',
      addressInputId: 'wAddressInput',
      searchBtnId: 'wAddressSearchBtn',
      suggestionsListId: 'wAddressSuggestions',
      lotFieldId: 'wLotField',
      lotInputId: 'wLotInput',
      mapContainerId: 'wDeliveryMap',
      statusBoxId: 'wShippingStatusBox',
      progressBannerId: 'wShippingProgressBanner',
      getTotalDozens,
      onQuoteChange: ({ quote }) => {
        state.shippingQuote = quote;
        updateCartSummary();
      }
    });
  }

  function revealUnlockedStore(scrollIntoView = true) {
    const b = state.business;
    if (gateCard) gateCard.hidden = true;
    if (verifiedBar) verifiedBar.hidden = false;
    if (storeSection) storeSection.hidden = false;

    if (verifiedTitle && b) {
      verifiedTitle.textContent = `${b.businessName} · ${b.firstName} ${b.lastName}`;
    }
    if (verifiedMeta && b) {
      verifiedMeta.textContent = `${b.businessType} · ${b.barrio} · ${b.email}`;
    }

    if (Object.keys(state.quantities).length === 0 && state.packs.length > 0) {
      const defaultPack = state.packs.find((p) => p.id === 'mayorista-10doc') || state.packs[0];
      state.quantities[defaultPack.id] = 1;
    }

    renderWholesalePacks();
    ensureWholesaleMapWidget();
    if (wShippingWidget && b?.barrio) {
      setTimeout(() => {
        wShippingWidget.setBarrioFromExternal(b.barrio);
        wShippingWidget.refresh();
      }, 100);
    }
    updateCartSummary();

    if (scrollIntoView && storeSection) {
      storeSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  if (gateForm) {
    gateForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      showGateError('');

      const payload = {
        firstName: (document.getElementById('wFirstName')?.value || '').trim(),
        lastName: (document.getElementById('wLastName')?.value || '').trim(),
        businessName: (document.getElementById('wBusinessName')?.value || '').trim(),
        businessType: (document.getElementById('wBusinessType')?.value || '').trim(),
        phone: (document.getElementById('wPhone')?.value || '').trim(),
        email: (document.getElementById('wEmail')?.value || '').trim(),
        barrio: (document.getElementById('wBarrio')?.value || '').trim(),
        cuit: (document.getElementById('wCuit')?.value || '').trim(),
        socialOrAddress: (document.getElementById('wSocial')?.value || '').trim()
      };

      if (payload.firstName.length < 2) return showGateError('Ingresá tu nombre.');
      if (payload.lastName.length < 2) return showGateError('Ingresá tu apellido.');
      if (payload.businessName.length < 2) return showGateError('Ingresá el nombre de tu comercio o emprendimiento.');
      if (!payload.businessType) return showGateError('Seleccioná el rubro de tu comercio.');
      if (payload.phone.replace(/\D/g, '').length < 8) return showGateError('Ingresá un WhatsApp válido (mínimo 8 dígitos).');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(payload.email)) return showGateError('Ingresá un correo electrónico válido.');
      if (!payload.barrio) return showGateError('Elegí la localidad o barrio donde está tu comercio.');

      if (unlockBtn) {
        unlockBtn.disabled = true;
        unlockBtn.classList.add('is-loading');
      }
      if (unlockLabel) unlockLabel.textContent = 'Registrando tu comercio…';

      try {
        const res = await fetch('/api/wholesale-access', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          showGateError(data.error || 'No pudimos registrar tu comercio. Intentá nuevamente.');
          return;
        }

        if (data.waitlistMode || !data.wholesaleToken || !Array.isArray(data.packs)) {
          if (typeof window.gtag === 'function') {
            window.gtag('event', 'generate_lead', {
              lead_type: 'wholesale_waitlist'
            });
          }
          revealWaitlistConfirmation({
            leadId: data.leadId,
            business: data.business || payload,
            message:
              data.message ||
              '¡Gracias por anotarte! Próximamente habilitamos la tienda mayorista (+10 docenas) y te vamos a contactar por WhatsApp con prioridad.'
          });
          return;
        }

        state.leadId = data.leadId;
        state.wholesaleToken = data.wholesaleToken;
        state.business = data.business;
        state.packs = data.packs;
        state.shippingConfig = data.shipping || null;
        saveSession();
        revealUnlockedStore(true);
      } catch {
        showGateError('No pudimos conectarnos con el servidor. Verificá tu conexión e intentá nuevamente.');
      } finally {
        if (unlockBtn) {
          unlockBtn.disabled = false;
          unlockBtn.classList.remove('is-loading');
        }
        if (unlockLabel) unlockLabel.textContent = 'Anotarme en la lista mayorista';
      }
    });
  }

  if (editBusinessBtn) {
    editBusinessBtn.addEventListener('click', () => {
      if (gateCard) gateCard.hidden = false;
      if (verifiedBar) verifiedBar.hidden = true;
      if (storeSection) storeSection.hidden = true;
      gateCard?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  if (itemsList) {
    itemsList.addEventListener('click', (e) => {
      const btn = e.target.closest('.mini-qty-btn');
      if (!btn) return;
      const id = btn.dataset.id;
      const delta = btn.dataset.action === 'inc' ? 1 : -1;
      setQuantity(id, (state.quantities[id] || 0) + delta);
    });
  }

  document.querySelectorAll('[data-w-delivery]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-w-delivery]').forEach((b) => {
        b.classList.remove('is-active');
        b.setAttribute('aria-checked', 'false');
      });
      btn.classList.add('is-active');
      btn.setAttribute('aria-checked', 'true');
      state.deliveryMode = btn.dataset.wDelivery;
      if (shippingBlock) shippingBlock.hidden = state.deliveryMode !== 'envio';
      if (wShippingWidget) wShippingWidget.setDeliveryMode(state.deliveryMode);
      updateCartSummary();
    });
  });

  if (noteInput) {
    noteInput.addEventListener('input', () => {
      state.note = noteInput.value.trim();
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      showOrderError('');
      Object.keys(state.quantities).forEach((id) => {
        delete state.quantities[id];
        updatePackCardUI(id, 0);
      });
      if (wShippingWidget) state.shippingQuote = wShippingWidget.refresh();
      updateCartSummary();
    });
  }

  if (checkoutBtn) {
    checkoutBtn.addEventListener('click', async () => {
      showOrderError('');

      const items = state.packs
        .filter((p) => (state.quantities[p.id] || 0) > 0)
        .map((p) => ({ id: p.id, qty: state.quantities[p.id] }));

      if (items.length === 0 || getTotalDozens() < 10) {
        showOrderError('Sumá al menos una caja mayorista (mínimo 10 docenas) para continuar.');
        return;
      }

      if (!state.leadId || !state.wholesaleToken || !state.business) {
        showOrderError('Completá primero los datos de tu comercio.');
        return;
      }

      const shipState = wShippingWidget ? wShippingWidget.getState() : { barrio: state.business.barrio, address: '', lot: '', lat: null, lng: null };
      if (state.deliveryMode === 'envio') {
        if (!shipState.address || shipState.address.length < 4) {
          showOrderError('Ingresá la dirección de entrega de tu comercio y ubicala en el mapa.');
          document.getElementById('wAddressInput')?.focus();
          return;
        }
        if (!shipState.pinPlaced || !state.shippingQuote?.ok) {
          showOrderError(state.shippingQuote?.error || 'Ubicá el comercio dentro del radio de entrega en el mapa.');
          return;
        }
      }

      checkoutBtn.disabled = true;
      checkoutBtn.classList.add('is-loading');
      if (checkoutBtnLabel) checkoutBtnLabel.textContent = 'Conectando con Mercado Pago…';

      try {
        const res = await fetch('/api/create-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderType: 'wholesale',
            leadId: state.leadId,
            wholesaleToken: state.wholesaleToken,
            items,
            deliveryMode: state.deliveryMode,
            barrio: shipState.barrio || state.business.barrio,
            delivery:
              state.deliveryMode === 'envio'
                ? {
                    barrio: shipState.barrio || state.business.barrio,
                    address: shipState.address,
                    lot: shipState.lot,
                    lat: shipState.lat,
                    lng: shipState.lng
                  }
                : null,
            format: state.format,
            customer: {
              firstName: state.business.firstName,
              lastName: state.business.lastName,
              phone: state.business.phone,
              email: state.business.email
            },
            business: {
              name: state.business.businessName,
              type: state.business.businessType,
              barrio: state.business.barrio,
              cuit: state.business.cuit,
              socialOrAddress: state.business.socialOrAddress
            },
            note: state.note
          })
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.checkoutUrl) {
          showOrderError(data.error || 'No pudimos iniciar el pago mayorista. Intentá nuevamente.');
          checkoutBtn.disabled = false;
          checkoutBtn.classList.remove('is-loading');
          if (checkoutBtnLabel) checkoutBtnLabel.textContent = 'Pagar pedido mayorista';
          return;
        }

        window.location.assign(data.checkoutUrl);
      } catch {
        showOrderError('No pudimos conectarnos con el servidor de pagos. Intentá nuevamente.');
        checkoutBtn.disabled = false;
        checkoutBtn.classList.remove('is-loading');
        if (checkoutBtnLabel) checkoutBtnLabel.textContent = 'Pagar pedido mayorista';
      }
    });
  }

  const yearEl = document.getElementById('currentYear');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  const wGateBarrioInput = document.getElementById('wBarrio');
  const wGateBarrioSuggestions = document.getElementById('wGateBarrioSuggestions');
  if (wGateBarrioInput && wGateBarrioSuggestions && typeof window.attachTequeBarrioAutocomplete === 'function') {
    window.attachTequeBarrioAutocomplete({
      inputEl: wGateBarrioInput,
      listEl: wGateBarrioSuggestions,
      showRingTags: false
    });
  }

  restoreSessionIfPresent();
})();
