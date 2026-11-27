import { useEffect, useState, type ReactNode, type FormEvent } from 'react';

type AuthState = 'loading' | 'locked' | 'open';

/**
 * Owner login. SiteHub runs in single-owner mode: AI, publishing and GitHub
 * only work after entering the ADMIN_PASSPHRASE set on the server.
 */
export default function LoginGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>('loading');
  const [passphrase, setPassphrase] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch('/api/auth/me')
      .then(r => r.json())
      .then(d => setState(d.authenticated || !d.loginRequired ? 'open' : 'locked'))
      .catch(() => setState('open')); // server unreachable: let the app show its own errors
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passphrase }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok) {
        setPassphrase('');
        setState('open');
      } else {
        setError(d.error || 'Login failed.');
      }
    } finally {
      setBusy(false);
    }
  }

  if (state === 'loading') {
    return <div className="min-h-screen bg-[#0B0D12] text-neutral-400 flex items-center justify-center text-sm">Loading…</div>;
  }
  if (state === 'open') return <>{children}</>;

  return (
    <div className="min-h-screen bg-[#0B0D12] text-neutral-100 flex items-center justify-center p-6">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 bg-[#131620] border border-[#292E3D] rounded-2xl p-6">
        <h1 className="text-lg font-bold">SiteHub</h1>
        <p className="text-xs text-neutral-400">Enter the owner passphrase to use the studio.</p>
        <input
          type="password"
          autoFocus
          autoComplete="current-password"
          value={passphrase}
          onChange={e => setPassphrase(e.target.value)}
          className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-3 text-sm focus:outline-none focus:border-indigo-500"
          placeholder="Passphrase"
        />
        {error && <p className="text-xs text-red-400">{error}</p>}
        <button
          type="submit"
          disabled={busy || !passphrase}
          className="w-full py-3 rounded-lg bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 text-black font-semibold text-sm"
        >
          {busy ? 'Checking…' : 'Unlock'}
        </button>
      </form>
    </div>
  );
}
