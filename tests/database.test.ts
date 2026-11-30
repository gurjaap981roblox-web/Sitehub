/**
 * Postgres (Neon) persistence tests, run against PGlite: real Postgres compiled to WASM,
 * so the migrations and every query are executed by an actual Postgres engine.
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { AddressInfo } from 'net';
import type { Server } from 'http';
import { PGlite } from '@electric-sql/pglite';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sitehub-db-'));
process.env.DATA_DIR = dataDir;
process.env.DATABASE_URL = 'postgresql://user:pass@ep-test-123.us-east-2.aws.neon.tech/sitehub?sslmode=require';
process.env.ADMIN_PASSWORD = 'db-test-password';
process.env.TOKEN_ENCRYPTION_KEY = 'db-test-encryption-key-abcdef012345';
delete process.env.ANTHROPIC_API_KEY;

const pg = new PGlite();
const pool = {
  query: (text: string, params?: any[]) => pg.query(text, params) as Promise<{ rows: any[] }>,
  connect: async () => ({ query: (text: string, params?: any[]) => pg.query(text, params), release: () => {} }),
  on: () => {},
};

const dbWarnings: string[] = [];
const originalWarn = console.warn;
let server: Server;
let base = '';

before(async () => {
  console.warn = (...args: any[]) => {
    if (String(args[0]).includes('[SiteHub Database]')) dbWarnings.push(args.map(String).join(' '));
    originalWarn(...args);
  };
  const { setPostgresPoolForTesting } = await import('../server/storage/postgres');
  setPostgresPoolForTesting(pool);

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
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

after(async () => {
  console.warn = originalWarn;
  server?.close();
  await pg.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

const rows = async (sql: string, params: any[] = []) => (await pg.query<any>(sql, params)).rows;

describe('Neon/Postgres schema', () => {
  it('creates every sitehub_* table and reports healthy', async () => {
    const { ensureDatabaseReady, checkDatabaseHealth, databaseProvider } = await import('../server/storage/postgres');
    assert.strictEqual(await ensureDatabaseReady(), true);
    assert.strictEqual(databaseProvider(), 'neon');
    const tables = (await rows(`SELECT table_name FROM information_schema.tables WHERE table_name LIKE 'sitehub_%'`)).map(r => r.table_name);
    for (const t of [
      'sitehub_users',
      'sitehub_sessions',
      'sitehub_github_connections',
      'sitehub_repo_mappings',
      'sitehub_sync_history',
      'sitehub_published_sites',
      'sitehub_form_submissions',
      'sitehub_bookings',
      'sitehub_orders',
      'sitehub_app_secrets',
    ]) {
      assert.ok(tables.includes(t), `missing table ${t}`);
    }
    const health = await checkDatabaseHealth();
    assert.strictEqual(health.connected, true);
    assert.strictEqual(health.tablesVerified, true);
  });

  it('migrations are idempotent', async () => {
    const { runMigrations } = await import('../server/storage/postgres');
    assert.strictEqual(await runMigrations(), true);
  });
});

describe('Repository on Postgres', () => {
  it('stores sessions and one-time OAuth state', async () => {
    const { repository } = await import('../server/storage/repository');
    await repository.createSession('sess_abc', 'usr_1');
    assert.strictEqual((await rows('SELECT user_id FROM sitehub_sessions WHERE id = $1', ['sess_abc']))[0].user_id, 'usr_1');
    assert.strictEqual((await repository.getSession('sess_abc'))?.userId, 'usr_1');

    await repository.setOAuthState('sess_abc', 'state-xyz', 60_000);
    const first = await repository.verifyAndConsumeOAuthState('state-xyz');
    assert.strictEqual(first.valid, true);
    assert.strictEqual(first.session?.userId, 'usr_1');
    assert.strictEqual((await rows('SELECT oauth_state FROM sitehub_sessions WHERE id = $1', ['sess_abc']))[0].oauth_state, null);
  });

  it('stores GitHub connections, repo links and sync history', async () => {
    const { repository } = await import('../server/storage/repository');
    const now = new Date().toISOString();
    await repository.saveGitHubConnection({
      userId: 'usr_1',
      githubUserId: 42,
      username: 'octo',
      avatarUrl: 'https://example.com/a.png',
      encryptedAccessToken: 'enc:token',
      scopes: ['repo'],
      connectedAt: now,
      updatedAt: now,
    });
    const conn = await repository.getGitHubConnection('usr_1');
    assert.strictEqual(conn?.username, 'octo');
    assert.deepStrictEqual(conn?.scopes, ['repo']);

    await repository.saveRepoAssociation({
      id: 'map_1',
      userId: 'usr_1',
      siteId: 'site_not_saved_server_side',
      repoOwner: 'octo',
      repoName: 'bakery',
      repoFullName: 'octo/bakery',
      defaultBranch: 'main',
      htmlUrl: 'https://github.com/octo/bakery',
      isPrivate: true,
      createdAt: now,
    });
    assert.strictEqual((await rows('SELECT repo_full_name FROM sitehub_repo_mappings'))[0].repo_full_name, 'octo/bakery');

    await repository.addSyncHistory({
      id: 'sync_1',
      repoFullName: 'octo/bakery',
      commitSha: 'abc123',
      commitMessage: 'Initial commit',
      commitUrl: 'https://github.com/octo/bakery/commit/abc123',
      branch: 'main',
      filesCount: 3,
      timestamp: now,
      status: 'success',
    });
    const history = await repository.getSyncHistory('octo/bakery');
    assert.strictEqual(history.length, 1);
    assert.strictEqual(history[0].commitSha, 'abc123');

    assert.strictEqual(await repository.deleteGitHubConnection('usr_1'), true);
    assert.strictEqual((await rows('SELECT * FROM sitehub_github_connections')).length, 0);
  });
});

describe('Published-site data on Postgres', () => {
  it('stores submissions, bookings, orders and published pages', async () => {
    const { supabaseStore } = await import('../server/storage/supabaseStore');
    const now = new Date().toISOString();
    await supabaseStore.saveSubmission({ id: 'sub_1', siteId: 's1', name: 'Ana', email: 'a@x.io', message: 'Hi', data: { a: 1 }, createdAt: now });
    await supabaseStore.saveBooking({ id: 'bk_1', siteId: 's1', date: '2026-12-01', time: '19:00', guests: '2', name: 'Ana', email: 'a@x.io', status: 'confirmed', createdAt: now });
    await supabaseStore.saveOrder({ id: 'ord_1', siteId: 's1', items: [{ sku: 'cake', qty: 2 }], total: 24.5, status: 'paid', createdAt: now });
    await supabaseStore.saveDeployment({ id: 'dep_1', siteId: 's1', slug: 'bakery', url: '/s/bakery', htmlContent: '<h1>v1</h1>', siteDocument: { name: 'Bakery' }, publishedAt: now });
    await supabaseStore.saveDeployment({ id: 'dep_2', siteId: 's1', slug: 'bakery', url: '/s/bakery', htmlContent: '<h1>v2</h1>', siteDocument: { name: 'Bakery' }, publishedAt: now });

    assert.deepStrictEqual((await rows('SELECT data FROM sitehub_form_submissions'))[0].data, { a: 1 });
    assert.strictEqual((await rows('SELECT customer_name FROM sitehub_bookings'))[0].customer_name, 'Ana');
    assert.strictEqual(Number((await rows('SELECT total FROM sitehub_orders'))[0].total), 24.5);
    const page = await supabaseStore.getDeployment('bakery');
    assert.strictEqual(page?.htmlContent, '<h1>v2</h1>');
    assert.deepStrictEqual(page?.siteDocument, { name: 'Bakery' });
  });
});

describe('Control Panel vault on Postgres', () => {
  it('saves keys as ciphertext in sitehub_app_secrets', async () => {
    const login = await fetch(`${base}/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'db-test-password' }),
    });
    assert.strictEqual(login.status, 200);
    const cookie = (login.headers.get('set-cookie') || '').split(';')[0];

    const save = await fetch(`${base}/admin/secrets/ANTHROPIC_API_KEY`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ value: 'sk-ant-neon-5678' }),
    });
    assert.strictEqual(save.status, 200, await save.text());

    const stored = await rows('SELECT ciphertext, last4 FROM sitehub_app_secrets WHERE name = $1', ['ANTHROPIC_API_KEY']);
    assert.strictEqual(stored.length, 1);
    assert.ok(!stored[0].ciphertext.includes('sk-ant-neon-5678'));
    assert.strictEqual(stored[0].last4, '5678');
    assert.strictEqual(process.env.ANTHROPIC_API_KEY, 'sk-ant-neon-5678');

    const overview: any = await (await fetch(`${base}/admin/overview`, { headers: { Cookie: cookie } })).json();
    assert.strictEqual(overview.vault.backend, 'neon');
    assert.strictEqual(overview.database.connected, true);
    assert.ok(overview.checks.find((c: any) => c.id === 'database').ok);
  });

  it('logged no database fallbacks', () => {
    assert.deepStrictEqual(dbWarnings, []);
  });
});
