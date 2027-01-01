/**
 * ============================================================================
 * TEQUECLUB · CONTROLADOR PRINCIPAL DEL PANEL ADMIN (js/admin/app.js)
 * ============================================================================
 * Coordina sesión, carga de datos, filtros por pestaña, búsqueda, exportación
 * a Excel (CSV) y guardado de seguimiento en Supabase.
 */
import {
  fetchDashboardData,
  fetchSessionStatus,
  loginAdmin,
  logoutAdmin,
  updateAdminInventory,
  updateAdminRecord
} from './api.js';
import { exportTabToCsv } from './csv.js';
import {
  buildCompletedOrderWaUrl,
  buildRetailLeadWaUrl,
  buildWholesaleLeadWaUrl,
  formatARS,
  formatDateTimeAR,
  getFullName
} from './formatters.js';
import {
  getFilterConfigsForTab,
  renderCompletedOrdersTab,
  renderDetailModalBody,
  renderInventoryTab,
  renderKpis,
  renderPricingPreviewMarkup,
  renderRetailLeadsTab,
  renderTabIntro,
  renderWholesaleLeadsTab
} from './render.js';

const state = {
  activeTab: 'retail_leads', // 'retail_leads' | 'wholesale_leads' | 'completed_orders' | 'inventory'
  searchQuery: '',
  primaryFilter: 'all',
  secondaryFilter: 'all',
  dashboard: {
    summary: {},
    retailLeads: [],
    wholesaleLeads: [],
    completedOrders: [],
    inventory: null,
    storeSettings: null,
    pricing: null,
    meta: { crmColumnsReady: true, inventoryReady: true, pricingReady: true, generatedAt: null }
  },
  selectedRecord: null // { kind: 'retail_lead' | 'wholesale_lead' | 'completed_order', entity, id }
};

/* --- Referencias al DOM --- */
const dom = {
  loginView: document.getElementById('loginView'),
  dashboardView: document.getElementById('dashboardView'),
  loginForm: document.getElementById('loginForm'),
  loginUsernameField: document.getElementById('loginUsernameField'),
  loginUsername: document.getElementById('loginUsername'),
  loginPassword: document.getElementById('loginPassword'),
  togglePasswordBtn: document.getElementById('togglePasswordBtn'),
  loginError: document.getElementById('loginError'),
  loginSubmitBtn: document.getElementById('loginSubmitBtn'),
  loginSubmitLabel: document.getElementById('loginSubmitLabel'),
  loginDevHint: document.getElementById('loginDevHint'),
  loginNotConfigured: document.getElementById('loginNotConfigured'),

  lastUpdatedLabel: document.getElementById('lastUpdatedLabel'),
  refreshBtn: document.getElementById('refreshBtn'),
  logoutBtn: document.getElementById('logoutBtn'),
  migrationNotice: document.getElementById('migrationNotice'),
  inventoryMigrationNotice: document.getElementById('inventoryMigrationNotice'),
  pricingMigrationNotice: document.getElementById('pricingMigrationNotice'),
  dashboardError: document.getElementById('dashboardError'),

  kpiGrid: document.getElementById('kpiGrid'),
  tabs: document.querySelectorAll('.admin-tab'),
  countRetailLeads: document.getElementById('countRetailLeads'),
  countWholesaleLeads: document.getElementById('countWholesaleLeads'),
  countCompletedOrders: document.getElementById('countCompletedOrders'),
  countStockDozens: document.getElementById('countStockDozens'),
  tabIntro: document.getElementById('tabIntro'),
  adminToolbar: document.getElementById('adminToolbar'),

  searchInput: document.getElementById('searchInput'),
  primaryFilter: document.getElementById('primaryFilter'),
  secondaryFilter: document.getElementById('secondaryFilter'),
  exportCsvBtn: document.getElementById('exportCsvBtn'),
  resultsBar: document.getElementById('resultsBar'),
  panelContent: document.getElementById('panelContent'),

  detailModal: document.getElementById('detailModal'),
  detailModalKicker: document.getElementById('detailModalKicker'),
  detailModalTitle: document.getElementById('detailModalTitle'),
  detailModalBody: document.getElementById('detailModalBody'),
  detailModalClose: document.getElementById('detailModalClose'),
  detailFollowUpForm: document.getElementById('detailFollowUpForm'),
  modalCrmStatusField: document.getElementById('modalCrmStatusField'),
  modalCrmStatus: document.getElementById('modalCrmStatus'),
  modalFulfillmentField: document.getElementById('modalFulfillmentField'),
  modalFulfillmentStatus: document.getElementById('modalFulfillmentStatus'),
  modalOwnerNotes: document.getElementById('modalOwnerNotes'),
  modalError: document.getElementById('modalError'),
  modalWhatsappBtn: document.getElementById('modalWhatsappBtn'),
  modalCancelBtn: document.getElementById('modalCancelBtn'),
  modalSaveBtn: document.getElementById('modalSaveBtn'),

  toast: document.getElementById('adminToast')
};

