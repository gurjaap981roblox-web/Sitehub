/**
 * SiteHub PostgreSQL (Neon) Persistence & Migration Layer
 *
 * Connects to Neon Postgres through @neondatabase/serverless when DATABASE_URL is set.
 * The driver talks to Neon over WebSockets/HTTP, which suits serverless hosts like Vercel.
 * Tables are namespaced sitehub_* and created idempotently on first use.
 * Without DATABASE_URL, SiteHub falls back to the local file store.
 */

import { Pool as NeonPool } from '@neondatabase/serverless';
import { getServerConfig } from '../config.js';

export interface Pool {
  query: (text: string, params?: any[]) => Promise<{ rows: any[] }>;
  connect: () => Promise<{
    query: (text: string, params?: any[]) => Promise<any>;
    release: () => void;
  }>;
  on: (event: string, callback: (err: any) => void) => void;
  totalCount?: number;
}

export interface DbHealthStatus {
  driver: 'postgres' | 'file';
  provider?: 'neon' | 'postgres';
  connected: boolean;
  poolSize?: number;
  tablesVerified?: boolean;
  latencyMs?: number;
  error?: string;
}

let pool: Pool | null = null;
let poolUrl: string | undefined;
let migrationPromise: Promise<boolean> | null = null;
let isPostgresInitialized = false;
let lastMigrationError: string | null = null;

export function getPostgresPool(): Pool | null {
  const url = getServerConfig().databaseUrl?.trim();
  if (!url) return null;
  if (pool && poolUrl === url) return pool;

  const neonPool = new NeonPool({ connectionString: url, max: 5 });
  neonPool.on('error', (err: any) => {
    console.warn('[SiteHub Database] Pool error:', err?.message || err);
  });
  pool = neonPool as unknown as Pool;
  poolUrl = url;
  migrationPromise = null;
  isPostgresInitialized = false;
  return pool;
}

/** Test hook: use an in-process Postgres (e.g. PGlite) instead of connecting to Neon. */
export function setPostgresPoolForTesting(testPool: Pool | null): void {
  pool = testPool;
  poolUrl = getServerConfig().databaseUrl?.trim();
  migrationPromise = null;
  isPostgresInitialized = false;
  lastMigrationError = null;
}

export function databaseProvider(): 'neon' | 'postgres' | null {
  const url = getServerConfig().databaseUrl?.trim();
  if (!url) return null;
  return /neon\.tech|neon\.build/i.test(url) ? 'neon' : 'postgres';
}

