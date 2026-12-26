/**
 * ============================================================================
 * TEQUECLUB · AUTENTICACIÓN Y SESIÓN DEL PANEL DE ADMINISTRACIÓN
 * ============================================================================
 * Autenticación stateless con cookie HttpOnly firmada por HMAC-SHA256.
 * Sin dependencias externas ni tablas extra de sesiones.
 *
 * Variables de entorno:
 *  - ADMIN_PASSWORD        (obligatoria en producción / Vercel)
 *  - ADMIN_USERNAME        (opcional; si se define, el login pide usuario + clave)
 *  - ADMIN_SESSION_SECRET  (opcional; si no se define se deriva de secretos del servidor)
 */
import crypto from 'node:crypto';
import { sendJson } from './security.js';

export const ADMIN_SESSION_COOKIE = 'tequeclub_admin_session';
const SESSION_TTL_SECONDS = 12 * 60 * 60; // 12 horas
const MAX_FAILED_ATTEMPTS = 10;
const RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutos
const LOCAL_DEV_FALLBACK_PASSWORD = 'tequeclub-dev';

// Rate limit simple en memoria por IP (protección básica contra fuerza bruta)
const failedLoginAttempts = new Map();

function isProductionEnv() {
  return process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
}

/**
 * Devuelve la configuración activa del acceso admin.
 * En desarrollo local sin ADMIN_PASSWORD habilita una clave temporal de prueba;
 * en producción exige siempre ADMIN_PASSWORD configurada en Vercel.
 */
export function getAdminAuthConfig() {
  const configuredPassword = String(process.env.ADMIN_PASSWORD || '').trim();
  const configuredUsername = String(process.env.ADMIN_USERNAME || '').trim();
  const prod = isProductionEnv();

  if (configuredPassword) {
    return {
      configured: true,
      usingLocalDefault: false,
      requiresUsername: configuredUsername.length > 0,
      username: configuredUsername,
      password: configuredPassword
    };
  }

  if (!prod) {
    return {
      configured: true,
      usingLocalDefault: true,
      requiresUsername: configuredUsername.length > 0,
      username: configuredUsername,
      password: LOCAL_DEV_FALLBACK_PASSWORD
    };
  }

  return {
    configured: false,
    usingLocalDefault: false,
    requiresUsername: configuredUsername.length > 0,
    username: configuredUsername,
    password: ''
  };
}

function getSigningKey() {
  const cfg = getAdminAuthConfig();
  const baseSecret =
    process.env.ADMIN_SESSION_SECRET ||
    `${cfg.password}:${process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.MP_WEBHOOK_SECRET || 'tequeclub-admin-salt'}`;

  return crypto
    .createHash('sha256')
    .update(`tequeclub-admin-session-v1:${baseSecret}`)
    .digest();
}

/**
 * Comparación en tiempo constante usando digest SHA-256 para no filtrar longitud.
 */
function timingSafeTextMatch(input, expected) {
  const hashA = crypto.createHash('sha256').update(String(input || '')).digest();
  const hashB = crypto.createHash('sha256').update(String(expected || '')).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * Valida credenciales contra la configuración del entorno.
 */
export function verifyAdminCredentials({ username = '', password = '' } = {}) {
  const cfg = getAdminAuthConfig();
  if (!cfg.configured) {
    return { ok: false, reason: 'not_configured' };
  }

  const cleanPass = String(password || '');
  if (!cleanPass) {
    return { ok: false, reason: 'invalid_credentials' };
  }

  if (cfg.requiresUsername) {
    const cleanUser = String(username || '').trim().toLowerCase();
    const expectedUser = cfg.username.toLowerCase();
    if (!timingSafeTextMatch(cleanUser, expectedUser)) {
      return { ok: false, reason: 'invalid_credentials' };
    }
  }

  if (!timingSafeTextMatch(cleanPass, cfg.password)) {
    return { ok: false, reason: 'invalid_credentials' };
  }

  return {
    ok: true,
    user: cfg.requiresUsername ? cfg.username : 'Administración'
  };
}

/**
 * Crea un token de sesión firmado HMAC-SHA256 con vencimiento.
 */
export function createAdminSessionToken(user = 'Administración', nowMs = Date.now()) {
  const exp = Math.floor(nowMs / 1000) + SESSION_TTL_SECONDS;
  const payload = {
    sub: String(user || 'Administración'),
    iat: Math.floor(nowMs / 1000),
    exp,
    nonce: crypto.randomBytes(8).toString('hex')
  };

  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSigningKey())
    .update(encodedPayload)
    .digest('base64url');

  return `${encodedPayload}.${signature}`;
}