/* --- Utilidades UI --- */
let toastTimer = null;
function showToast(message) {
  if (!dom.toast) return;
  dom.toast.textContent = message;
  dom.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    dom.toast.hidden = true;
  }, 3200);
}

function setBanner(el, message) {
  if (!el) return;
  if (!message) {
    el.hidden = true;
    el.textContent = '';
    return;
  }
  el.textContent = message;
  el.hidden = false;
}

function showLoginScreen(authInfo = {}) {
  dom.dashboardView.hidden = true;
  dom.loginView.hidden = false;
  dom.loginUsernameField.hidden = !authInfo.requiresUsername;
  dom.loginDevHint.hidden = !authInfo.usingLocalDefault;
  dom.loginNotConfigured.hidden = authInfo.configured !== false;
  if (dom.loginSubmitBtn) {
    dom.loginSubmitBtn.disabled = authInfo.configured === false;
  }
  if (dom.loginPassword) dom.loginPassword.value = '';
  setBanner(dom.loginError, '');
}

function showDashboardScreen() {
  dom.loginView.hidden = true;
  dom.dashboardView.hidden = false;
}

/* --- Filtrado de registros según pestaña activa --- */
function getRowsForActiveTab() {
  const { retailLeads, wholesaleLeads, completedOrders } = state.dashboard;
  if (state.activeTab === 'retail_leads') return retailLeads;
  if (state.activeTab === 'wholesale_leads') return wholesaleLeads;
  return completedOrders;
}

function normalizeSearchText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function getFilteredRows() {
  const rows = getRowsForActiveTab();
  const q = normalizeSearchText(state.searchQuery.trim());
  const pFilter = state.primaryFilter;
  const sFilter = state.secondaryFilter;

  return rows.filter((row) => {
    // 1. Filtro primario (estado CRM o estado de entrega)
    if (pFilter !== 'all') {
      if (state.activeTab === 'completed_orders') {
        if (row.fulfillment_status !== pFilter) return false;
      } else if (row.crm_status !== pFilter) {
        return false;
      }
    }

    // 2. Filtro secundario (contextual por pestaña)
    if (sFilter !== 'all') {
      if (state.activeTab === 'retail_leads') {
        if (row.status !== sFilter) return false;
      } else if (state.activeTab === 'wholesale_leads') {
        if (sFilter.startsWith('conv:')) {
          const target = sFilter.slice(5);
          if (row.conversion_state !== target) return false;
        } else if (sFilter.startsWith('rubro:')) {
          const target = sFilter.slice(6);
          if (row.business_type !== target) return false;
        }
      } else if (state.activeTab === 'completed_orders') {
        if (row.order_type !== sFilter) return false;
      }
    }

    // 3. Buscador libre
    if (!q) return true;

    const haystack =
      state.activeTab === 'wholesale_leads'
        ? [
            row.id,
            row.first_name,
            row.last_name,
            row.business_name,
            row.business_type,
            row.phone,
            row.email,
            row.barrio,
            row.cuit,
            row.social_or_address,
            row.owner_notes
          ]
        : [
            row.id,
            row.customer_name,
            row.customer_lastname,
            row.customer_phone,
            row.customer_email,
            row.business_name,
            row.business_type,
            row.barrio,
            row.mp_payment_id,
            row.note,
            row.owner_notes,
            ...(row.items || []).map((i) => i.name)
          ];

    return normalizeSearchText(haystack.join(' ')).includes(q);
  });
}

