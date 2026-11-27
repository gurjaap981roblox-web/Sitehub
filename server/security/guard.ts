/**
 * Owner login, rate limiting and daily AI budget guard.
 * SiteHub runs in single-owner mode: only the person who knows ADMIN_PASSPHRASE
 * can use AI, publish, or push to GitHub.
 */

import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { getServerConfig } from '../config';

const COOKIE = 'sitehub_owner';
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;

function sign(value: string): string {
  return crypto.createHmac('sha256', getServerConfig().sessionSecret).update(value).digest('hex');
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

export function createOwnerToken(now = Date.now()): string {
  const exp = String(now + SESSION_MS);
  return `${exp}.${sign(`owner.${exp}`)}`;
}

export function verifyOwnerToken(token: string | undefined, now = Date.now()): boolean {
  if (!token) return false;
  const [exp, sig] = token.split('.');
  if (!exp || !sig || Number(exp) < now) return false;
  return safeEqual(sig, sign(`owner.${exp}`));
}

export function isOwner(req: Request): boolean {
  return verifyOwnerToken(req.cookies?.[COOKIE]);
}

/** Blocks the request unless the owner is logged in. */
export function requireOwner(req: Request, res: Response, next: NextFunction) {
  const { adminPassphrase, isProduction } = getServerConfig();
  if (!adminPassphrase) {
    if (isProduction) {
      return res.status(503).json({
        error: 'ADMIN_PASSPHRASE is not set on the server. Set it in the Render dashboard.',
      });
    }
    return next(); // local development without a passphrase
  }
  if (isOwner(req)) return next();
  return res.status(401).json({ error: 'Owner login required.', code: 'AUTH_REQUIRED' });
}

// ---------- rate limiting (in-memory, per IP) ----------

interface Bucket {
  count: number;
  resetAt: number;
}

export function rateLimit(max: number, windowMs: number, label = 'requests') {
  const buckets = new Map<string, Bucket>();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const ip = req.ip || 'unknown';
    let b = buckets.get(ip);
    if (!b || b.resetAt < now) {
      b = { count: 0, resetAt: now + windowMs };
      buckets.set(ip, b);
    }
    b.count += 1;
    if (buckets.size > 5000) {
      for (const [k, v] of buckets) if (v.resetAt < now) buckets.delete(k);
    }
    if (b.count > max) {
      res.setHeader('Retry-After', String(Math.ceil((b.resetAt - now) / 1000)));
      return res.status(429).json({ error: `Too many ${label}. Try again later.` });
    }
    next();
  };
}

// ---------- daily AI budget ----------

let budgetDay = '';
let spentUsd = 0;

function today() {
  return new Date().toISOString().slice(0, 10);
}

function rollDay() {
  if (budgetDay !== today()) {
    budgetDay = today();
    spentUsd = 0;
  }
}

export function getBudgetStatus() {
  rollDay();
  const limit = getServerConfig().dailyBudgetUsd;
  return { day: budgetDay, spentUsd: Number(spentUsd.toFixed(4)), limitUsd: limit, remainingUsd: Math.max(0, limit - spentUsd) };
}

export function recordSpend(costUsd: number) {
  rollDay();
  spentUsd += costUsd;
}

/** Stops AI routes once today's estimated spend reaches DAILY_BUDGET_USD. */
export function enforceBudget(_req: Request, res: Response, next: NextFunction) {
  const s = getBudgetStatus();
  if (s.spentUsd >= s.limitUsd) {
    return res.status(429).json({
      error: `Daily AI budget of $${s.limitUsd} reached. Raise DAILY_BUDGET_USD or wait until tomorrow (UTC).`,
      code: 'BUDGET_EXCEEDED',
    });
  }
  next();
}

// ---------- login routes ----------

const loginLimiter = rateLimit(8, 15 * 60 * 1000, 'login attempts');

export function loginHandler(req: Request, res: Response) {
  const { adminPassphrase } = getServerConfig();
  if (!adminPassphrase) {
    return res.status(503).json({ error: 'ADMIN_PASSPHRASE is not configured on the server.' });
  }
  const given = typeof req.body?.passphrase === 'string' ? req.body.passphrase : '';
  if (!safeEqual(given, adminPassphrase)) {
    return res.status(401).json({ error: 'Wrong passphrase.' });
  }
  res.cookie(COOKIE, createOwnerToken(), {
    httpOnly: true,
    secure: getServerConfig().isProduction,
    sameSite: 'lax',
    maxAge: SESSION_MS,
  });
  res.json({ success: true });
}

export function logoutHandler(_req: Request, res: Response) {
  res.clearCookie(COOKIE);
  res.json({ success: true });
}

export function meHandler(req: Request, res: Response) {
  const { adminPassphrase } = getServerConfig();
  res.json({
    authenticated: !adminPassphrase ? !getServerConfig().isProduction : isOwner(req),
    loginRequired: Boolean(adminPassphrase) || getServerConfig().isProduction,
    budget: isOwner(req) || !adminPassphrase ? getBudgetStatus() : undefined,
  });
}

export const loginRateLimiter = loginLimiter;