export const MIGRATIONS: string[] = [
  `CREATE TABLE IF NOT EXISTS sitehub_users (
    id VARCHAR(64) PRIMARY KEY,
    email VARCHAR(255),
    username VARCHAR(100),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS sitehub_sessions (
    id VARCHAR(128) PRIMARY KEY,
    user_id VARCHAR(64) REFERENCES sitehub_users(id) ON DELETE CASCADE,
    oauth_state VARCHAR(128),
    oauth_state_expires_at BIGINT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    last_active_at TIMESTAMPTZ DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sitehub_sessions_user ON sitehub_sessions(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sitehub_sessions_state ON sitehub_sessions(oauth_state)`,
  `CREATE TABLE IF NOT EXISTS sitehub_github_connections (
    user_id VARCHAR(64) PRIMARY KEY REFERENCES sitehub_users(id) ON DELETE CASCADE,
    github_user_id BIGINT NOT NULL,
    username VARCHAR(100) NOT NULL,
    avatar_url TEXT,
    encrypted_access_token TEXT NOT NULL,
    scopes TEXT[],
    connected_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS sitehub_projects (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) REFERENCES sitehub_users(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL,
    category VARCHAR(100) DEFAULT 'general',
    document_ast JSONB NOT NULL,
    version INT DEFAULT 1,
    is_published BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sitehub_projects_user ON sitehub_projects(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sitehub_projects_slug ON sitehub_projects(slug)`,
  `CREATE TABLE IF NOT EXISTS sitehub_project_versions (
    id VARCHAR(64) PRIMARY KEY,
    project_id VARCHAR(64) REFERENCES sitehub_projects(id) ON DELETE CASCADE,
    version_num INT NOT NULL,
    name VARCHAR(255),
    author VARCHAR(64) DEFAULT 'User',
    snapshot JSONB NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sitehub_versions_proj ON sitehub_project_versions(project_id)`,
  // site_id is not a foreign key: sites live in the browser and are not always saved server-side.
  `CREATE TABLE IF NOT EXISTS sitehub_repo_mappings (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) REFERENCES sitehub_users(id) ON DELETE CASCADE,
    site_id VARCHAR(64) NOT NULL,
    repo_owner VARCHAR(100) NOT NULL,
    repo_name VARCHAR(100) NOT NULL,
    repo_full_name VARCHAR(200) NOT NULL,
    default_branch VARCHAR(64) DEFAULT 'main',
    html_url TEXT NOT NULL,
    is_private BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sitehub_repo_site ON sitehub_repo_mappings(site_id)`,
  `CREATE TABLE IF NOT EXISTS sitehub_sync_history (
    id VARCHAR(64) PRIMARY KEY,
    repo_full_name VARCHAR(200) NOT NULL,
    commit_sha VARCHAR(64) NOT NULL,
    commit_message TEXT NOT NULL,
    commit_url TEXT,
    branch VARCHAR(64) DEFAULT 'main',
    files_count INT DEFAULT 1,
    status VARCHAR(32) DEFAULT 'success',
    created_at TIMESTAMPTZ DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sitehub_sync_repo ON sitehub_sync_history(repo_full_name)`,
  `CREATE TABLE IF NOT EXISTS sitehub_deployments (
    id VARCHAR(64) PRIMARY KEY,
    site_id VARCHAR(64) NOT NULL,
    user_id VARCHAR(64),
    deploy_target VARCHAR(64) DEFAULT 'edge',
    public_url TEXT NOT NULL,
    status VARCHAR(32) DEFAULT 'live',
    commit_sha VARCHAR(64),
    error_message TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
  )`,
  // Published sites served at /s/:slug, and data their visitors submit.
  `CREATE TABLE IF NOT EXISTS sitehub_published_sites (
    slug VARCHAR(255) PRIMARY KEY,
    id VARCHAR(64) NOT NULL,
    site_id VARCHAR(64),
    url TEXT NOT NULL,
    html_content TEXT NOT NULL,
    site_document JSONB,
    published_at TIMESTAMPTZ DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS sitehub_form_submissions (
    id VARCHAR(64) PRIMARY KEY,
    site_id VARCHAR(64),
    name TEXT,
    email TEXT,
    message TEXT,
    data JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS sitehub_bookings (
    id VARCHAR(64) PRIMARY KEY,
    site_id VARCHAR(64),
    booking_date TEXT,
    booking_time TEXT,
    guests TEXT,
    customer_name TEXT,
    customer_email TEXT,
    status VARCHAR(32),
    created_at TIMESTAMPTZ DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS sitehub_orders (
    id VARCHAR(64) PRIMARY KEY,
    site_id VARCHAR(64),
    items JSONB,
    total NUMERIC(12, 2),
    customer_name TEXT,
    customer_email TEXT,
    status VARCHAR(32),
    created_at TIMESTAMPTZ DEFAULT NOW()
  )`,
  // Encrypted API keys and settings from the Control Panel (AES-256-GCM ciphertext only).
  `CREATE TABLE IF NOT EXISTS sitehub_app_secrets (
    name VARCHAR(100) PRIMARY KEY,
    ciphertext TEXT NOT NULL,
    last4 VARCHAR(8) NOT NULL DEFAULT '',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
];

/**
 * Idempotent SQL migrations: creates namespaced sitehub_* tables.
 */
export async function runMigrations(): Promise<boolean> {
  const clientPool = getPostgresPool();
  if (!clientPool) return false;

  const client = await clientPool.connect();
  try {
    await client.query('BEGIN');
    for (const sql of MIGRATIONS) await client.query(sql);
    await client.query('COMMIT');
    isPostgresInitialized = true;
    lastMigrationError = null;
    return true;
  } catch (err: any) {
    await client.query('ROLLBACK').catch(() => {});
    lastMigrationError = err.message;
    console.warn('[SiteHub Database Migration Warning]', err.message);
    return false;
  } finally {
    client.release();
  }
}

/**
 * Runs migrations once per process (retrying after a failure). Safe to await on every request.
 */
export async function ensureDatabaseReady(): Promise<boolean> {
  if (!getPostgresPool()) return false;
  if (isPostgresInitialized) return true;
  if (!migrationPromise) {
    migrationPromise = runMigrations().then(ok => {
      if (!ok) migrationPromise = null;
      return ok;
    });
  }
  return migrationPromise;
}

/**
 * Health check querying the database.
 */
export async function checkDatabaseHealth(): Promise<DbHealthStatus> {
  const clientPool = getPostgresPool();
  if (!clientPool) {
    return { driver: 'file', connected: true, tablesVerified: true };
  }

  const startTime = Date.now();
  try {
    await ensureDatabaseReady();
    const res = await clientPool.query('SELECT 1 as ping');
    return {
      driver: 'postgres',
      provider: databaseProvider() || undefined,
      connected: res.rows[0]?.ping === 1,
      poolSize: clientPool.totalCount,
      tablesVerified: isPostgresInitialized,
      latencyMs: Date.now() - startTime,
      ...(lastMigrationError ? { error: lastMigrationError } : {}),
    };
  } catch (err: any) {
    return {
      driver: 'postgres',
      provider: databaseProvider() || undefined,
      connected: false,
      error: err.message,
    };
  }
}