/* --- Renderizado general del dashboard --- */
function syncFilterSelects() {
  const cfg = getFilterConfigsForTab(state.activeTab, state.dashboard.wholesaleLeads);

  dom.primaryFilter.innerHTML = cfg.primaryOptions
    .map((opt) => `<option value="${opt.value}">${opt.label}</option>`)
    .join('');
  dom.secondaryFilter.innerHTML = cfg.secondaryOptions
    .map((opt) => `<option value="${opt.value}">${opt.label}</option>`)
    .join('');

  dom.primaryFilter.value = state.primaryFilter;
  dom.secondaryFilter.value = state.secondaryFilter;
}

function renderDashboard() {
  const {
    summary,
    retailLeads,
    wholesaleLeads,
    completedOrders,
    inventory,
    storeSettings,
    pricing,
    meta
  } = state.dashboard;

  dom.countRetailLeads.textContent = String(retailLeads.length);
  dom.countWholesaleLeads.textContent = String(wholesaleLeads.length);
  dom.countCompletedOrders.textContent = String(completedOrders.length);

  if (dom.countStockDozens) {
    const totalDozens =
      Number(inventory?.dozens_queso?.stock || 0) + Number(inventory?.dozens_jyq?.stock || 0);
    dom.countStockDozens.textContent = storeSettings?.store_paused
      ? 'PAUSADA'
      : `${totalDozens} doc.`;
  }

  dom.kpiGrid.innerHTML = renderKpis(summary, state.activeTab);
  dom.tabIntro.innerHTML = renderTabIntro(state.activeTab);

  dom.tabs.forEach((tabBtn) => {
    const isActive = tabBtn.dataset.tab === state.activeTab;
    tabBtn.classList.toggle('is-active', isActive);
    tabBtn.setAttribute('aria-selected', String(isActive));
  });

  if (dom.migrationNotice) {
    dom.migrationNotice.hidden = meta?.crmColumnsReady !== false;
  }
  if (dom.inventoryMigrationNotice) {
    dom.inventoryMigrationNotice.hidden = meta?.inventoryReady !== false;
  }
  if (dom.pricingMigrationNotice) {
    dom.pricingMigrationNotice.hidden = meta?.pricingReady !== false;
  }

  if (dom.lastUpdatedLabel && meta?.generatedAt) {
    dom.lastUpdatedLabel.textContent = `Actualizado: ${formatDateTimeAR(meta.generatedAt)}`;
  }

  const isInventoryTab = state.activeTab === 'inventory';
  if (dom.adminToolbar) dom.adminToolbar.hidden = isInventoryTab;
  if (dom.resultsBar) dom.resultsBar.hidden = isInventoryTab;

  if (isInventoryTab) {
    dom.panelContent.innerHTML = renderInventoryTab(inventory, storeSettings, pricing);
    return;
  }

  const allTabRows = getRowsForActiveTab();
  const filtered = getFilteredRows();
  const hasFilters = Boolean(
    state.searchQuery.trim() || state.primaryFilter !== 'all' || state.secondaryFilter !== 'all'
  );

  dom.resultsBar.textContent = hasFilters
    ? `Mostrando ${filtered.length} de ${allTabRows.length} registros`
    : `${allTabRows.length} registro${allTabRows.length === 1 ? '' : 's'} en esta pestaña`;

  dom.exportCsvBtn.disabled = filtered.length === 0;

  if (state.activeTab === 'retail_leads') {
    dom.panelContent.innerHTML = renderRetailLeadsTab(filtered, hasFilters);
  } else if (state.activeTab === 'wholesale_leads') {
    dom.panelContent.innerHTML = renderWholesaleLeadsTab(filtered, hasFilters);
  } else {
    dom.panelContent.innerHTML = renderCompletedOrdersTab(filtered, hasFilters);
  }
}

function switchTab(nextTab) {
  if (!['retail_leads', 'wholesale_leads', 'completed_orders', 'inventory'].includes(nextTab)) return;
  state.activeTab = nextTab;
  state.primaryFilter = 'all';
  state.secondaryFilter = 'all';
  if (nextTab !== 'inventory') {
    syncFilterSelects();
  }
  renderDashboard();
}

