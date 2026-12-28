/**
 * ============================================================================
 * TEQUECLUB · TIENDA MINORISTA, SALSAS ADICIONALES Y CHECKOUT CON ANILLOS
 * ============================================================================
 */
const TEQUECLUB_CONFIG = {
  brandName: 'TequeClub',
  instagramUrl: 'https://www.instagram.com/tequeclubmatheu/',
  whatsappPhone: '5491100000000',
  storePaused: false,
  pauseMessage: '',
  flavorAvailability: { queso: true, jyq: true },
  packs: [
    {
      id: 'queso-12',
      category: 'pack',
      name: 'Pack Clásicos de Queso',
      weight: '1 docena',
      dozens: 1,
      yieldUnits: 12,
      yieldLabel: '12 tequeños · Congelados',
      price: 11500,
      badge: null,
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
      price: 13000,
      badge: 'Favorito',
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
      description:
        'Dos docenas congeladas combinables: elegí abajo cuántas docenas de Queso y cuántas de Jamón y Queso querés. Envío gratis en Anillo 1.'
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
      description:
        'Tres docenas combinables a tu gusto entre Queso y Jamón y Queso para stockear el freezer y resolver juntadas en minutos.'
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
      featuredFull: true,
      description:
        'Cuatro docenas combinables a $10.500 cada una (elegís el mix de sabores) con envío en moto GRATIS en los 4 anillos de cobertura.'
    }
  ],
  sauces: [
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
      description: 'Salsa fresca y cremosa de apio y hierbas, ideal para cortar lo crocante y darle frescura.'
    }
  ]
};

const orderState = {
  quantities: {},
  comboFlavors: {}, // { [packId]: { queso: number, jyq: number } }
  deliveryMode: 'envio',
  format: 'Congelados listos para cocinar',
  customerName: '',
  customerPhone: '',
  note: '',
  shippingQuote: null
};

let shippingWidget = null;
let stockToastTimer = null;
let stockCheckInFlight = false;

function formatARS(amount) {
  return '$' + Number(amount || 0).toLocaleString('es-AR');
}

function getAllRetailItems() {
  return [...TEQUECLUB_CONFIG.packs, ...TEQUECLUB_CONFIG.sauces];
}

function getItemById(itemId) {
  return getAllRetailItems().find((item) => item.id === itemId) || null;
}

function isCombinableCombo(item) {
  return Boolean(item && item.category === 'pack' && Number(item.dozens || 0) > 1);
}

function formatComboFlavorLabel(flavors) {
  if (!flavors) return '';
  const parts = [];
  if (flavors.queso > 0) parts.push(`${flavors.queso} doc. Queso`);
  if (flavors.jyq > 0) parts.push(`${flavors.jyq} doc. Jamón y Queso`);
  return parts.join(' + ');
}

function buildPreferredSplit(dozens) {
  const avail = TEQUECLUB_CONFIG.flavorAvailability || { queso: true, jyq: true };
  if (avail.queso && !avail.jyq) return { queso: dozens, jyq: 0 };
  if (!avail.queso && avail.jyq) return { queso: 0, jyq: dozens };
  const q = Math.ceil(dozens / 2);
  return { queso: q, jyq: dozens - q };
}

function buildCartItemsPayload(quantitiesMap = orderState.quantities, flavorsMap = orderState.comboFlavors) {
  return getAllRetailItems()
    .filter((item) => (quantitiesMap[item.id] || 0) > 0)
    .map((item) => {
      const qty = quantitiesMap[item.id];
      const entry = { id: item.id, qty };
      if (isCombinableCombo(item)) {
        const expected = qty * Number(item.dozens || 0);
        const f = flavorsMap[item.id];
        if (f && f.queso + f.jyq === expected) {
          entry.flavors = { queso: f.queso, jyq: f.jyq };
        } else {
          entry.flavors = buildPreferredSplit(expected);
        }
      }
      return entry;
    });
}

function showStockAlert(message) {
  const toast = document.getElementById('stockAlertToast');
  if (toast) {
    toast.textContent = message;
    toast.hidden = false;
    toast.classList.add('is-visible');
    clearTimeout(stockToastTimer);
    stockToastTimer = setTimeout(() => {
      toast.classList.remove('is-visible');
      setTimeout(() => {
        if (!toast.classList.contains('is-visible')) toast.hidden = true;
      }, 250);
    }, 4500);
  }
  const feedbackEl = document.getElementById('orderFeedback');
  if (feedbackEl) {
    feedbackEl.textContent = message;
    feedbackEl.hidden = false;
  }
}

function applyStorePausedBannerUI() {
  const banner = document.getElementById('storePausedBanner');
  const textEl = document.getElementById('storePausedText');
  const checkoutBtn = document.getElementById('checkoutBtn');
  if (banner) {
    banner.hidden = !TEQUECLUB_CONFIG.storePaused;
  }
  if (textEl && TEQUECLUB_CONFIG.pauseMessage) {
    textEl.textContent = TEQUECLUB_CONFIG.pauseMessage;
  }
  if (checkoutBtn && TEQUECLUB_CONFIG.storePaused) {
    checkoutBtn.disabled = true;
  }
}

