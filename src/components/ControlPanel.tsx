/**
 * ControlPanel Component
 * Owner-only dashboard: server status, server-side API keys (encrypted vault),
 * AI settings, and usage. Protected by the host's ADMIN_PASSWORD.
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  Gauge,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  Save,
  Server,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';

interface SecretStatus {
  name: string;
  label: string;
  description: string;
  testable: boolean;
  source: 'panel' | 'environment' | 'none';
  preview: string;
  updatedAt?: string;
}

interface Overview {
  server: { host: string; node: string; mode: string; appBaseUrl: string; uptimeSeconds: number; time: string };
  vault: { backend: 'neon' | 'postgres' | 'file'; persistent: boolean; encryptionReady: boolean; lastError: string | null };
  database: { driver: 'postgres' | 'file'; provider?: string; connected: boolean; latencyMs?: number; error?: string };
  checks: { id: string; label: string; ok: boolean; hint: string }[];
  secrets: SecretStatus[];
  settings: {
    CLAUDE_MODEL: string;
    AI_RATE_LIMIT_PER_HOUR: number;
    ALLOW_NON_CLAUDE_PROVIDERS: boolean;
    sources: Record<string, string>;
    claudeModels: string[];
  };
  usage: {
    requestsLastHour: number;
    visitorsLastHour: number;
    requestsSinceStart: number;
    blockedSinceStart: number;
    limitPerHour: number;
    instanceStartedAt: string;
  };
}

type SessionState = 'loading' | 'unconfigured' | 'locked' | 'open';

async function api<T = any>(path: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: T }> {
  const res = await fetch(`/api/admin${path}`, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  let data: any = {};
  try {
    data = await res.json();
  } catch {
    /* non-JSON error body */
  }
  return { ok: res.ok, status: res.status, data };
}

const card = 'sh-card';
const sectionTitle = 'sh-label flex items-center gap-2';

function formatUptime(s: number): string {
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
  return `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h`;
}