/* --- Carga de datos desde el backend --- */
async function loadDashboard({ silent = false } = {}) {
  setBanner(dom.dashboardError, '');
  if (!silent && dom.refreshBtn) {
    dom.refreshBtn.disabled = true;
  }

  try {
    const data = await fetchDashboardData();
    state.dashboard = data;
    syncFilterSelects();
    renderDashboard();
    if (!silent) showToast('Datos actualizados');
  } catch (err) {
    if (err.status === 401) {
      const auth = await fetchSessionStatus().catch(() => ({}));
      showLoginScreen(auth);
      setBanner(dom.loginError, 'Tu sesión expiró. Ingresá tu clave nuevamente.');
      return;
    }
    setBanner(dom.dashboardError, err.message || 'No pudimos cargar los datos del panel.');
  } finally {
    if (dom.refreshBtn) dom.refreshBtn.disabled = false;
  }
}

/* --- Modal de Detalle y Seguimiento --- */
function findRecord(kind, id) {
  if (kind === 'wholesale_lead') {
    return state.dashboard.wholesaleLeads.find((l) => l.id === id) || null;
  }
  if (kind === 'retail_lead') {
    return state.dashboard.retailLeads.find((o) => o.id === id) || null;
  }
  return state.dashboard.completedOrders.find((o) => o.id === id) || null;
}

function openDetailModal(kind, id) {
  const record = findRecord(kind, id);
  if (!record) return;

  const entity = kind === 'wholesale_lead' ? 'wholesale_lead' : 'order';
  state.selectedRecord = { kind, entity, id };

  setBanner(dom.modalError, '');
  dom.detailModalBody.innerHTML = renderDetailModalBody(kind, record);

  if (kind === 'wholesale_lead') {
    dom.detailModalKicker.textContent = 'Lead Mayorista (+10 doc.)';
    dom.detailModalTitle.textContent = record.business_name;
    dom.modalCrmStatusField.hidden = false;
    dom.modalFulfillmentField.hidden = true;
    dom.modalCrmStatus.value = record.crm_status || 'nuevo';
    dom.modalWhatsappBtn.href = buildWholesaleLeadWaUrl(record) || '#';
  } else if (kind === 'retail_lead') {
    dom.detailModalKicker.textContent = 'Lead Minorista (sin pagar aún)';
    dom.detailModalTitle.textContent = getFullName(record.customer_name, record.customer_lastname);
    dom.modalCrmStatusField.hidden = false;
    dom.modalFulfillmentField.hidden = true;
    dom.modalCrmStatus.value = record.crm_status || 'nuevo';
    dom.modalWhatsappBtn.href = buildRetailLeadWaUrl(record) || '#';
  } else {
    dom.detailModalKicker.textContent =
      record.order_type === 'wholesale' ? 'Pedido Mayorista Pago' : 'Pedido Minorista Pago';
    dom.detailModalTitle.textContent = `${record.id} · ${record.business_name || getFullName(record.customer_name, record.customer_lastname)}`;
    dom.modalCrmStatusField.hidden = true;
    dom.modalFulfillmentField.hidden = false;
    dom.modalFulfillmentStatus.value = record.fulfillment_status || 'por_coordinar';
    dom.modalWhatsappBtn.href = buildCompletedOrderWaUrl(record) || '#';
  }

  dom.modalWhatsappBtn.hidden = dom.modalWhatsappBtn.getAttribute('href') === '#';
  dom.modalOwnerNotes.value = record.owner_notes || '';

  dom.detailModal.classList.add('is-open');
  dom.detailModal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
}

