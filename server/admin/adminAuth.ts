/**
 * Admin authentication for the Control Panel.
 *
 * The owner sets ADMIN_PASSWORD on the host. Logging in sets an httpOnly cookie holding
 * an expiry timestamp and an HMAC over it. The HMAC key is derived from the password, so
 * tokens keep working across serverless instances and restarts, and changing the
 * password logs every session out.
 */

import { createHash, createHmac, timingSafeEqual } from 'crypto';
import { NextFunction, Request, Response } from 'express';

export const ADMIN_COOKIE = 'sh_admin';
const SESSION_MS = 12 * 60 * 60 * 1000;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 5;

const loginAttempts = new Map<string, number[]>();

export function adminPasswordConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD?.trim());
}

function signingKey(): Buffer | null {
  const pw = process.env.ADMIN_PASSWORD?.trim();
  if (!pw) return null;
  return createHash('sha256').update(`sitehub-admin-session:${pw}`).digest();
}

function sign(exp: number, key: Buffer): string {
  return createHmac('sha256', key).update(String(exp)).digest('base64url');
}

function safeEqual(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function checkPassword(candidate: string): boolean {
  const pw = process.env.ADMIN_PASSWORD?.trim();
  if (!pw || typeof candidate !== 'string') return false;
  return safeEqual(candidate, pw);
}

export function createAdminToken(now = Date.now()): string | null {
  const key = signingKey();
  if (!key) return null;
  const exp = now + SESSION_MS;
  return `${exp}.${sign(exp, key)}`;
}

export function verifyAdminToken(token: string | undefined, now = Date.now()): boolean {
  const key = signingKey();
  if (!key || !token) return false;
  const [expStr, sig] = token.split('.');
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < now || !sig) return false;
  return safeEqual(sig, sign(exp, key));
}

export function clientIp(req: Request): string {
  return (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || 'unknown';
}

/** Returns seconds to wait when the IP has too many recent failed logins, else 0. */
export function loginBlockedFor(ip: string, now = Date.now()): number {
  const recent = (loginAttempts.get(ip) || []).filter(t => now - t < LOGIN_WINDOW_MS);
  loginAttempts.set(ip, recent);
  if (recent.length < MAX_LOGIN_ATTEMPTS) return 0;
  return Math.ceil((LOGIN_WINDOW_MS - (now - recent[0])) / 1000);
}

export function recordFailedLogin(ip: string, now = Date.now()): void {
  const recent = (loginAttempts.get(ip) || []).filter(t => now - t < LOGIN_WINDOW_MS);
  recent.push(now);
  loginAttempts.set(ip, recent);
}

export function clearFailedLogins(ip: string): void {
  loginAttempts.delete(ip);
}

export function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'strict' as const,
    secure: process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL),
    maxAge: SESSION_MS,
    path: '/api',
  };
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!adminPasswordConfigured()) {
    return res.status(503).json({ success: false, error: 'Set ADMIN_PASSWORD on the host to enable the Control Panel.' });
  }
  if (!verifyAdminToken(req.cookies?.[ADMIN_COOKIE])) {
    return res.status(401).json({ success: false, error: 'Admin login required.' });
  }
  next();
}
