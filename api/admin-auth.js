/**
 * ============================================================================
 * /api/admin-auth — Gestión de sesión del Panel de Administración
 * ============================================================================
 *  - GET    : consulta si existe una sesión válida y cómo está configurado el acceso
 *  - POST   : valida credenciales y emite cookie HttpOnly firmada (HMAC-SHA256)
 *  - DELETE : cierra sesión limpiando la cookie
 */
import {
  assertSameOriginAdminMutation,
  clearAdminSessionCookie,
  clearFailedLoginAttempts,
  createAdminSessionToken,
  getAdminAuthConfig,
  getAdminSessionFromRequest,
  getClientIp,
  isLoginRateLimited,
  recordFailedLoginAttempt,
  setAdminSessionCookie,
  verifyAdminCredentials
} from '../lib/admin-auth.js';
import { readJsonBody, sendJson } from '../lib/security.js';

export default async function handler(req, res) {
  if (req.method === 'GET') {
    const cfg = getAdminAuthConfig();
    const session = getAdminSessionFromRequest(req);
    return sendJson(res, 200, {
      authenticated: Boolean(session),
      user: session?.sub || null,
      configured: cfg.configured,
      requiresUsername: cfg.requiresUsername,
      usingLocalDefault: cfg.usingLocalDefault
    });
  }

  if (req.method === 'DELETE') {
    if (!assertSameOriginAdminMutation(req, res)) return;
    clearAdminSessionCookie(res, req);
    return sendJson(res, 200, { ok: true });
  }

  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  if (!assertSameOriginAdminMutation(req, res)) return;

  const clientIp = getClientIp(req);
  if (isLoginRateLimited(clientIp)) {
    return sendJson(res, 429, {
      error: 'Demasiados intentos fallidos. Esperá unos minutos antes de volver a intentar.'
    });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    if (err.message === 'PAYLOAD_TOO_LARGE') {
      return sendJson(res, 413, { error: 'Solicitud demasiado grande.' });
    }
    return sendJson(res, 400, { error: 'Cuerpo de solicitud inválido.' });
  }

  const check = verifyAdminCredentials({
    username: body?.username,
    password: body?.password
  });

  if (!check.ok) {
    if (check.reason === 'not_configured') {
      return sendJson(res, 503, {
        error: 'El panel todavía no tiene clave configurada. Definí ADMIN_PASSWORD en las variables de entorno de Vercel.'
      });
    }
    recordFailedLoginAttempt(clientIp);
    return sendJson(res, 401, { error: 'Usuario o clave incorrectos. Revisá los datos e intentá nuevamente.' });
  }

  clearFailedLoginAttempts(clientIp);
  const token = createAdminSessionToken(check.user);
  setAdminSessionCookie(res, token, req);

  return sendJson(res, 200, {
    ok: true,
    user: check.user
  });
}