/**
 * Verifica firma y vencimiento de un token de sesión.
 */
export function verifyAdminSessionToken(token, nowMs = Date.now()) {
  if (!token || typeof token !== 'string') return null;

  const cfg = getAdminAuthConfig();
  if (!cfg.configured) return null;

  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx === token.length - 1) return null;

  const encodedPayload = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);

  const expectedSig = crypto
    .createHmac('sha256', getSigningKey())
    .update(encodedPayload)
    .digest('base64url');

  const bufProvided = Buffer.from(providedSig);
  const bufExpected = Buffer.from(expectedSig);
  if (bufProvided.length !== bufExpected.length || !crypto.timingSafeEqual(bufProvided, bufExpected)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
    if (!payload || typeof payload.exp !== 'number') return null;
    if (Math.floor(nowMs / 1000) >= payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader) {
  const result = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return result;

  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

export function getAdminSessionFromRequest(req) {
  const cookies = parseCookies(req?.headers?.cookie || '');
  const token = cookies[ADMIN_SESSION_COOKIE];
  return verifyAdminSessionToken(token);
}

function shouldUseSecureCookie(req) {
  if (isProductionEnv()) return true;
  const proto = String(req?.headers?.['x-forwarded-proto'] || '').toLowerCase();
  return proto === 'https';
}

export function setAdminSessionCookie(res, token, req) {
  const attributes = [
    `${ADMIN_SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_TTL_SECONDS}`
  ];
  if (shouldUseSecureCookie(req)) {
    attributes.push('Secure');
  }
  res.setHeader('Set-Cookie', attributes.join('; '));
}

export function clearAdminSessionCookie(res, req) {
  const attributes = [
    `${ADMIN_SESSION_COOKIE}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0'
  ];
  if (shouldUseSecureCookie(req)) {
    attributes.push('Secure');
  }
  res.setHeader('Set-Cookie', attributes.join('; '));
}

/**
 * Defensa adicional contra CSRF en endpoints mutadores de administración.
 * Complementa la cookie HttpOnly + SameSite=Lax bloqueando explícitamente
 * solicitudes marcadas como cross-site por el navegador.
 */
export function assertSameOriginAdminMutation(req, res) {
  const fetchSite = String(req?.headers?.['sec-fetch-site'] || '').toLowerCase();
  if (fetchSite === 'cross-site') {
    sendJson(res, 403, { error: 'Solicitud bloqueada por política de origen.' });
    return false;
  }
  return true;
}

/**
 * Helper reutilizable para proteger endpoints /api/admin-*.
 * Si la sesión no es válida responde 401 y devuelve null.
 */
export function requireAdminSession(req, res) {
  const session = getAdminSessionFromRequest(req);
  if (!session) {
    sendJson(res, 401, { error: 'Tu sesión venció o no iniciaste sesión. Ingresá nuevamente.' });
    return null;
  }
  return session;
}

/* --- Rate limit básico para intentos fallidos de login --- */

export function getClientIp(req) {
  const forwarded = String(req?.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  return forwarded || req?.socket?.remoteAddress || 'unknown';
}

export function isLoginRateLimited(ip, nowMs = Date.now()) {
  const entry = failedLoginAttempts.get(ip);
  if (!entry) return false;
  if (nowMs - entry.windowStart > RATE_WINDOW_MS) {
    failedLoginAttempts.delete(ip);
    return false;
  }
  return entry.count >= MAX_FAILED_ATTEMPTS;
}

export function recordFailedLoginAttempt(ip, nowMs = Date.now()) {
  const entry = failedLoginAttempts.get(ip);
  if (!entry || nowMs - entry.windowStart > RATE_WINDOW_MS) {
    failedLoginAttempts.set(ip, { count: 1, windowStart: nowMs });
    return;
  }
  entry.count += 1;
}

export function clearFailedLoginAttempts(ip) {
  failedLoginAttempts.delete(ip);
}
