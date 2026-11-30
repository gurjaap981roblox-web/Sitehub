/**
 * Server-side Secrets Vault
 *
 * Stores API keys and AI settings that the owner sets from the Control Panel.
 * Values are encrypted with AES-256-GCM before they leave the process, and saved to
 * Neon Postgres (table `sitehub_app_secrets`, via DATABASE_URL) or, without a database,
 * to a local JSON file in DATA_DIR.
 *
 * Saved values are applied on top of process.env, so every existing code path that
 * reads process.env.ANTHROPIC_API_KEY etc. picks them up without changes. Removing a
 * value restores whatever the host environment had.
 */

import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';
import fs from 'fs';
import path from 'path';
import { databaseProvider, ensureDatabaseReady, getPostgresPool, Pool } from '../storage/postgres.js';

export type VaultEntryKind = 'secret' | 'setting';

export interface VaultFieldDef {
  name: string;
  kind: VaultEntryKind;
  label: string;
  description: string;
  /** Provider id understood by AiRouter.testKey, when the key can be tested. */
  testProvider?: string;
}

/** Only these names can be written from the Control Panel. */
export const VAULT_FIELDS: VaultFieldDef[] = [
  { name: 'ANTHROPIC_API_KEY', kind: 'secret', label: 'Claude (Anthropic)', description: 'Primary AI provider. Get a key at console.anthropic.com.', testProvider: 'anthropic' },
  { name: 'GEMINI_API_KEY', kind: 'secret', label: 'Google Gemini', description: 'Legacy provider. Only used when non-Claude providers are allowed.', testProvider: 'gemini' },
  { name: 'OPENAI_API_KEY', kind: 'secret', label: 'OpenAI', description: 'Legacy provider. Only used when non-Claude providers are allowed.', testProvider: 'openai' },
  { name: 'NEMOTRON_API_KEY', kind: 'secret', label: 'NVIDIA Nemotron', description: 'Legacy provider. Only used when non-Claude providers are allowed.', testProvider: 'nvidia' },
  { name: 'KIRA_API_KEY', kind: 'secret', label: 'KiraAI General', description: 'Legacy provider. Only used when non-Claude providers are allowed.', testProvider: 'kira' },
  { name: 'KIRA_CODE_API_KEY', kind: 'secret', label: 'KiraAI Coding', description: 'Legacy provider. Only used when non-Claude providers are allowed.', testProvider: 'kira' },
  { name: 'CLAUDE_MODEL', kind: 'setting', label: 'Default Claude model', description: 'Model used when a request does not name one.' },
  { name: 'AI_RATE_LIMIT_PER_HOUR', kind: 'setting', label: 'AI requests per visitor per hour', description: 'Protects your API budget.' },
  { name: 'ALLOW_NON_CLAUDE_PROVIDERS', kind: 'setting', label: 'Allow non-Claude providers', description: '"true" turns the legacy providers back on.' },
];

const FIELD_NAMES = new Set(VAULT_FIELDS.map(f => f.name));

export function isVaultField(name: string): boolean {
  return FIELD_NAMES.has(name);
}

interface StoredRecord {
  name: string;
  ciphertext: string;
  last4: string;
  updated_at: string;
}

export interface VaultEntryStatus {
  name: string;
  kind: VaultEntryKind;
  label: string;
  description: string;
  testable: boolean;
  /** Where the value in effect comes from. */
  source: 'panel' | 'environment' | 'none';
  /** Masked hint for secrets, full value for settings. */
  preview: string;
  updatedAt?: string;
}

const CACHE_TTL_MS = 30_000;

function deriveKey(): Buffer | null {
  const material =
    process.env.SECRETS_ENCRYPTION_KEY?.trim() ||
    process.env.TOKEN_ENCRYPTION_KEY?.trim() ||
    process.env.APP_ENCRYPTION_KEY?.trim();
  if (!material) return null;
  return createHash('sha256').update(`sitehub-vault:${material}`).digest();
}

export function encryptValue(plain: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ['v1', iv.toString('base64'), tag.toString('base64'), enc.toString('base64')].join(':');
}

export function decryptValue(payload: string, key: Buffer): string {
  const [version, ivB64, tagB64, dataB64] = payload.split(':');
  if (version !== 'v1' || !ivB64 || !tagB64 || dataB64 === undefined) throw new Error('Unsupported vault payload');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()]).toString('utf8');
}

function mask(value: string): string {
  if (!value) return '';
  return value.length <= 8 ? '••••' : `••••${value.slice(-4)}`;
}

interface VaultBackend {
  readonly name: 'neon' | 'postgres' | 'file';
  readonly persistent: boolean;
  list(): Promise<StoredRecord[]>;
  upsert(record: StoredRecord): Promise<void>;
  remove(name: string): Promise<void>;
}

class PostgresBackend implements VaultBackend {
  readonly name: 'neon' | 'postgres';
  readonly persistent = true;
  constructor(provider: 'neon' | 'postgres') {
    this.name = provider;
  }

  private get pool(): Pool {
    const p = getPostgresPool();
    if (!p) throw new Error('DATABASE_URL is not set.');
    return p;
  }

  private async ready(): Promise<void> {
    if (!(await ensureDatabaseReady())) throw new Error('Database is not reachable. Check DATABASE_URL.');
  }

  async list(): Promise<StoredRecord[]> {
    await this.ready();
    const { rows } = await this.pool.query('SELECT name, ciphertext, last4, updated_at FROM sitehub_app_secrets');
    return rows.map(r => ({ ...r, updated_at: new Date(r.updated_at).toISOString() }));
  }

