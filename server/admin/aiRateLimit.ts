/**
 * Per-IP rate limiter for paid AI endpoints, with usage counters for the Control Panel.
 * The limit is read on every request, so changing AI_RATE_LIMIT_PER_HOUR from the
 * Control Panel takes effect without a restart. Counters are per server instance.
 */

import { NextFunction, Request, Response } from 'express';
import { clientIp } from './adminAuth.js';

const WINDOW_MS = 60 * 60 * 1000;
const hits = new Map<string, number[]>();
const startedAt = Date.now();
let totalSinceStart = 0;
let blockedSinceStart = 0;

export function currentAiLimit(): number {
  return Math.max(1, parseInt(process.env.AI_RATE_LIMIT_PER_HOUR || '20', 10) || 20);
}

export function aiRateLimit(req: Request, res: Response, next: NextFunction) {
  if (req.method !== 'POST') return next();
  const limit = currentAiLimit();
  const ip = clientIp(req);
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter(t => now - t < WINDOW_MS);
  if (recent.length >= limit) {
    blockedSinceStart++;
    const retryAfter = Math.ceil((WINDOW_MS - (now - recent[0])) / 1000);
    res.setHeader('Retry-After', String(retryAfter));
    return res.status(429).json({
      success: false,
      error: `Rate limit reached (${limit} AI requests/hour). Try again in ${Math.ceil(retryAfter / 60)} min.`,
    });
  }
  recent.push(now);
  hits.set(ip, recent);
  totalSinceStart++;
  if (hits.size > 5000) {
    for (const [k, v] of hits) if (!v.some(t => now - t < WINDOW_MS)) hits.delete(k);
  }
  next();
}

export function aiUsageStats(now = Date.now()) {
  let lastHour = 0;
  let visitors = 0;
  for (const times of hits.values()) {
    const n = times.filter(t => now - t < WINDOW_MS).length;
    if (n > 0) {
      visitors++;
      lastHour += n;
    }
  }
  return {
    requestsLastHour: lastHour,
    visitorsLastHour: visitors,
    requestsSinceStart: totalSinceStart,
    blockedSinceStart,
    limitPerHour: currentAiLimit(),
    instanceStartedAt: new Date(startedAt).toISOString(),
  };
}