const SourceBadge: React.FC<{ source: string }> = ({ source }) => {
  const styles: Record<string, string> = {
    panel: 'bg-accent/15 text-accent-fg border-accent/30',
    environment: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
    none: 'bg-surface-3 text-fg-3 border-line',
  };
  const label: Record<string, string> = { panel: 'Saved here', environment: 'Host env', none: 'Not set' };
  return (
    <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${styles[source] || styles.none}`}>
      {label[source] || source}
    </span>
  );
};

/* ------------------------------- Login gate ------------------------------- */

const LoginGate: React.FC<{ unconfigured: boolean; onLoggedIn: () => void }> = ({ unconfigured, onLoggedIn }) => {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) return;
    setBusy(true);
    setError(null);
    const { ok, data } = await api('/login', { method: 'POST', body: JSON.stringify({ password }) });
    setBusy(false);
    if (ok) {
      setPassword('');
      onLoggedIn();
    } else {
      setError(data.error || 'Login failed.');
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center p-6 bg-transparent">
      <div className={`${card} relative w-full max-w-sm p-7 space-y-5 shadow-[0_30px_80px_-30px_rgb(124_92_255/0.6)]`}>
        <div aria-hidden className="absolute inset-x-8 -top-px h-px bg-gradient-to-r from-transparent via-accent to-transparent" />
        <div className="flex flex-col items-center text-center gap-3">
          <div className="w-12 h-12 rounded-2xl sh-btn-primary flex items-center justify-center">
            <Lock className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-fg">Control Panel</h1>
            <p className="text-xs text-fg-3 mt-0.5">Owner access only</p>
          </div>
        </div>

        {unconfigured ? (
          <div className="text-xs text-fg-2 space-y-2 leading-relaxed">
            <p>The Control Panel is turned off because no admin password is set.</p>
            <p>
              Add an <code className="px-1 rounded bg-surface-3 text-fg">ADMIN_PASSWORD</code> environment
              variable on your host (Vercel, Render, or your <code className="px-1 rounded bg-surface-3">.env</code>{' '}
              file), redeploy, then come back here.
            </p>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <label className="block text-[11px] font-semibold text-fg-2" htmlFor="admin-password">
              Admin password
            </label>
            <input
              id="admin-password"
              type="password"
              autoComplete="current-password"
              autoFocus
              value={password}
              onChange={e => setPassword(e.target.value)}
              className="w-full bg-surface-2 border border-line rounded-lg px-3 py-2 text-xs text-fg focus:outline-none focus:border-accent"
            />
            {error && <p className="text-[11px] text-rose-400">{error}</p>}
            <button
              type="submit"
              disabled={busy || !password}
              className="w-full flex items-center justify-center gap-2 py-2 rounded-lg sh-btn-primary text-xs font-bold disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
              Unlock
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

/* ------------------------------- Key row ------------------------------- */

const KeyRow: React.FC<{ item: SecretStatus; onChanged: () => void; disabled: boolean }> = ({ item, onChanged, disabled }) => {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState<'save' | 'test' | 'remove' | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const save = async () => {
    setBusy('save');
    setMessage(null);
    const { ok, data } = await api(`/secrets/${item.name}`, { method: 'PUT', body: JSON.stringify({ value }) });
    setBusy(null);
    if (ok) {
      setValue('');
      setEditing(false);
      setMessage({ ok: true, text: 'Saved and encrypted.' });
      onChanged();
    } else {
      setMessage({ ok: false, text: data.error || 'Could not save.' });
    }
  };

  const test = async () => {
    setBusy('test');
    setMessage(null);
    const { data } = await api(`/secrets/${item.name}/test`, { method: 'POST' });
    setBusy(null);
    setMessage({ ok: Boolean(data.success), text: data.message || data.error || (data.success ? 'Working.' : 'Test failed.') });
  };

  const remove = async () => {
    if (!window.confirm(`Remove the saved ${item.label} key? The host environment value (if any) will be used instead.`)) return;
    setBusy('remove');
    setMessage(null);
    const { ok, data } = await api(`/secrets/${item.name}`, { method: 'DELETE' });
    setBusy(null);
    if (ok) onChanged();
    else setMessage({ ok: false, text: data.error || 'Could not remove.' });
  };

  return (
    <div className="p-3 border-b border-line last:border-b-0 space-y-2">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold text-fg">{item.label}</span>
            <SourceBadge source={item.source} />
            {item.preview && <span className="text-[10px] font-mono text-fg-3">{item.preview}</span>}
          </div>
          <div className="text-[10px] font-mono text-fg-3 mt-0.5">{item.name}</div>
          <p className="text-[11px] text-fg-2 mt-1">{item.description}</p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {item.testable && item.source !== 'none' && (
            <button
              onClick={test}
              disabled={busy !== null}
              className="px-2.5 py-1 rounded-lg text-[11px] border border-line text-fg-2 hover:text-fg hover:border-accent/50 disabled:opacity-50"
            >
              {busy === 'test' ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Test'}
            </button>
          )}
          <button
            onClick={() => setEditing(!editing)}
            disabled={disabled || busy !== null}
            className="px-2.5 py-1 rounded-lg text-[11px] bg-surface-3 border border-line text-fg hover:border-accent/50 disabled:opacity-50"
          >
            {item.source === 'none' ? 'Add key' : 'Replace'}
          </button>
          {item.source === 'panel' && (
            <button
              onClick={remove}
              disabled={busy !== null}
              title="Remove saved key"
              aria-label={`Remove saved ${item.label} key`}
              className="p-1.5 rounded-lg text-fg-3 hover:text-rose-400 hover:bg-rose-500/10 disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {editing && (
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <input
              type={show ? 'text' : 'password'}
              autoComplete="off"
              spellCheck={false}
              placeholder={`Paste your ${item.label} key`}
              value={value}
              onChange={e => setValue(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && value.trim() && save()}
              className="w-full bg-surface-2 border border-line rounded-lg pl-3 pr-8 py-1.5 text-xs font-mono text-fg focus:outline-none focus:border-accent"
            />
            <button
              type="button"
              onClick={() => setShow(!show)}
              aria-label={show ? 'Hide key' : 'Show key'}
              className="absolute right-2 top-1.5 text-fg-3 hover:text-fg"
            >
              {show ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
          </div>
          <button
            onClick={save}
            disabled={!value.trim() || busy !== null}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg sh-btn-primary text-[11px] font-bold disabled:opacity-50"
          >
            {busy === 'save' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
            Save
          </button>
        </div>
      )}

      {message && (
        <p className={`text-[11px] flex items-center gap-1.5 ${message.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
          {message.ok ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
          {message.text}
        </p>
      )}
    </div>
  );
};