async function verifyProposedCartStock(proposedQuantities, proposedFlavors) {
  const items = buildCartItemsPayload(proposedQuantities, proposedFlavors);
  if (items.length === 0) return { ok: true };

  try {
    const res = await fetch('/api/stock-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items })
    });
    const data = await res.json().catch(() => ({ ok: true }));
    if (res.ok && data && typeof data.ok === 'boolean') {
      return data;
    }
    return { ok: true };
  } catch {
    // Fallback seguro si no hay servidor (modo estático)
    return { ok: true };
  }
}

function getTotalDozensSelected() {
  return TEQUECLUB_CONFIG.packs.reduce(
    (acc, pack) => acc + (orderState.quantities[pack.id] || 0) * Number(pack.dozens || 0),
    0
  );
}

async function syncCatalogFromServer() {
  try {
    const res = await fetch('/api/catalog', { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    if (Array.isArray(data.packs) && data.packs.length > 0) {
      TEQUECLUB_CONFIG.packs = data.packs;
    }
    if (Array.isArray(data.sauces) && data.sauces.length > 0) {
      TEQUECLUB_CONFIG.sauces = data.sauces;
    }
    if (data.whatsappPhone) TEQUECLUB_CONFIG.whatsappPhone = data.whatsappPhone;
    TEQUECLUB_CONFIG.storePaused = Boolean(data.storePaused);
    TEQUECLUB_CONFIG.pauseMessage = data.pauseMessage || '';
    if (data.flavorAvailability) {
      TEQUECLUB_CONFIG.flavorAvailability = data.flavorAvailability;
    }
    if (data.shipping && shippingWidget) {
      shippingWidget.updateConfig(data.shipping);
    }

    applyStorePausedBannerUI();

    // Si había una preselección por URL (?add=...) y está pausado o sin stock, validar y avisar
    if (Object.keys(orderState.quantities).length > 0) {
      const check = await verifyProposedCartStock(orderState.quantities, orderState.comboFlavors);
      if (!check.ok) {
        Object.keys(orderState.quantities).forEach((id) => {
          delete orderState.quantities[id];
          delete orderState.comboFlavors[id];
        });
        showStockAlert(
          check.error || 'Este producto no tiene stock disponible en este momento.'
        );
      }
    }

    renderPacks();
    renderSauces();
    updateOrderSummaryUI();
  } catch {
    // Fallback silencioso en modo estático sin servidor
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initHeaderAndDrawer();
  applyUrlPreselection();
  renderPacks();
  renderSauces();
  initOrderBuilder();
  initTequeDropdowns();
  initCookTimer();
  initFaqAccordion();
  initScrollReveal();
  syncCatalogFromServer();

  const yearEl = document.getElementById('currentYear');
  if (yearEl) yearEl.textContent = new Date().getFullYear();
});

function applyUrlPreselection() {
  try {
    const addId = new URLSearchParams(window.location.search).get('add');
    const item = getItemById(addId);
    if (item) {
      orderState.quantities[item.id] = 1;
      if (isCombinableCombo(item)) {
        orderState.comboFlavors[item.id] = buildPreferredSplit(Number(item.dozens || 0));
      }
    }
  } catch {
    // Ignorar
  }
}

/* ==========================================================================
   1. Header Scroll + Mobile Drawer
   ========================================================================== */
function initHeaderAndDrawer() {
  const header = document.getElementById('siteHeader');
  const navToggle = document.getElementById('navToggle');
  const drawer = document.getElementById('mobileDrawer');
  const drawerClose = document.getElementById('drawerClose');
  const floatingCta = document.getElementById('floatingTequeCta');

  const onScroll = () => {
    const y = window.scrollY;
    if (header) header.classList.toggle('is-scrolled', y > 18);
    if (floatingCta) {
      const showFloating = y > 320;
      floatingCta.classList.toggle('is-visible', showFloating);
      floatingCta.setAttribute('aria-hidden', String(!showFloating));
      floatingCta.tabIndex = showFloating ? 0 : -1;
    }
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  function setDrawer(open) {
    if (!drawer || !navToggle) return;
    drawer.classList.toggle('is-open', open);
    drawer.setAttribute('aria-hidden', String(!open));
    navToggle.setAttribute('aria-expanded', String(open));
    document.body.style.overflow = open ? 'hidden' : '';
  }

  if (navToggle) navToggle.addEventListener('click', () => setDrawer(true));
  if (drawerClose) drawerClose.addEventListener('click', () => setDrawer(false));

  if (drawer) {
    drawer.addEventListener('click', (e) => {
      if (e.target === drawer) setDrawer(false);
    });
    drawer.querySelectorAll('.mobile-nav-link').forEach((link) => {
      link.addEventListener('click', () => setDrawer(false));
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setDrawer(false);
  });
}

/* ==========================================================================
   2. Render de Packs + Selector de Sabores (Combos) + Salsas + Resumen
   ========================================================================== */
function commitCartUpdate(itemId, nextQty, nextFlavors = null) {
  if (nextQty <= 0) {
    delete orderState.quantities[itemId];
    delete orderState.comboFlavors[itemId];
  } else {
    orderState.quantities[itemId] = nextQty;
    if (nextFlavors) {
      orderState.comboFlavors[itemId] = { ...nextFlavors };
    }
  }
  updateItemCardUI(itemId, nextQty);
  if (shippingWidget) {
    orderState.shippingQuote = shippingWidget.refresh();
  }
  updateOrderSummaryUI();
}

async function setItemQuantity(itemId, nextQty) {
  const safeQty = Math.max(0, nextQty);
  const currentQty = orderState.quantities[itemId] || 0;
  const item = getItemById(itemId);
  if (!item) return;

  // Quitar unidades siempre se permite de inmediato sin esperar red
  if (safeQty < currentQty) {
    let trimmedFlavors = null;
    if (isCombinableCombo(item) && safeQty > 0) {
      const targetDozens = safeQty * Number(item.dozens || 0);
      const prev = orderState.comboFlavors[itemId] || buildPreferredSplit(currentQty * Number(item.dozens || 0));
      let q = Math.min(prev.queso, targetDozens);
      let j = targetDozens - q;
      if (j > prev.jyq) {
        j = prev.jyq;
        q = targetDozens - j;
      }
      trimmedFlavors = { queso: q, jyq: j };
    }
    commitCartUpdate(itemId, safeQty, trimmedFlavors);
    return;
  }

  if (safeQty === currentQty) return;

  if (TEQUECLUB_CONFIG.storePaused) {
    showStockAlert(
      TEQUECLUB_CONFIG.pauseMessage ||
        'La tienda está pausada temporalmente. ¡Volvemos muy pronto!'
    );
    return;
  }

  if (item.outOfStock) {
    showStockAlert(
      `Sin stock disponible de ${item.name} en este momento. Probá con otro pack o escribinos por WhatsApp.`
    );
    return;
  }

  if (stockCheckInFlight) return;
  stockCheckInFlight = true;

  try {
    const proposedQuantities = { ...orderState.quantities, [itemId]: safeQty };
    const deltaDozens = (safeQty - currentQty) * Number(item.dozens || 0);

    if (!isCombinableCombo(item)) {
      const check = await verifyProposedCartStock(proposedQuantities, orderState.comboFlavors);
      if (!check.ok) {
        showStockAlert(
          check.error || `Sin stock suficiente de ${item.name} en este momento.`
        );
        return;
      }
      commitCartUpdate(itemId, safeQty);
      return;
    }

    // Para combos (Opción A): probamos el mix preferido y, si un sabor justo se quedó sin stock,
    // intentamos automáticamente con las otras combinaciones válidas antes de rechazar.
    const prevFlavors = orderState.comboFlavors[itemId] || { queso: 0, jyq: 0 };
    const preferredDelta = buildPreferredSplit(deltaDozens);
    const candidateDeltas = [
      preferredDelta,
      { queso: deltaDozens, jyq: 0 },
      { queso: 0, jyq: deltaDozens }
    ];
    // Agregar otras combinaciones intermedias si deltaDozens >= 3
    for (let q = deltaDozens - 1; q >= 1; q--) {
      candidateDeltas.push({ queso: q, jyq: deltaDozens - q });
    }

    const seenKeys = new Set();
    let lastError = '';
    for (const d of candidateDeltas) {
      const key = `${d.queso}:${d.jyq}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      const candidateTotal = {
        queso: prevFlavors.queso + d.queso,
        jyq: prevFlavors.jyq + d.jyq
      };
      const proposedFlavors = { ...orderState.comboFlavors, [itemId]: candidateTotal };
      const check = await verifyProposedCartStock(proposedQuantities, proposedFlavors);
      if (check.ok) {
        commitCartUpdate(itemId, safeQty, candidateTotal);
        return;
      }
      lastError = check.error || lastError;
    }

    showStockAlert(
      lastError || `No tenemos stock suficiente para sumar ${item.name} en este momento.`
    );
  } finally {
    stockCheckInFlight = false;
  }
}

async function shiftComboFlavor(packId, targetFlavor, delta) {
  const item = getItemById(packId);
  const qty = orderState.quantities[packId] || 0;
  if (!item || !isCombinableCombo(item) || qty <= 0) return;

  const totalDozens = qty * Number(item.dozens || 0);
  const current = orderState.comboFlavors[packId] || buildPreferredSplit(totalDozens);

  let nextQueso = current.queso;
  let nextJyq = current.jyq;

  if (targetFlavor === 'queso') {
    nextQueso = Math.max(0, Math.min(totalDozens, current.queso + delta));
    nextJyq = totalDozens - nextQueso;
  } else {
    nextJyq = Math.max(0, Math.min(totalDozens, current.jyq + delta));
    nextQueso = totalDozens - nextJyq;
  }

  if (nextQueso === current.queso && nextJyq === current.jyq) return;
  if (stockCheckInFlight) return;
  stockCheckInFlight = true;

  try {
    const proposedFlavors = {
      ...orderState.comboFlavors,
      [packId]: { queso: nextQueso, jyq: nextJyq }
    };
    const check = await verifyProposedCartStock(orderState.quantities, proposedFlavors);
    if (!check.ok) {
      showStockAlert(
        check.error || 'No tenemos stock suficiente de ese sabor para esa combinación en este momento.'
      );
      return;
    }
    commitCartUpdate(packId, qty, { queso: nextQueso, jyq: nextJyq });
  } finally {
    stockCheckInFlight = false;
  }
}

function renderComboFlavorBoxHtml(pack, qty) {
  if (!isCombinableCombo(pack) || qty <= 0) return '';
  const totalDozens = qty * Number(pack.dozens || 0);
  const flavors = orderState.comboFlavors[pack.id] || buildPreferredSplit(totalDozens);
  return `
    <div class="combo-flavor-picker" data-flavor-picker="${pack.id}">
      <div class="combo-flavor-head">
        <span>Elegí tus sabores (${totalDozens} doc.):</span>
      </div>
      <div class="combo-flavor-rows">
        <div class="combo-flavor-row">
          <span class="combo-flavor-name">Queso</span>
          <div class="combo-flavor-stepper">
            <button type="button" class="flavor-step-btn" data-flavor-pack="${pack.id}" data-flavor="queso" data-delta="-1" aria-label="Menos docenas de queso" ${flavors.queso <= 0 ? 'disabled' : ''}>−</button>
            <strong data-flavor-val="${pack.id}:queso">${flavors.queso}</strong>
            <button type="button" class="flavor-step-btn" data-flavor-pack="${pack.id}" data-flavor="queso" data-delta="1" aria-label="Más docenas de queso" ${flavors.queso >= totalDozens ? 'disabled' : ''}>+</button>
          </div>
        </div>
        <div class="combo-flavor-row">
          <span class="combo-flavor-name">Jamón y Queso</span>
          <div class="combo-flavor-stepper">
            <button type="button" class="flavor-step-btn" data-flavor-pack="${pack.id}" data-flavor="jyq" data-delta="-1" aria-label="Menos docenas de jamón y queso" ${flavors.jyq <= 0 ? 'disabled' : ''}>−</button>
            <strong data-flavor-val="${pack.id}:jyq">${flavors.jyq}</strong>
            <button type="button" class="flavor-step-btn" data-flavor-pack="${pack.id}" data-flavor="jyq" data-delta="1" aria-label="Más docenas de jamón y queso" ${flavors.jyq >= totalDozens ? 'disabled' : ''}>+</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

let packsGridListenerAttached = false;
function renderPacks() {
  const grid = document.getElementById('packsGrid');
  if (!grid) return;

  grid.innerHTML = TEQUECLUB_CONFIG.packs
    .map((pack) => {
      const qty = orderState.quantities[pack.id] || 0;
      return `
      <article class="pack-card ${pack.featuredFull ? 'is-featured-full' : ''} ${qty > 0 ? 'has-qty' : ''}" data-item-id="${pack.id}">
        ${pack.badge ? `<span class="pack-badge">${pack.badge}</span>` : ''}
        <div>
          <div class="pack-meta-row">
            <span class="pack-weight">${pack.weight}</span>
            <span class="pack-yield">${pack.yieldLabel}</span>
          </div>
          <h3>${pack.name}</h3>
          <p class="pack-desc">${pack.description}</p>
        </div>
        <div class="combo-flavor-slot" data-flavor-slot="${pack.id}">
          ${renderComboFlavorBoxHtml(pack, qty)}
        </div>
        <div class="pack-footer">
          <span class="pack-price">${formatARS(pack.price)}</span>
          <div class="qty-stepper" aria-label="Cantidad de ${pack.name}">
            <button type="button" class="qty-btn" data-action="dec" data-id="${pack.id}" aria-label="Quitar uno" ${qty === 0 ? 'disabled' : ''}>−</button>
            <span class="qty-value" data-qty-for="${pack.id}">${qty}</span>
            <button type="button" class="qty-btn" data-action="inc" data-id="${pack.id}" aria-label="Sumar uno">+</button>
          </div>
        </div>
      </article>
    `;
    })
    .join('');

  if (!packsGridListenerAttached) {
    packsGridListenerAttached = true;
    grid.addEventListener('click', (e) => {
      const flavorBtn = e.target.closest('.flavor-step-btn');
      if (flavorBtn) {
        shiftComboFlavor(
          flavorBtn.dataset.flavorPack,
          flavorBtn.dataset.flavor,
          Number(flavorBtn.dataset.delta || 0)
        );
        return;
      }
      const btn = e.target.closest('.qty-btn');
      if (!btn) return;
      const id = btn.dataset.id;
      const delta = btn.dataset.action === 'inc' ? 1 : -1;
      setItemQuantity(id, (orderState.quantities[id] || 0) + delta);
    });
  }
}

let saucesGridListenerAttached = false;
function renderSauces() {
  const grid = document.getElementById('saucesGrid');
  if (!grid) return;

  const sauceColors = {
    'salsa-cheddar': '#F4B41A',
    'salsa-morron': '#E03E2D',
    'salsa-apio': '#1F9D55'
  };

  grid.innerHTML = TEQUECLUB_CONFIG.sauces
    .map((sauce) => {
      const qty = orderState.quantities[sauce.id] || 0;
      const dotColor = sauceColors[sauce.id] || '#F4B41A';
      return `
      <article class="sauce-card ${qty > 0 ? 'has-qty' : ''}" data-item-id="${sauce.id}">
        <div class="sauce-card-head">
          <span class="sauce-badge"><i class="ring-dot" style="background:${dotColor}"></i>${sauce.badge || 'Dip'}</span>
          <span class="sauce-weight">${sauce.weight}</span>
        </div>
        <h4>${sauce.name}</h4>
        <p class="sauce-desc">${sauce.description}</p>
        <div class="pack-footer">
          <span class="sauce-price">${formatARS(sauce.price)}</span>
          <div class="qty-stepper" aria-label="Cantidad de ${sauce.name}">
            <button type="button" class="qty-btn" data-action="dec" data-id="${sauce.id}" aria-label="Quitar uno" ${qty === 0 ? 'disabled' : ''}>−</button>
            <span class="qty-value" data-qty-for="${sauce.id}">${qty}</span>
            <button type="button" class="qty-btn" data-action="inc" data-id="${sauce.id}" aria-label="Sumar uno">+</button>
          </div>
        </div>
      </article>
    `;
    })
    .join('');

  if (!saucesGridListenerAttached) {
    saucesGridListenerAttached = true;
    grid.addEventListener('click', (e) => {
      const btn = e.target.closest('.qty-btn');
      if (!btn) return;
      const id = btn.dataset.id;
      const delta = btn.dataset.action === 'inc' ? 1 : -1;
      setItemQuantity(id, (orderState.quantities[id] || 0) + delta);
    });
  }
}

function updateItemCardUI(itemId, qty) {
  const card = document.querySelector(`[data-item-id="${itemId}"]`);
  if (!card) return;
  card.classList.toggle('has-qty', qty > 0);
  const valEl = card.querySelector(`[data-qty-for="${itemId}"]`);
  const decBtn = card.querySelector('[data-action="dec"]');
  if (valEl) valEl.textContent = qty;
  if (decBtn) decBtn.disabled = qty === 0;

  const flavorSlot = card.querySelector(`[data-flavor-slot="${itemId}"]`);
  const item = getItemById(itemId);
  if (flavorSlot && item && isCombinableCombo(item)) {
    flavorSlot.innerHTML = renderComboFlavorBoxHtml(item, qty);
  }
}

function updateOrderSummaryUI() {
  const emptyEl = document.getElementById('orderEmptyState');
  const listEl = document.getElementById('orderItemsList');
  const subtotalEl = document.getElementById('orderSubtotalPrice');
  const shippingLabelEl = document.getElementById('orderShippingLabel');
  const shippingValueEl = document.getElementById('orderShippingPrice');
  const totalPriceEl = document.getElementById('orderTotalPrice');
  const yieldTagEl = document.getElementById('orderYieldTag');
  const clearBtn = document.getElementById('clearOrderBtn');
  const headerCartCount = document.getElementById('headerCartCount');
  const floatingCta = document.getElementById('floatingTequeCta');
  const floatingCount = document.getElementById('floatingTequeCount');

  let subtotalPrice = 0;
  let totalUnits = 0;
  let totalDozens = 0;
  let totalItemsCount = 0;
  const rows = [];

  getAllRetailItems().forEach((item) => {
    const qty = orderState.quantities[item.id] || 0;
    if (qty > 0) {
      const subtotal = qty * item.price;
      subtotalPrice += subtotal;
      totalUnits += qty * Number(item.yieldUnits || 0);
      totalDozens += qty * Number(item.dozens || 0);
      totalItemsCount += qty;
      const flavorText =
        isCombinableCombo(item) && orderState.comboFlavors[item.id]
          ? ` · ${formatComboFlavorLabel(orderState.comboFlavors[item.id])}`
          : '';
      const subText =
        item.category === 'sauce'
          ? `Adicional · ${item.weight}`
          : `${qty * item.yieldUnits} tequeños (${qty * item.dozens} doc.)${flavorText}`;

      rows.push(`
        <li class="order-item-row">
          <div class="order-item-meta">
            <span class="order-item-name">${qty} × ${item.name}</span>
            <span class="order-item-sub">${subText}</span>
          </div>
          <div class="order-item-actions">
            <span class="order-item-price">${formatARS(subtotal)}</span>
            <div class="mini-stepper" aria-label="Ajustar cantidad de ${item.name}">
              <button type="button" class="mini-qty-btn" data-action="dec" data-id="${item.id}" aria-label="Quitar uno">−</button>
              <button type="button" class="mini-qty-btn" data-action="inc" data-id="${item.id}" aria-label="Sumar uno">+</button>
            </div>
          </div>
        </li>
      `);
    }
  });

  if (rows.length === 0) {
    if (emptyEl) emptyEl.hidden = false;
    if (listEl) {
      listEl.hidden = true;
      listEl.innerHTML = '';
    }
    if (clearBtn) clearBtn.hidden = true;
  } else {
    if (emptyEl) emptyEl.hidden = true;
    if (listEl) {
      listEl.hidden = false;
      listEl.innerHTML = rows.join('');
    }
    if (clearBtn) clearBtn.hidden = false;
  }

  // Envío calculado por el widget de anillos
  const q = orderState.shippingQuote;
  let shippingFee = 0;
  let shippingText = 'A calcular en mapa';
  let shippingLabelText = 'Envío en moto';

  if (orderState.deliveryMode === 'retiro') {
    shippingFee = 0;
    shippingLabelText = 'Retiro en Matheu';
    shippingText = 'GRATIS';
  } else if (q && q.ok) {
    shippingFee = q.feeArs;
    shippingLabelText = `Envío (${q.ringName})`;
    shippingText = q.isFree ? 'GRATIS' : formatARS(q.feeArs);
  } else if (q && !q.ok && !q.needsPin) {
    shippingLabelText = 'Envío en moto';
    shippingText = 'Fuera de radio';
  }

  if (subtotalEl) subtotalEl.textContent = formatARS(subtotalPrice);
  if (shippingLabelEl) shippingLabelEl.textContent = shippingLabelText;
  if (shippingValueEl) {
    shippingValueEl.textContent = shippingText;
    shippingValueEl.classList.toggle('is-free-val', shippingText === 'GRATIS');
  }
  if (totalPriceEl) totalPriceEl.textContent = formatARS(subtotalPrice + (subtotalPrice > 0 ? shippingFee : 0));

  if (yieldTagEl) {
    yieldTagEl.textContent =
      totalUnits > 0 ? `${totalDozens} doc. · ${totalUnits} tequeños` : '0 tequeños';
  }

  if (headerCartCount) {
    headerCartCount.hidden = totalItemsCount === 0;
    headerCartCount.textContent = totalItemsCount;
  }
  if (floatingCount) {
    floatingCount.hidden = totalItemsCount === 0;
    floatingCount.textContent = totalItemsCount;
  }
  if (floatingCta) {
    floatingCta.setAttribute('href', totalItemsCount > 0 ? '#orderBuilder' : '#packs');
  }
}

function initOrderBuilder() {
  const deliveryBtns = document.querySelectorAll('[data-delivery]');
  const shippingSection = document.getElementById('shippingMapBlock');
  const customerNameInput = document.getElementById('customerName');
  const customerPhoneInput = document.getElementById('customerPhone');
  const orderNote = document.getElementById('orderNote');
  const checkoutBtn = document.getElementById('checkoutBtn');
  const checkoutBtnLabel = document.getElementById('checkoutBtnLabel');
  const feedbackEl = document.getElementById('orderFeedback');
  const clearBtn = document.getElementById('clearOrderBtn');
  const orderItemsList = document.getElementById('orderItemsList');

  if (typeof window.createTequeShippingWidget === 'function') {
    shippingWidget = window.createTequeShippingWidget({
      orderType: 'retail',
      barrioSelectId: 'barrioSelect',
      barrioSuggestionsListId: 'barrioSuggestions',
      addressInputId: 'addressInput',
      searchBtnId: 'addressSearchBtn',
      suggestionsListId: 'addressSuggestions',
      lotFieldId: 'lotField',
      lotInputId: 'lotInput',
      mapContainerId: 'deliveryMap',
      statusBoxId: 'shippingStatusBox',
      progressBannerId: 'shippingProgressBanner',
      getTotalDozens: getTotalDozensSelected,
      onQuoteChange: ({ quote }) => {
        orderState.shippingQuote = quote;
        updateOrderSummaryUI();
      }
    });
  }

  function showFeedback(message) {
    if (!feedbackEl) return;
    if (!message) {
      feedbackEl.hidden = true;
      feedbackEl.textContent = '';
      return;
    }
    feedbackEl.textContent = message;
    feedbackEl.hidden = false;
  }

  function setSubmitting(loading) {
    if (!checkoutBtn) return;
    checkoutBtn.disabled = loading;
    checkoutBtn.classList.toggle('is-loading', loading);
    if (checkoutBtnLabel) {
      checkoutBtnLabel.textContent = loading ? 'Conectando con Mercado Pago…' : 'Pagar y confirmar pedido';
    }
  }

  if (orderItemsList) {
    orderItemsList.addEventListener('click', (e) => {
      const btn = e.target.closest('.mini-qty-btn');
      if (!btn) return;
      showFeedback('');
      const id = btn.dataset.id;
      const delta = btn.dataset.action === 'inc' ? 1 : -1;
      setItemQuantity(id, (orderState.quantities[id] || 0) + delta);
    });
  }

  deliveryBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      showFeedback('');
      deliveryBtns.forEach((b) => {
        b.classList.remove('is-active');
        b.setAttribute('aria-checked', 'false');
      });
      btn.classList.add('is-active');
      btn.setAttribute('aria-checked', 'true');
      orderState.deliveryMode = btn.dataset.delivery;
      if (shippingSection) {
        shippingSection.hidden = orderState.deliveryMode !== 'envio';
      }
      if (shippingWidget) {
        shippingWidget.setDeliveryMode(orderState.deliveryMode);
      }
      updateOrderSummaryUI();
    });
  });

  if (customerNameInput) {
    customerNameInput.addEventListener('input', () => {
      showFeedback('');
      orderState.customerName = customerNameInput.value.trim();
    });
  }

  if (customerPhoneInput) {
    customerPhoneInput.addEventListener('input', () => {
      showFeedback('');
      orderState.customerPhone = customerPhoneInput.value.trim();
    });
  }

  if (orderNote) {
    orderNote.addEventListener('input', () => {
      orderState.note = orderNote.value.trim();
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      showFeedback('');
      Object.keys(orderState.quantities).forEach((id) => {
        delete orderState.quantities[id];
        delete orderState.comboFlavors[id];
        updateItemCardUI(id, 0);
      });
      if (shippingWidget) orderState.shippingQuote = shippingWidget.refresh();
      updateOrderSummaryUI();
    });
  }

  if (checkoutBtn) {
    checkoutBtn.addEventListener('click', async () => {
      showFeedback('');

      if (TEQUECLUB_CONFIG.storePaused) {
        showFeedback(
          TEQUECLUB_CONFIG.pauseMessage ||
            'La tienda está pausada temporalmente. ¡Volvemos muy pronto!'
        );
        return;
      }

      const items = buildCartItemsPayload();

      if (items.length === 0) {
        showFeedback('Sumá al menos un pack de tequeños antes de continuar al pago.');
        return;
      }

      if (getTotalDozensSelected() < 1) {
        showFeedback('Sumá al menos 1 docena de tequeños para poder agregar salsas y confirmar el pedido.');
        return;
      }

      const shipState = shippingWidget ? shippingWidget.getState() : { barrio: '', address: '', lot: '', lat: null, lng: null };

      if (orderState.deliveryMode === 'envio') {
        if (!shipState.barrio) {
          showFeedback('Elegí tu localidad o barrio cerrado para calcular el envío.');
          document.getElementById('barrioSelect')?.focus();
          return;
        }
        if (!shipState.address || shipState.address.length < 4) {
          showFeedback('Ingresá tu dirección (calle y altura o nombre del barrio) y ubicala en el mapa.');
          document.getElementById('addressInput')?.focus();
          return;
        }
        if (!shipState.pinPlaced || !Number.isFinite(shipState.lat) || !Number.isFinite(shipState.lng)) {
          showFeedback('Ubicá el pin en el mapa para calcular tu anillo de envío.');
          return;
        }
        if (!orderState.shippingQuote?.ok) {
          showFeedback(orderState.shippingQuote?.error || 'Esa ubicación está fuera del radio de envío en moto.');
          return;
        }
      }

      const name = (customerNameInput ? customerNameInput.value : orderState.customerName).trim();
      const phone = (customerPhoneInput ? customerPhoneInput.value : orderState.customerPhone).trim();
      const phoneDigits = phone.replace(/\D/g, '');

      if (name.length < 2) {
        showFeedback('Ingresá tu nombre para identificar el pedido.');
        customerNameInput?.focus();
        return;
      }

      if (phoneDigits.length < 8) {
        showFeedback('Ingresá un número de WhatsApp válido (ej: 11 5555-5555).');
        customerPhoneInput?.focus();
        return;
      }

      setSubmitting(true);
      try {
        const res = await fetch('/api/create-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderType: 'retail',
            items,
            deliveryMode: orderState.deliveryMode,
            barrio: shipState.barrio,
            delivery:
              orderState.deliveryMode === 'envio'
                ? {
                    barrio: shipState.barrio,
                    address: shipState.address,
                    lot: shipState.lot,
                    lat: shipState.lat,
                    lng: shipState.lng
                  }
                : null,
            format: orderState.format,
            customer: { name, phone },
            note: orderState.note
          })
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.checkoutUrl) {
          showFeedback(data.error || 'No pudimos iniciar el pago. Intentá nuevamente en unos segundos.');
          setSubmitting(false);
          return;
        }

        if (typeof window.gtag === 'function') {
          window.gtag('event', 'begin_checkout', {
            currency: 'ARS',
            value: Number(data.totalArs || 0),
            items: items.map((it) => ({ item_id: it.id, quantity: it.qty }))
          });
        }

        window.location.assign(data.checkoutUrl);
      } catch {
        showFeedback('No pudimos conectarnos con el servidor de pagos. Verificá tu conexión e intentá en unos segundos.');
        setSubmitting(false);
      }
    });
  }
}

/* ==========================================================================
   3. Desplegables (Ingredientes y Guía de Cocción)
   ========================================================================== */
function initTequeDropdowns() {
  const dropdowns = document.querySelectorAll('.chipa-dropdown');
  dropdowns.forEach((dropdown) => {
    const toggle = dropdown.querySelector('.chipa-dropdown-toggle');
    const panel = dropdown.querySelector('.chipa-dropdown-panel');
    if (!toggle || !panel) return;

    toggle.addEventListener('click', () => {
      const willOpen = !dropdown.classList.contains('is-open');

      if (willOpen) {
        dropdown.classList.add('is-open');
        toggle.setAttribute('aria-expanded', 'true');
        panel.setAttribute('aria-hidden', 'false');
        panel.style.maxHeight = `${panel.scrollHeight}px`;
      } else {
        panel.style.maxHeight = `${panel.scrollHeight}px`;
        void panel.offsetHeight;
        dropdown.classList.remove('is-open');
        toggle.setAttribute('aria-expanded', 'false');
        panel.setAttribute('aria-hidden', 'true');
        panel.style.maxHeight = '0px';
      }
    });

    panel.addEventListener('transitionend', (e) => {
      if (e.propertyName !== 'max-height') return;
      if (dropdown.classList.contains('is-open')) {
        panel.style.maxHeight = 'none';
      } else {
        panel.style.maxHeight = null;
      }
    });
  });
}

/* ==========================================================================
   4. Timer Interactivo de Cocción (Fritos 5m / Airfryer 9m / Horno 14m)
   ========================================================================== */
function initCookTimer() {
  const clockEl = document.getElementById('timerClock');
  const statusEl = document.getElementById('timerStatus');
  const fillEl = document.getElementById('timerProgressFill');
  const startBtn = document.getElementById('timerStartBtn');
  const resetBtn = document.getElementById('timerResetBtn');
  const presetBtns = document.querySelectorAll('.preset-btn');

  if (!clockEl || !startBtn || !resetBtn) return;

  let totalSeconds = 5 * 60;
  let remainingSeconds = totalSeconds;
  let activeMethod = 'Fritos (5 min)';
  let intervalId = null;

  function formatClock(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function playGentleChime() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.001, ctx.currentTime + i * 0.16);
        gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + i * 0.16 + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.16 + 0.55);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + i * 0.16);
        osc.stop(ctx.currentTime + i * 0.16 + 0.6);
      });
    } catch (_) {
      // Silencio seguro
    }
  }

  function renderTimer() {
    clockEl.textContent = formatClock(remainingSeconds);
    const pct = totalSeconds > 0 ? ((totalSeconds - remainingSeconds) / totalSeconds) * 100 : 0;
    if (fillEl) fillEl.style.width = `${pct}%`;

    if (remainingSeconds === 0) {
      statusEl.textContent = '¡Listos! Sacalos, dejalos reposar 1 minuto y a dippear en tu salsa favorita 🧀🔥';
    } else if (intervalId) {
      const ratio = pct / 100;
      if (ratio < 0.35) {
        statusEl.textContent = `${activeMethod}: sellando la masa bien crocante por fuera…`;
      } else if (ratio < 0.72) {
        statusEl.textContent = 'El queso ya se está fundiendo por dentro. ¡Prepará las salsas!';
      } else {
        statusEl.textContent = '¡Recta final! Apenas estén dorados parejos, retiralos para que no se escape el queso.';
      }
    }
  }

  function stopTimer() {
    if (intervalId) {
      clearInterval(intervalId);
      intervalId = null;
    }
    startBtn.textContent = remainingSeconds < totalSeconds && remainingSeconds > 0 ? 'Seguir timer' : 'Iniciar timer';
  }

  startBtn.addEventListener('click', () => {
    if (intervalId) {
      stopTimer();
      statusEl.textContent = 'Timer en pausa. Cuando quieras seguimos.';
      return;
    }
    if (remainingSeconds === 0) remainingSeconds = totalSeconds;
    startBtn.textContent = 'Pausar';
    renderTimer();
    intervalId = setInterval(() => {
      remainingSeconds = Math.max(0, remainingSeconds - 1);
      renderTimer();
      if (remainingSeconds === 0) {
        stopTimer();
        playGentleChime();
      }
    }, 1000);
  });

  resetBtn.addEventListener('click', () => {
    remainingSeconds = totalSeconds;
    stopTimer();
    statusEl.textContent = `Modo ${activeMethod} listo. ¡Van directo del freezer, sin descongelar!`;
    renderTimer();
  });

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      presetBtns.forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      totalSeconds = Number(btn.dataset.minutes) * 60;
      activeMethod = btn.dataset.label || `${btn.dataset.minutes} min`;
      remainingSeconds = totalSeconds;
      stopTimer();
      statusEl.textContent = `Modo ${activeMethod} listo. ¡Dale play apenas arranquen a cocinarse!`;
      renderTimer();
    });
  });

  renderTimer();
}

