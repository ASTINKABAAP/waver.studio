import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken | { uid: string; email: string; authType: 'password' };
}

export const PRIMARY_ADMIN_EMAIL = 'weaverstudio4@gmail.com';
export const ADMIN_SESSION_COOKIE_NAME = 'wvr_adm_session';
export const CUSTOMER_SESSION_COOKIE_NAME = 'wvr_cust_session';
const DEFAULT_ADMIN_EMAILS = [PRIMARY_ADMIN_EMAIL];
const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

export interface CustomerAuthRequest extends Request {
  customer?: {
    id: number;
    email: string;
  };
}

function getSessionSecret(): string {
  const explicit = process.env['ADMIN_SESSION_SECRET']?.trim();
  if (explicit) return explicit;
  const seedMaterial = [
    process.env['ADMIN_PASSWORD']?.trim(),
    process.env['SQL_ADMIN_PASSWORD']?.trim(),
  ]
    .filter(Boolean)
    .join('|');
  if (seedMaterial) {
    return crypto
      .createHash('sha256')
      .update(`weaver-admin-session-v1:${seedMaterial}`)
      .digest('hex');
  }
  return EPHEMERAL_SESSION_SECRET;
}

function getCustomerSessionSecret(): string {
  const explicit = process.env['CUSTOMER_SESSION_SECRET']?.trim() || process.env['ADMIN_SESSION_SECRET']?.trim();
  if (explicit) return explicit;
  const seedMaterial = [
    process.env['SQL_ADMIN_PASSWORD']?.trim(),
    process.env['ADMIN_PASSWORD']?.trim(),
  ]
    .filter(Boolean)
    .join('|');
  if (seedMaterial) {
    return crypto
      .createHash('sha256')
      .update(`weaver-customer-session-v1:${seedMaterial}`)
      .digest('hex');
  }
  return EPHEMERAL_SESSION_SECRET;
}

export function extractCookieToken(
  cookieHeader?: string,
  cookieName = ADMIN_SESSION_COOKIE_NAME,
): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const part of pairs) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === cookieName) {
      const val = part.slice(idx + 1).trim();
      return val ? decodeURIComponent(val) : null;
    }
  }
  return null;
}

export function getAllowedAdminEmails(): string[] {
  const configured = process.env['ADMIN_EMAILS'] || process.env['ADMIN_NOTIFICATION_EMAIL'] || '';
  const fromEnv = configured
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return Array.from(new Set([...DEFAULT_ADMIN_EMAILS, ...fromEnv]));
}

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const allowed = getAllowedAdminEmails();
  return allowed.includes(email.trim().toLowerCase());
}

export function hashAdminPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyAdminPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derived, expectedBuf);
  } catch {
    return false;
  }
}

export const hashPassword = hashAdminPassword;
export const verifyPassword = verifyAdminPassword;

export function verifyEnvAdminPassword(candidate: string): boolean {
  const configured = process.env['ADMIN_PASSWORD']?.trim();
  if (!configured) return false;
  const a = crypto.createHash('sha256').update(candidate).digest();
  const b = crypto.createHash('sha256').update(configured).digest();
  return crypto.timingSafeEqual(a, b);
}

