/**
 * Control Panel API (/api/admin/*). Everything except session/login/logout
 * requires a valid admin cookie.
 */

import { Router } from 'express';
import {
  ADMIN_COOKIE,
  adminPasswordConfigured,
  checkPassword,
  clearFailedLogins,
  clientIp,
  cookieOptions,
  createAdminToken,
  loginBlockedFor,
  recordFailedLogin,
  requireAdmin,
  verifyAdminToken,
} from './adminAuth.js';
import { isVaultField, secretsVault, VAULT_FIELDS } from './secretsVault.js';
import { aiUsageStats } from './aiRateLimit.js';
import { AiRouter } from '../ai/router.js';
import { AiProviderRegistry } from '../ai/providers.js';
import { getServerConfig } from '../config.js';
import { checkDatabaseHealth } from '../storage/postgres.js';

export const adminRouter = Router();

const CLAUDE_MODELS = ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5'];

function hostName(): string {
  if (process.env.VERCEL) return 'Vercel';
  if (process.env.RENDER) return 'Render';
  return 'Self-hosted / local';
}

adminRouter.get('/session', (req, res) => {
  res.json({
    adminConfigured: adminPasswordConfigured(),
    authenticated: verifyAdminToken(req.cookies?.[ADMIN_COOKIE]),
  });
});

adminRouter.post('/login', (req, res) => {
  if (!adminPasswordConfigured()) {
    return res.status(503).json({ success: false, error: 'Set ADMIN_PASSWORD on the host to enable the Control Panel.' });
  }
  const ip = clientIp(req);
  const wait = loginBlockedFor(ip);
  if (wait > 0) {
    res.setHeader('Retry-After', String(wait));
    return res.status(429).json({ success: false, error: `Too many attempts. Try again in ${Math.ceil(wait / 60)} min.` });
  }
  if (!checkPassword(req.body?.password)) {
    recordFailedLogin(ip);
    return res.status(401).json({ success: false, error: 'Wrong password.' });
  }
  clearFailedLogins(ip);
  res.cookie(ADMIN_COOKIE, createAdminToken(), cookieOptions());
  res.json({ success: true });
});

adminRouter.post('/logout', (req, res) => {
  const { maxAge: _maxAge, ...opts } = cookieOptions();
  res.clearCookie(ADMIN_COOKIE, opts);
  res.json({ success: true });
});

adminRouter.use(requireAdmin);

adminRouter.get('/overview', async (req, res) => {
  await secretsVault.refresh(true);
  const config = getServerConfig();
  const database = await checkDatabaseHealth();
  const entries = secretsVault.status();
  const env = (name: string) => Boolean(process.env[name]?.trim());
  res.json({
    success: true,
    server: {
      host: hostName(),
      node: process.version,
      mode: config.appMode,
      appBaseUrl: config.appBaseUrl,
      uptimeSeconds: Math.round(process.uptime()),
      time: new Date().toISOString(),
    },
    database,
    vault: {
      backend: secretsVault.backendName,
      persistent: secretsVault.isPersistent,
      encryptionReady: secretsVault.canEncrypt,
      lastError: secretsVault.lastError,
    },
    checks: [
      { id: 'claude', label: 'Claude API key', ok: env('ANTHROPIC_API_KEY'), hint: 'Add it under API Keys below.' },
      { id: 'admin', label: 'Admin password', ok: true, hint: '' },
      { id: 'encryption', label: 'Encryption key (TOKEN_ENCRYPTION_KEY)', ok: env('TOKEN_ENCRYPTION_KEY') || env('SECRETS_ENCRYPTION_KEY'), hint: 'Set it on the host so saved keys and GitHub tokens survive restarts.' },
      { id: 'session', label: 'Session secret (SESSION_SECRET)', ok: env('SESSION_SECRET'), hint: 'Set it on the host so logins survive restarts.' },
      {
        id: 'database',
        label: 'Neon database (DATABASE_URL)',
        ok: database.driver === 'postgres' && database.connected && !database.error,
        hint: database.driver === 'file'
          ? 'Set DATABASE_URL to your Neon connection string so keys, logins and site data persist.'
          : `Database error: ${database.error || 'not connected'}`,
      },
      { id: 'github', label: 'GitHub OAuth', ok: config.isGitHubConfigured, hint: 'Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET to enable Save to GitHub.' },
    ],
    secrets: entries.filter(e => e.kind === 'secret'),
    settings: {
      CLAUDE_MODEL: AiProviderRegistry.defaultClaudeModel(),
      AI_RATE_LIMIT_PER_HOUR: aiUsageStats().limitPerHour,
      ALLOW_NON_CLAUDE_PROVIDERS: AiProviderRegistry.nonClaudeAllowed(),
      sources: Object.fromEntries(entries.filter(e => e.kind === 'setting').map(e => [e.name, e.source])),
      claudeModels: CLAUDE_MODELS,
    },
    usage: aiUsageStats(),
  });
});

adminRouter.put('/secrets/:name', async (req, res) => {
  const { name } = req.params;
  const field = VAULT_FIELDS.find(f => f.name === name);
  if (!field || field.kind !== 'secret') return res.status(400).json({ success: false, error: 'Unknown key name.' });
  try {
    await secretsVault.set(name, String(req.body?.value ?? ''));
    res.json({ success: true });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

adminRouter.delete('/secrets/:name', async (req, res) => {
  const { name } = req.params;
  if (!isVaultField(name)) return res.status(400).json({ success: false, error: 'Unknown key name.' });
  try {
    await secretsVault.remove(name);
    res.json({ success: true });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

adminRouter.post('/secrets/:name/test', async (req, res) => {
  const { name } = req.params;
  const provider = secretsVault.testProviderFor(name);
  if (!provider) return res.status(400).json({ success: false, error: 'This key cannot be tested.' });
  await secretsVault.refresh();
  const value = process.env[name]?.trim();
  if (!value) return res.json({ success: false, latencyMs: 0, message: 'No key is set.' });
  try {
    res.json(await AiRouter.testKey(provider, value));
  } catch (err: any) {
    res.json({ success: false, latencyMs: 0, message: err.message });
  }
});

adminRouter.put('/settings', async (req, res) => {
  const body = req.body || {};
  const updates: [string, string][] = [];

  if (body.CLAUDE_MODEL !== undefined) {
    const model = String(body.CLAUDE_MODEL).trim();
    if (!/^claude-[a-z0-9.-]{1,60}$/.test(model)) {
      return res.status(400).json({ success: false, error: 'Model must be a Claude model ID, e.g. claude-sonnet-5-5.' });
    }
    updates.push(['CLAUDE_MODEL', model]);
  }
  if (body.AI_RATE_LIMIT_PER_HOUR !== undefined) {
    const n = Number(body.AI_RATE_LIMIT_PER_HOUR);
    if (!Number.isInteger(n) || n < 1 || n > 10000) {
      return res.status(400).json({ success: false, error: 'Rate limit must be a whole number from 1 to 10000.' });
    }
    updates.push(['AI_RATE_LIMIT_PER_HOUR', String(n)]);
  }
  if (body.ALLOW_NON_CLAUDE_PROVIDERS !== undefined) {
    updates.push(['ALLOW_NON_CLAUDE_PROVIDERS', body.ALLOW_NON_CLAUDE_PROVIDERS === true || body.ALLOW_NON_CLAUDE_PROVIDERS === 'true' ? 'true' : 'false']);
  }

  try {
    for (const [name, value] of updates) await secretsVault.set(name, value);
    res.json({ success: true });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});