/* ==========================================================================
   5. Acordeón de Preguntas Frecuentes
   ========================================================================== */
function initFaqAccordion() {
  const list = document.getElementById('faqList');
  if (!list) return;

  const firstItem = list.querySelector('.faq-item');
  if (firstItem) {
    firstItem.classList.add('is-open');
    const firstPanel = firstItem.querySelector('.faq-panel');
    if (firstPanel) firstPanel.style.maxHeight = `${firstPanel.scrollHeight}px`;
  }

  window.addEventListener('resize', () => {
    const openPanel = list.querySelector('.faq-item.is-open .faq-panel');
    if (openPanel) openPanel.style.maxHeight = `${openPanel.scrollHeight}px`;
  });

  list.addEventListener('click', (e) => {
    const trigger = e.target.closest('.faq-trigger');
    if (!trigger) return;
    const item = trigger.closest('.faq-item');
    const panel = item.querySelector('.faq-panel');
    const isOpen = item.classList.contains('is-open');

    list.querySelectorAll('.faq-item').forEach((other) => {
      other.classList.remove('is-open');
      other.querySelector('.faq-trigger').setAttribute('aria-expanded', 'false');
      other.querySelector('.faq-panel').style.maxHeight = null;
    });

    if (!isOpen) {
      item.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
      panel.style.maxHeight = panel.scrollHeight + 'px';
    }
  });
}

/* ==========================================================================
   6. Scroll Reveal Suave
   ========================================================================== */
function initScrollReveal() {
  const els = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    els.forEach((el) => el.classList.add('is-visible'));
    return;
  }

  const io = new IntersectionObserver(
    (entries, observer) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.01, rootMargin: '0px 0px 120px 0px' }
  );

  els.forEach((el) => io.observe(el));
}