/* ------------------------------- Main panel ------------------------------- */

export const ControlPanel: React.FC = () => {
  const [session, setSession] = useState<SessionState>('loading');
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [model, setModel] = useState('');
  const [limit, setLimit] = useState('');
  const [allowOthers, setAllowOthers] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  const checkSession = useCallback(async () => {
    const { data } = await api('/session');
    if (!data.adminConfigured) setSession('unconfigured');
    else setSession(data.authenticated ? 'open' : 'locked');
  }, []);

  const loadOverview = useCallback(async () => {
    setRefreshing(true);
    const { ok, status, data } = await api<Overview & { error?: string }>('/overview');
    setRefreshing(false);
    if (status === 401) {
      setSession('locked');
      return;
    }
    if (!ok) {
      setLoadError(data.error || 'Could not load the Control Panel.');
      return;
    }
    setLoadError(null);
    setOverview(data);
    setModel(data.settings.CLAUDE_MODEL);
    setLimit(String(data.settings.AI_RATE_LIMIT_PER_HOUR));
    setAllowOthers(data.settings.ALLOW_NON_CLAUDE_PROVIDERS);
  }, []);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  useEffect(() => {
    if (session === 'open') loadOverview();
  }, [session, loadOverview]);

  const logout = async () => {
    await api('/logout', { method: 'POST' });
    setOverview(null);
    setSession('locked');
  };

  const saveSettings = async () => {
    setSavingSettings(true);
    setSettingsMsg(null);
    const { ok, data } = await api('/settings', {
      method: 'PUT',
      body: JSON.stringify({
        CLAUDE_MODEL: model,
        AI_RATE_LIMIT_PER_HOUR: Number(limit),
        ALLOW_NON_CLAUDE_PROVIDERS: allowOthers,
      }),
    });
    setSavingSettings(false);
    setSettingsMsg(ok ? { ok: true, text: 'Settings saved.' } : { ok: false, text: data.error || 'Could not save settings.' });
    if (ok) loadOverview();
  };

  if (session === 'loading') {
    return (
      <div className="flex-1 flex items-center justify-center bg-transparent text-fg-3">
        <Loader2 className="w-5 h-5 animate-spin" />
      </div>
    );
  }

  if (session !== 'open') {
    return <LoginGate unconfigured={session === 'unconfigured'} onLoggedIn={() => setSession('open')} />;
  }

  const o = overview;
  const canSaveKeys = Boolean(o?.vault.encryptionReady);

  return (
    <div className="flex-1 overflow-y-auto bg-transparent text-xs text-fg-2">
      <div className="max-w-5xl mx-auto p-4 md:p-6 space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl sh-btn-primary flex items-center justify-center shrink-0">
              <Gauge className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight"><span className="sh-gradient-text">Control Panel</span></h1>
              <p className="text-xs text-fg-3">Server status, API keys, and AI settings for everyone using this SiteHub.</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={loadOverview}
              disabled={refreshing}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-line text-[11px] hover:text-fg hover:border-accent/50 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              onClick={logout}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-line text-[11px] hover:text-fg hover:border-rose-500/50"
            >
              <LogOut className="w-3.5 h-3.5" />
              Lock
            </button>
          </div>
        </div>

        {loadError && (
          <div className="p-3 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {loadError}
          </div>
        )}

        {!o ? (
          <div className="flex justify-center py-16 text-fg-3">
            <Loader2 className="w-5 h-5 animate-spin" />
          </div>
        ) : (
          <>
            {/* Status tiles */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { icon: Server, label: 'Server', value: o.server.host, sub: `Up ${formatUptime(o.server.uptimeSeconds)} · Node ${o.server.node}` },
                {
                  icon: KeyRound,
                  label: 'Claude',
                  value: o.checks.find(c => c.id === 'claude')?.ok ? 'Key set' : 'No key',
                  sub: o.settings.CLAUDE_MODEL,
                  warn: !o.checks.find(c => c.id === 'claude')?.ok,
                },
                {
                  icon: Database,
                  label: 'Database',
                  value:
                    o.database.driver === 'file'
                      ? 'Local file'
                      : `${o.database.provider === 'neon' ? 'Neon' : 'Postgres'} ${o.database.connected && !o.database.error ? 'connected' : 'error'}`,
                  sub:
                    o.database.driver === 'file'
                      ? o.vault.persistent ? 'No DATABASE_URL set' : 'Not persistent on this host'
                      : o.database.error || `${o.database.latencyMs ?? '?'} ms ping`,
                  warn: o.database.driver === 'file' || !o.database.connected || Boolean(o.database.error),
                },
                { icon: Activity, label: 'AI requests (1h)', value: String(o.usage.requestsLastHour), sub: `${o.usage.visitorsLastHour} visitors · limit ${o.usage.limitPerHour}/h each` },
              ].map(t => (
                <div key={t.label} className={`${card} relative overflow-hidden p-4`}>
                  <div aria-hidden className={`absolute -top-10 -right-10 w-28 h-28 rounded-full blur-2xl ${t.warn ? 'bg-amber-500/15' : 'bg-accent/20'}`} />
                  <div className="relative flex items-center justify-between">
                    <span className="sh-label">{t.label}</span>
                    <span className={`w-7 h-7 rounded-lg flex items-center justify-center border ${t.warn ? 'bg-amber-500/10 border-amber-500/30 text-amber-300' : 'bg-accent/15 border-accent/30 text-accent-fg'}`}>
                      <t.icon className="w-3.5 h-3.5" />
                    </span>
                  </div>
                  <div className={`relative mt-2 font-display text-xl font-bold tracking-tight ${t.warn ? 'text-amber-300' : 'text-fg'}`}>{t.value}</div>
                  <div className="relative text-[11px] text-fg-3 truncate mt-0.5" title={t.sub}>{t.sub}</div>
                </div>
              ))}
            </div>

            <div className="grid lg:grid-cols-5 gap-5">
              {/* API keys */}
              <section className="lg:col-span-3 space-y-2">
                <h2 className={sectionTitle}>
                  <KeyRound className="w-3.5 h-3.5 text-accent-fg" />
                  API Keys
                </h2>
                <p className="text-[11px] text-fg-3">
                  Keys saved here are encrypted on the server and used for every visitor. A key saved here overrides the same
                  key set on the host.
                </p>
                {!canSaveKeys && (
                  <div className="p-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-300 text-[11px] flex gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    Set TOKEN_ENCRYPTION_KEY on the host before saving keys here.
                  </div>
                )}
                {o.vault.lastError && (
                  <div className="p-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-300 text-[11px]">
                    Storage error: {o.vault.lastError}
                  </div>
                )}
                <div className={card}>
                  {o.secrets.map(s => (
                    <KeyRow key={s.name} item={s} onChanged={loadOverview} disabled={!canSaveKeys} />
                  ))}
                </div>
              </section>

              <div className="lg:col-span-2 space-y-5">
                {/* AI settings */}
                <section className="space-y-2">
                  <h2 className={sectionTitle}>
                    <Gauge className="w-3.5 h-3.5 text-accent-fg" />
                    AI Settings
                  </h2>
                  <div className={`${card} p-3 space-y-3`}>
                    <div className="space-y-1">
                      <label htmlFor="cp-model" className="text-[11px] font-semibold text-fg">Default model</label>
                      <select
                        id="cp-model"
                        value={model}
                        onChange={e => setModel(e.target.value)}
                        className="w-full bg-surface-2 border border-line rounded-lg px-2.5 py-1.5 text-xs text-fg focus:outline-none focus:border-accent"
                      >
                        {Array.from(new Set([...o.settings.claudeModels, model])).map(m => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="cp-limit" className="text-[11px] font-semibold text-fg">AI requests per visitor per hour</label>
                      <input
                        id="cp-limit"
                        type="number"
                        min={1}
                        max={10000}
                        value={limit}
                        onChange={e => setLimit(e.target.value)}
                        className="w-full bg-surface-2 border border-line rounded-lg px-2.5 py-1.5 text-xs text-fg focus:outline-none focus:border-accent"
                      />
                    </div>
                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span>
                        <span className="block text-[11px] font-semibold text-fg">Allow non-Claude providers</span>
                        <span className="block text-[10px] text-fg-3">Turns Gemini, Kira, Nemotron, and OpenAI back on as fallbacks.</span>
                      </span>
                      <input
                        type="checkbox"
                        checked={allowOthers}
                        onChange={e => setAllowOthers(e.target.checked)}
                        className="accent-accent w-4 h-4"
                      />
                    </label>
                    <button
                      onClick={saveSettings}
                      disabled={savingSettings || !canSaveKeys}
                      className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg sh-btn-primary text-[11px] font-bold disabled:opacity-50"
                    >
                      {savingSettings ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                      Save settings
                    </button>
                    {settingsMsg && (
                      <p className={`text-[11px] ${settingsMsg.ok ? 'text-emerald-400' : 'text-rose-400'}`}>{settingsMsg.text}</p>
                    )}
                  </div>
                </section>

                {/* Health checklist */}
                <section className="space-y-2">
                  <h2 className={sectionTitle}>
                    <ShieldCheck className="w-3.5 h-3.5 text-accent-fg" />
                    Setup Checklist
                  </h2>
                  <ul className={`${card} divide-y divide-line`}>
                    {o.checks.map(c => (
                      <li key={c.id} className="p-2.5 flex gap-2">
                        {c.ok ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <div className="text-[11px] text-fg">{c.label}</div>
                          {!c.ok && c.hint && <div className="text-[10px] text-fg-3">{c.hint}</div>}
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>

                {/* Usage */}
                <section className="space-y-2">
                  <h2 className={sectionTitle}>
                    <Activity className="w-3.5 h-3.5 text-accent-fg" />
                    Usage
                  </h2>
                  <div className={`${card} p-3 grid grid-cols-2 gap-3`}>
                    {[
                      ['Requests (last hour)', o.usage.requestsLastHour],
                      ['Visitors (last hour)', o.usage.visitorsLastHour],
                      ['Requests since start', o.usage.requestsSinceStart],
                      ['Blocked by limit', o.usage.blockedSinceStart],
                    ].map(([label, value]) => (
                      <div key={label as string}>
                        <div className="font-display text-2xl font-bold text-fg tabular-nums">{value}</div>
                        <div className="text-[10px] text-fg-3">{label}</div>
                      </div>
                    ))}
                    <p className="col-span-2 text-[10px] text-fg-3">
                      Counted by this server instance since {new Date(o.usage.instanceStartedAt).toLocaleString()}.
                    </p>
                  </div>
                </section>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
