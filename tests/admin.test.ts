/**
 * Tests for the Control Panel: encrypted vault, admin auth, and /api/admin routes.
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { AddressInfo } from 'net';
import type { Server } from 'http';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sitehub-admin-'));
process.env.DATA_DIR = dataDir;
process.env.ADMIN_PASSWORD = 'correct horse battery staple';
process.env.TOKEN_ENCRYPTION_KEY = 'test-encryption-key-0123456789abcdef';
delete process.env.SUPABASE_SERVICE_ROLE_KEY;
delete process.env.ANTHROPIC_API_KEY;

let server: Server;
let base = '';

before(async () => {
  const express = (await import('express')).default;
  const cookieParser = (await import('cookie-parser')).default;
  const { apiRouter } = await import('../server/apiRouter');
  const app = express();
  app.use(cookieParser());
  app.use(express.json());
  app.use('/api', apiRouter);
  await new Promise<void>(resolve => {
    server = app.listen(0, () => resolve());
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/admin`;
});

after(() => {
  server?.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

async function call(pathname: string, init: RequestInit & { cookie?: string } = {}) {
  const res = await fetch(base + pathname, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init.cookie ? { Cookie: init.cookie } : {}) },
  });
  const body: any = await res.json().catch(() => ({}));
  return { res, body };
}

async function login(): Promise<string> {
  const { res } = await call('/login', { method: 'POST', body: JSON.stringify({ password: 'correct horse battery staple' }) });
  assert.strictEqual(res.status, 200);
  const cookie = res.headers.get('set-cookie') || '';
  assert.match(cookie, /sh_admin=/);
  assert.match(cookie, /HttpOnly/i);
  return cookie.split(';')[0];
}

describe('Secrets vault crypto', () => {
  it('round-trips and rejects tampering', async () => {
    const { encryptValue, decryptValue } = await import('../server/admin/secretsVault');
    const key = Buffer.alloc(32, 7);
    const enc = encryptValue('sk-ant-secret', key);
    assert.notStrictEqual(enc, encryptValue('sk-ant-secret', key)); // random IV
    assert.strictEqual(decryptValue(enc, key), 'sk-ant-secret');
    const parts = enc.split(':');
    parts[3] = Buffer.from('tampered').toString('base64');
    assert.throws(() => decryptValue(parts.join(':'), key));
  });
});

describe('Admin auth tokens', () => {
  it('accepts fresh tokens and rejects expired or forged ones', async () => {
    const { createAdminToken, verifyAdminToken } = await import('../server/admin/adminAuth');
    const token = createAdminToken()!;
    assert.ok(verifyAdminToken(token));
    assert.ok(!verifyAdminToken(token, Date.now() + 13 * 60 * 60 * 1000));
    const [exp] = token.split('.');
    assert.ok(!verifyAdminToken(`${exp}.forged`));
    assert.ok(!verifyAdminToken(undefined));
  });
});

describe('Control Panel API', () => {
  it('reports session state and blocks unauthenticated access', async () => {
    const { body } = await call('/session');
    assert.deepStrictEqual(body, { adminConfigured: true, authenticated: false });
    const { res } = await call('/overview');
    assert.strictEqual(res.status, 401);
    const put = await call('/secrets/ANTHROPIC_API_KEY', { method: 'PUT', body: JSON.stringify({ value: 'x' }) });
    assert.strictEqual(put.res.status, 401);
  });

  it('rejects a wrong password', async () => {
    const { res } = await call('/login', { method: 'POST', body: JSON.stringify({ password: 'nope' }) });
    assert.strictEqual(res.status, 401);
  });

  it('saves an encrypted key, applies it, and removes it', async () => {
    const cookie = await login();

    const save = await call('/secrets/ANTHROPIC_API_KEY', {
      method: 'PUT',
      cookie,
      body: JSON.stringify({ value: 'sk-ant-test-1234' }),
    });
    assert.strictEqual(save.res.status, 200, JSON.stringify(save.body));
    assert.strictEqual(process.env.ANTHROPIC_API_KEY, 'sk-ant-test-1234');

    // Stored encrypted, never in plain text.
    const raw = fs.readFileSync(path.join(dataDir, 'secrets_vault.json'), 'utf8');
    assert.ok(!raw.includes('sk-ant-test-1234'));

    const { body } = await call('/overview', { cookie });
    const claude = body.secrets.find((s: any) => s.name === 'ANTHROPIC_API_KEY');
    assert.strictEqual(claude.source, 'panel');
    assert.strictEqual(claude.preview, '••••1234');
    assert.ok(!JSON.stringify(body).includes('sk-ant-test-1234'));

    const del = await call('/secrets/ANTHROPIC_API_KEY', { method: 'DELETE', cookie });
    assert.strictEqual(del.res.status, 200);
    assert.strictEqual(process.env.ANTHROPIC_API_KEY, undefined);
  });

  it('refuses names outside the allowlist', async () => {
    const cookie = await login();
    const { res } = await call('/secrets/SESSION_SECRET', { method: 'PUT', cookie, body: JSON.stringify({ value: 'x' }) });
    assert.strictEqual(res.status, 400);
  });

  it('validates and applies settings', async () => {
    const cookie = await login();
    const bad = await call('/settings', { method: 'PUT', cookie, body: JSON.stringify({ CLAUDE_MODEL: 'gpt-4o' }) });
    assert.strictEqual(bad.res.status, 400);
    const good = await call('/settings', {
      method: 'PUT',
      cookie,
      body: JSON.stringify({ CLAUDE_MODEL: 'claude-opus-5-5', AI_RATE_LIMIT_PER_HOUR: 50, ALLOW_NON_CLAUDE_PROVIDERS: false }),
    });
    assert.strictEqual(good.res.status, 200, JSON.stringify(good.body));
    const { body } = await call('/overview', { cookie });
    assert.strictEqual(body.settings.CLAUDE_MODEL, 'claude-opus-5-5');
    assert.strictEqual(body.usage.limitPerHour, 50);
  });

  it('locks out after repeated wrong passwords', async () => {
    let last = 0;
    for (let i = 0; i < 6; i++) {
      const { res } = await call('/login', { method: 'POST', body: JSON.stringify({ password: 'wrong' }) });
      last = res.status;
    }
    assert.strictEqual(last, 429);
  });
});