export function createAdminSessionToken(email: string, ttlMs = 12 * 60 * 60 * 1000): string {
  const payload = Buffer.from(
    JSON.stringify({
      email: email.trim().toLowerCase(),
      exp: Date.now() + ttlMs,
    }),
    'utf8',
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  return `wvr_adm.${payload}.${sig}`;
}

export function verifyAdminSessionToken(token: string): { email: string } | null {
  if (!token.startsWith('wvr_adm.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest('base64url');

  const a = Buffer.from(expectedSig, 'utf8');
  const b = Buffer.from(sigB64, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      email?: string;
      exp?: number;
    };
    if (!parsed.email || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    if (!isAdminEmail(parsed.email)) {
      return null;
    }
    return { email: parsed.email };
  } catch {
    return null;
  }
}

export function createCustomerSessionToken(
  customerId: number,
  email: string,
  ttlMs = 30 * 24 * 60 * 60 * 1000,
): string {
  const payload = Buffer.from(
    JSON.stringify({
      cid: customerId,
      email: email.trim().toLowerCase(),
      exp: Date.now() + ttlMs,
    }),
    'utf8',
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getCustomerSessionSecret())
    .update(payload)
    .digest('base64url');
  return `wvr_cust.${payload}.${sig}`;
}

export function verifyCustomerSessionToken(token: string): { id: number; email: string } | null {
  if (!token.startsWith('wvr_cust.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', getCustomerSessionSecret())
    .update(payloadB64)
    .digest('base64url');

  const a = Buffer.from(expectedSig, 'utf8');
  const b = Buffer.from(sigB64, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      cid?: number;
      email?: string;
      exp?: number;
    };
    if (!parsed.cid || !Number.isInteger(parsed.cid) || !parsed.email || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return { id: parsed.cid, email: parsed.email };
  } catch {
    return null;
  }
}

export function hasTrustedMutationHeaders(req: Request): boolean {
  const xRequestedWith = req.headers['x-requested-with'];
  if (typeof xRequestedWith === 'string' && xRequestedWith.trim().length > 0) {
    return true;
  }
  const origin = req.headers.origin;
  const expectedHost = (req.headers['x-forwarded-host'] as string) || req.get('host');
  if (!origin || !expectedHost) return false;
  try {
    const parsed = new URL(origin);
    return parsed.host === expectedHost;
  } catch {
    return false;
  }
}

export function extractCustomerSessionFromRequest(req: Request): { id: number; email: string } | null {
  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length).trim()
      : '';
  const cookieToken = extractCookieToken(req.headers.cookie, CUSTOMER_SESSION_COOKIE_NAME);

  if (bearerToken && bearerToken.startsWith('wvr_cust.')) {
    return verifyCustomerSessionToken(bearerToken);
  }
  if (cookieToken) {
    const session = verifyCustomerSessionToken(cookieToken);
    if (!session) return null;
    if (
      ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase()) &&
      !hasTrustedMutationHeaders(req)
    ) {
      return null;
    }
    return session;
  }
  return null;
}

export const requireCustomerAuth = (
  req: CustomerAuthRequest,
  res: Response,
  next: NextFunction,
): void => {
  const session = extractCustomerSessionFromRequest(req);
  if (!session) {
    res.status(401).json({ error: 'Please log in or register an account before placing an order.' });
    return;
  }
  req.customer = session;
  next();
};

export function isLikelyFirebaseJwt(token: string): boolean {
  if (!token || token.startsWith('wvr_adm.') || token.startsWith('wvr_cust.')) return false;
  return /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token);
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length).trim()
      : '';
  const cookieToken = extractCookieToken(req.headers.cookie);
  const token = bearerToken || cookieToken || '';

  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Missing token' });
    return;
  }

  // Support signed password-based admin session tokens
  if (token.startsWith('wvr_adm.')) {
    const sessionAdmin = verifyAdminSessionToken(token);
    if (!sessionAdmin) {
      res.status(401).json({ error: 'Unauthorized: Invalid or expired admin session' });
      return;
    }
    req.user = {
      uid: `admin:${sessionAdmin.email}`,
      email: sessionAdmin.email,
      authType: 'password',
    };
    next();
    return;
  }

  if (!isLikelyFirebaseJwt(token)) {
    res.status(401).json({ error: 'Unauthorized: Invalid token format' });
    return;
  }

  try {
    req.user = await adminAuth.verifyIdToken(token);
    next();
    return;
  } catch (error) {
    const code = (error as { code?: string })?.code || 'unknown';
    console.warn(`Admin Firebase token rejected (${code})`);
    res.status(401).json({ error: 'Unauthorized: Invalid or expired token' });
    return;
  }
};

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  await requireAuth(req, res, () => {
    const email = req.user?.email;
    const isPasswordSession = 'authType' in (req.user || {});
    const emailVerified = isPasswordSession || (req.user as DecodedIdToken)?.email_verified !== false;
    if (!emailVerified || !isAdminEmail(email)) {
      res.status(403).json({
        error: 'Forbidden: This account does not have WEAVER admin access.',
      });
      return;
    }
    next();
  });
};