function closeDetailModal() {
  state.selectedRecord = null;
  dom.detailModal.classList.remove('is-open');
  dom.detailModal.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

async function handleSaveFollowUp(e) {
  e.preventDefault();
  if (!state.selectedRecord) return;

  const { kind, entity, id } = state.selectedRecord;
  setBanner(dom.modalError, '');
  dom.modalSaveBtn.disabled = true;
  dom.modalSaveBtn.textContent = 'Guardando…';

  try {
    const payload = {
      entity,
      id,
      ownerNotes: dom.modalOwnerNotes.value
    };
    if (kind === 'completed_order') {
      payload.fulfillmentStatus = dom.modalFulfillmentStatus.value;
    } else {
      payload.crmStatus = dom.modalCrmStatus.value;
    }

    await updateAdminRecord(payload);
    closeDetailModal();
    await loadDashboard({ silent: true });
    showToast('Seguimiento guardado correctamente');
  } catch (err) {
    if (err.code === 'SCHEMA_MIGRATION_REQUIRED' && dom.migrationNotice) {
      dom.migrationNotice.hidden = false;
    }
    setBanner(dom.modalError, err.message || 'No pudimos guardar los cambios.');
  } finally {
    dom.modalSaveBtn.disabled = false;
    dom.modalSaveBtn.textContent = 'Guardar cambios';
  }
}

function refreshPricingPreviewInDom() {
  const qInput = document.getElementById('priceQueso12Input');
  const jInput = document.getElementById('priceJyq12Input');
  const previewEl = document.getElementById('adminPricingPreview');
  const avgEl = document.getElementById('adminPricingAvgLabel');
  const resetBtn = document.getElementById('resetPricesBtn');
  if (!qInput || !jInput || !previewEl) return;

  const qVal = Math.round(Number(qInput.value));
  const jVal = Math.round(Number(jInput.value));
  const savedBase = {
    queso12: Number(
      state.dashboard.pricing?.basePrices?.queso12 ??
        state.dashboard.storeSettings?.price_queso_12 ??
        11500
    ),
    jyq12: Number(
      state.dashboard.pricing?.basePrices?.jyq12 ??
        state.dashboard.storeSettings?.price_jyq_12 ??
        13000
    )
  };

  if (avgEl) {
    const valid = Number.isFinite(qVal) && qVal >= 1000 && Number.isFinite(jVal) && jVal >= 1000;
    avgEl.textContent = valid ? formatARS(Math.round((qVal + jVal) / 2)) : '—';
  }

  const detailsWasOpen = Boolean(previewEl.querySelector('details')?.open);
  previewEl.innerHTML = renderPricingPreviewMarkup(
    qVal,
    jVal,
    state.dashboard.pricing,
    savedBase
  );
  if (detailsWasOpen) {
    const nextDetails = previewEl.querySelector('details');
    if (nextDetails) nextDetails.open = true;
  }

  if (resetBtn) {
    resetBtn.disabled = qVal === savedBase.queso12 && jVal === savedBase.jyq12;
  }
}

/* --- Eventos --- */
function bindEvents() {
  // Mostrar/ocultar contraseña en login
  if (dom.togglePasswordBtn && dom.loginPassword) {
    dom.togglePasswordBtn.addEventListener('click', () => {
      const showing = dom.loginPassword.type === 'text';
      dom.loginPassword.type = showing ? 'password' : 'text';
      dom.togglePasswordBtn.textContent = showing ? 'Ver' : 'Ocultar';
      dom.togglePasswordBtn.setAttribute('aria-pressed', String(!showing));
    });
  }

  // Submit de login
  if (dom.loginForm) {
    dom.loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      setBanner(dom.loginError, '');

      const username = (dom.loginUsername?.value || '').trim();
      const password = dom.loginPassword?.value || '';

      if (!password) {
        setBanner(dom.loginError, 'Ingresá la clave de acceso para entrar al panel.');
        dom.loginPassword?.focus();
        return;
      }

      dom.loginSubmitBtn.disabled = true;
      dom.loginSubmitLabel.textContent = 'Verificando…';

      try {
        await loginAdmin({ username, password });
        showDashboardScreen();
        await loadDashboard({ silent: true });
      } catch (err) {
        setBanner(dom.loginError, err.message || 'No pudimos iniciar sesión.');
      } finally {
        dom.loginSubmitBtn.disabled = false;
        dom.loginSubmitLabel.textContent = 'Ingresar al panel';
      }
    });
  }

  // Botón actualizar y cerrar sesión
  dom.refreshBtn?.addEventListener('click', () => loadDashboard({ silent: false }));

  dom.logoutBtn?.addEventListener('click', async () => {
    try {
      await logoutAdmin();
    } catch {
      // Continuar al login incluso si falla la red
    }
    const auth = await fetchSessionStatus().catch(() => ({}));
    showLoginScreen(auth);
  });

  // Cambio de pestañas
  dom.tabs.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Click en tarjetas KPI para saltar directo a la pestaña
  dom.kpiGrid?.addEventListener('click', (e) => {
    const card = e.target.closest('[data-jump-tab]');
    if (!card) return;
    switchTab(card.dataset.jumpTab);
  });

  // Buscador y filtros
  dom.searchInput?.addEventListener('input', () => {
    state.searchQuery = dom.searchInput.value;
    renderDashboard();
  });

  dom.primaryFilter?.addEventListener('change', () => {
    state.primaryFilter = dom.primaryFilter.value;
    renderDashboard();
  });

  dom.secondaryFilter?.addEventListener('change', () => {
    state.secondaryFilter = dom.secondaryFilter.value;
    renderDashboard();
  });

  // Exportar CSV de la pestaña actual
  dom.exportCsvBtn?.addEventListener('click', () => {
    const filtered = getFilteredRows();
    if (exportTabToCsv(state.activeTab, filtered)) {
      showToast(`Exportamos ${filtered.length} registro(s) a Excel (CSV)`);
    }
  });

  // Abrir modal de detalle desde tabla/tarjetas o controles rápidos de stock
  dom.panelContent?.addEventListener('click', (e) => {
    const stepBtn = e.target.closest('[data-stock-delta]');
    if (stepBtn) {
      const sku = stepBtn.dataset.sku;
      const delta = Number(stepBtn.dataset.stockDelta || 0);
      const input = dom.panelContent.querySelector(`[data-stock-input="${sku}"]`);
      if (input) {
        const current = Math.max(0, Math.floor(Number(input.value) || 0));
        input.value = String(Math.max(0, Math.min(9999, current + delta)));
      }
      return;
    }

    const priceStepBtn = e.target.closest('[data-price-delta]');
    if (priceStepBtn) {
      const target = priceStepBtn.dataset.priceTarget;
      const delta = Number(priceStepBtn.dataset.priceDelta || 0);
      const input = dom.panelContent.querySelector(`[data-price-base="${target}"]`);
      if (input) {
        const current = Math.round(Number(input.value) || 0);
        const nextVal = Math.max(1000, Math.min(500000, current + delta));
        input.value = String(nextVal);
        refreshPricingPreviewInDom();
      }
      return;
    }

    if (e.target.closest('#resetPricesBtn')) {
      const qInput = document.getElementById('priceQueso12Input');
      const jInput = document.getElementById('priceJyq12Input');
      const savedQ = Number(
        state.dashboard.pricing?.basePrices?.queso12 ??
          state.dashboard.storeSettings?.price_queso_12 ??
          11500
      );
      const savedJ = Number(
        state.dashboard.pricing?.basePrices?.jyq12 ??
          state.dashboard.storeSettings?.price_jyq_12 ??
          13000
      );
      if (qInput) qInput.value = String(savedQ);
      if (jInput) jInput.value = String(savedJ);
      refreshPricingPreviewInDom();
      return;
    }

    if (e.target.closest('#zeroAllStockBtn')) {
      dom.panelContent.querySelectorAll('[data-stock-input]').forEach((input) => {
        input.value = '0';
      });
      showToast('Cantidades puestas en 0. Tocá "Guardar stock" para confirmar.');
      return;
    }

    const btn = e.target.closest('[data-open-detail]');
    if (!btn) return;
    openDetailModal(btn.dataset.openDetail, btn.dataset.id);
  });

  // Recalcular vista previa de precios en vivo al tipear en Queso o Jamón y Queso
  dom.panelContent?.addEventListener('input', (e) => {
    if (e.target.matches('[data-price-base]')) {
      refreshPricingPreviewInDom();
    }
  });

  // Guardar stock o estado de pausa de tienda desde pestaña Stock y Tienda
  dom.panelContent?.addEventListener('submit', async (e) => {
    if (e.target.id === 'adminStockForm') {
      e.preventDefault();
      setBanner(dom.dashboardError, '');
      const saveBtn = document.getElementById('saveStockBtn');
      const stock = {};
      dom.panelContent.querySelectorAll('[data-stock-input]').forEach((input) => {
        const sku = input.dataset.stockInput;
        stock[sku] = Math.max(0, Math.min(9999, Math.floor(Number(input.value) || 0)));
      });

      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = 'Guardando…';
      }
      try {
        const res = await updateAdminInventory({ stock });
        state.dashboard.inventory = res.inventory;
        if (res.storeSettings) state.dashboard.storeSettings = res.storeSettings;
        state.dashboard.meta.inventoryReady = true;
        renderDashboard();
        showToast('Stock actualizado correctamente');
      } catch (err) {
        if (err.code === 'INVENTORY_MIGRATION_REQUIRED' && dom.inventoryMigrationNotice) {
          dom.inventoryMigrationNotice.hidden = false;
        }
        setBanner(dom.dashboardError, err.message || 'No pudimos guardar el stock.');
      } finally {
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.textContent = 'Guardar stock';
        }
      }
      return;
    }

    if (e.target.id === 'adminStoreSettingsForm') {
      e.preventDefault();
      setBanner(dom.dashboardError, '');
      const saveBtn = document.getElementById('saveStoreSettingsBtn');
      const toggle = document.getElementById('storePausedToggle');
      const msgEl = document.getElementById('storePauseMessage');

      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = 'Guardando…';
      }
      try {
        const res = await updateAdminInventory({
          storePaused: Boolean(toggle?.checked),
          pauseMessage: (msgEl?.value || '').trim()
        });
        state.dashboard.storeSettings = res.storeSettings;
        if (res.inventory) state.dashboard.inventory = res.inventory;
        state.dashboard.meta.inventoryReady = true;
        renderDashboard();
        showToast(
          res.storeSettings?.store_paused
            ? 'Tienda pausada temporalmente'
            : 'Tienda abierta para recibir pedidos'
        );
      } catch (err) {
        if (err.code === 'INVENTORY_MIGRATION_REQUIRED' && dom.inventoryMigrationNotice) {
          dom.inventoryMigrationNotice.hidden = false;
        }
        setBanner(dom.dashboardError, err.message || 'No pudimos guardar el estado de la tienda.');
      } finally {
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.textContent = 'Guardar estado';
        }
      }
      return;
    }

    if (e.target.id === 'adminPricingForm') {
      e.preventDefault();
      setBanner(dom.dashboardError, '');
      const saveBtn = document.getElementById('savePricesBtn');
      const qInput = document.getElementById('priceQueso12Input');
      const jInput = document.getElementById('priceJyq12Input');

      const queso12 = Number(qInput?.value);
      const jyq12 = Number(jInput?.value);

      if (
        !Number.isInteger(queso12) ||
        queso12 < 1000 ||
        queso12 > 500000 ||
        !Number.isInteger(jyq12) ||
        jyq12 < 1000 ||
        jyq12 > 500000
      ) {
        setBanner(
          dom.dashboardError,
          'Ingresá precios enteros válidos (entre $1.000 y $500.000) para 1 docena de Queso y 1 docena de Jamón y Queso.'
        );
        return;
      }

      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = 'Guardando…';
      }
      try {
        const res = await updateAdminInventory({
          prices: { queso12, jyq12 }
        });
        if (res.storeSettings) state.dashboard.storeSettings = res.storeSettings;
        if (res.pricing) state.dashboard.pricing = res.pricing;
        if (res.inventory) state.dashboard.inventory = res.inventory;
        state.dashboard.meta.inventoryReady = true;
        state.dashboard.meta.pricingReady = true;
        renderDashboard();
        showToast('Precios actualizados en toda la tienda');
      } catch (err) {
        if (err.code === 'PRICING_MIGRATION_REQUIRED' && dom.pricingMigrationNotice) {
          dom.pricingMigrationNotice.hidden = false;
        } else if (err.code === 'INVENTORY_MIGRATION_REQUIRED' && dom.inventoryMigrationNotice) {
          dom.inventoryMigrationNotice.hidden = false;
        }
        setBanner(dom.dashboardError, err.message || 'No pudimos guardar los precios.');
      } finally {
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.textContent = 'Guardar precios';
        }
      }
    }
  });

  // Cerrar y guardar modal
  dom.detailModalClose?.addEventListener('click', closeDetailModal);
  dom.modalCancelBtn?.addEventListener('click', closeDetailModal);
  dom.detailModal?.addEventListener('click', (e) => {
    if (e.target === dom.detailModal) closeDetailModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && dom.detailModal.classList.contains('is-open')) {
      closeDetailModal();
    }
  });
  dom.detailFollowUpForm?.addEventListener('submit', handleSaveFollowUp);
}

/* --- Arranque --- */
async function bootstrap() {
  bindEvents();
  try {
    const session = await fetchSessionStatus();
    if (session.authenticated) {
      showDashboardScreen();
      await loadDashboard({ silent: true });
    } else {
      showLoginScreen(session);
    }
  } catch {
    showLoginScreen({ configured: true });
    setBanner(dom.loginError, 'No pudimos conectar con el servidor. Recargá la página e intentá de nuevo.');
  }
}

bootstrap();
