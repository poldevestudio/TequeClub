/**
 * ============================================================================
 * TEQUECLUB · CLIENTE HTTP DEL PANEL DE ADMINISTRACIÓN (js/admin/api.js)
 * ============================================================================
 * Encapsula todas las llamadas a /api/admin-* con manejo homogéneo de errores.
 */

async function requestJson(url, options = {}) {
  const res = await fetch(url, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Ocurrió un error al comunicarse con el servidor.');
    err.status = res.status;
    err.code = data.code || null;
    throw err;
  }

  return data;
}

export function fetchSessionStatus() {
  return requestJson('/api/admin-auth', { method: 'GET' });
}

export function loginAdmin({ username, password }) {
  return requestJson('/api/admin-auth', {
    method: 'POST',
    body: JSON.stringify({ username, password })
  });
}

export function logoutAdmin() {
  return requestJson('/api/admin-auth', { method: 'DELETE' });
}

export function fetchDashboardData() {
  return requestJson('/api/admin-dashboard', { method: 'GET' });
}

export function updateAdminRecord({ entity, id, crmStatus, fulfillmentStatus, ownerNotes }) {
  const payload = { entity, id };
  if (crmStatus !== undefined) payload.crmStatus = crmStatus;
  if (fulfillmentStatus !== undefined) payload.fulfillmentStatus = fulfillmentStatus;
  if (ownerNotes !== undefined) payload.ownerNotes = ownerNotes;

  return requestJson('/api/admin-record', {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

export function updateAdminInventory({ stock, storePaused, pauseMessage, prices }) {
  const payload = {};
  if (stock !== undefined) payload.stock = stock;
  if (storePaused !== undefined) payload.storePaused = storePaused;
  if (pauseMessage !== undefined) payload.pauseMessage = pauseMessage;
  if (prices !== undefined) payload.prices = prices;

  return requestJson('/api/admin-inventory', {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}
