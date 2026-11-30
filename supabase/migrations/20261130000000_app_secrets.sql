-- Encrypted API keys and AI settings saved from the SiteHub Control Panel.
-- Values are AES-256-GCM encrypted by the server before they are stored.
create table if not exists public.app_secrets (
  name text primary key,
  ciphertext text not null,
  last4 text not null default '',
  updated_at timestamptz not null default now()
);

-- Row Level Security on with no policies: only the server's service-role key
-- (which bypasses RLS) can read or write this table. Anon/public keys get nothing.
alter table public.app_secrets enable row level security;