  async upsert(record: StoredRecord): Promise<void> {
    await this.ready();
    await this.pool.query(
      `INSERT INTO sitehub_app_secrets (name, ciphertext, last4, updated_at) VALUES ($1, $2, $3, $4)
       ON CONFLICT (name) DO UPDATE SET ciphertext = EXCLUDED.ciphertext, last4 = EXCLUDED.last4, updated_at = EXCLUDED.updated_at`,
      [record.name, record.ciphertext, record.last4, record.updated_at]
    );
  }

  async remove(name: string): Promise<void> {
    await this.ready();
    await this.pool.query('DELETE FROM sitehub_app_secrets WHERE name = $1', [name]);
  }
}

class FileBackend implements VaultBackend {
  readonly name = 'file' as const;
  readonly persistent: boolean;
  private filePath: string;

  constructor() {
    const dir = process.env.DATA_DIR || (process.env.VERCEL ? '/tmp/sitehub' : path.join(process.cwd(), 'data'));
    this.filePath = path.join(dir, 'secrets_vault.json');
    // Serverless hosts wipe local disk between instances.
    this.persistent = !process.env.VERCEL;
  }

  private read(): Record<string, StoredRecord> {
    try {
      if (fs.existsSync(this.filePath)) return JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
    } catch (err: any) {
      console.warn('[Secrets Vault] Could not read vault file:', err.message);
    }
    return {};
  }

  private write(data: Record<string, StoredRecord>): void {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, this.filePath);
  }

  async list(): Promise<StoredRecord[]> {
    return Object.values(this.read());
  }

  async upsert(record: StoredRecord): Promise<void> {
    const data = this.read();
    data[record.name] = record;
    this.write(data);
  }

  async remove(name: string): Promise<void> {
    const data = this.read();
    delete data[name];
    this.write(data);
  }
}

function createBackend(): VaultBackend {
  const provider = databaseProvider();
  if (provider) return new PostgresBackend(provider);
  return new FileBackend();
}

class SecretsVault {
  private backend: VaultBackend = createBackend();
  /** Host-provided values, captured before the vault overrides anything. */
  private originalEnv = new Map<string, string | undefined>();
  private records = new Map<string, StoredRecord>();
  private loadedAt = 0;
  private loading: Promise<void> | null = null;
  lastError: string | null = null;

  constructor() {
    for (const f of VAULT_FIELDS) this.originalEnv.set(f.name, process.env[f.name]);
  }

  get backendName() {
    return this.backend.name;
  }

  get isPersistent() {
    return this.backend.persistent;
  }

  get canEncrypt() {
    return deriveKey() !== null;
  }

  /** Reloads from storage when the cache is older than the TTL. Never throws. */
  async refresh(force = false): Promise<void> {
    if (!force && Date.now() - this.loadedAt < CACHE_TTL_MS) return;
    if (this.loading) return this.loading;
    this.loading = (async () => {
      try {
        const list = await this.backend.list();
        this.records = new Map(list.map(r => [r.name, r]));
        this.applyToEnv();
        this.lastError = null;
      } catch (err: any) {
        this.lastError = err.message;
        console.warn('[Secrets Vault]', err.message);
      } finally {
        this.loadedAt = Date.now();
        this.loading = null;
      }
    })();
    return this.loading;
  }

  private applyToEnv(): void {
    const key = deriveKey();
    for (const f of VAULT_FIELDS) {
      const rec = this.records.get(f.name);
      let value: string | undefined;
      if (rec && key) {
        try {
          value = decryptValue(rec.ciphertext, key);
        } catch {
          this.lastError = `Could not decrypt ${f.name}. Was the encryption key changed?`;
        }
      }
      const original = this.originalEnv.get(f.name);
      if (value !== undefined) process.env[f.name] = value;
      else if (original !== undefined) process.env[f.name] = original;
      else delete process.env[f.name];
    }
  }

  async set(name: string, value: string): Promise<void> {
    if (!isVaultField(name)) throw new Error(`${name} cannot be set from the Control Panel.`);
    const key = deriveKey();
    if (!key) throw new Error('Set TOKEN_ENCRYPTION_KEY (or SECRETS_ENCRYPTION_KEY) on the host before saving keys.');
    const clean = value.trim();
    if (!clean) throw new Error('Value cannot be empty.');
    if (clean.length > 4096) throw new Error('Value is too long.');
    await this.backend.upsert({
      name,
      ciphertext: encryptValue(clean, key),
      last4: clean.slice(-4),
      updated_at: new Date().toISOString(),
    });
    await this.refresh(true);
    if (this.lastError) throw new Error(this.lastError);
  }

  async remove(name: string): Promise<void> {
    if (!isVaultField(name)) throw new Error(`${name} cannot be changed from the Control Panel.`);
    await this.backend.remove(name);
    await this.refresh(true);
    if (this.lastError) throw new Error(this.lastError);
  }

  status(): VaultEntryStatus[] {
    return VAULT_FIELDS.map(f => {
      const rec = this.records.get(f.name);
      const original = this.originalEnv.get(f.name);
      const current = process.env[f.name] || '';
      const source: VaultEntryStatus['source'] = rec ? 'panel' : original ? 'environment' : 'none';
      return {
        name: f.name,
        kind: f.kind,
        label: f.label,
        description: f.description,
        testable: Boolean(f.testProvider),
        source,
        preview: f.kind === 'secret' ? mask(current) : current,
        updatedAt: rec?.updated_at,
      };
    });
  }

  testProviderFor(name: string): string | undefined {
    return VAULT_FIELDS.find(f => f.name === name)?.testProvider;
  }
}

export const secretsVault = new SecretsVault();
