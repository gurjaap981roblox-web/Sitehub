/**
 * Server Configuration & Environment Variable Validator
 * Handles Render & development environment variables with strict secret hygiene.
 */

import dotenv from 'dotenv';
dotenv.config();

export interface ServerConfig {
  appName: string;
  appMode: 'personal' | 'public';
  port: number;
  appBaseUrl: string;
  githubClientId: string;
  githubClientSecret: string;
  githubCallbackUrl: string;
  sessionSecret: string;
  tokenEncryptionKey: string;
  databaseUrl?: string;
  isGitHubConfigured: boolean;
  isProduction: boolean;
  adminPassphrase: string;
  dailyBudgetUsd: number;
}

function resolveAppBaseUrl(): string {
  // 1. Explicitly configured APP_BASE_URL (e.g. Render https://sitehub-lnuh.onrender.com)
  if (process.env.APP_BASE_URL) {
    return process.env.APP_BASE_URL.replace(/\/+$/, '');
  }
  // 2. AI Studio container APP_URL
  if (process.env.APP_URL) {
    return process.env.APP_URL.replace(/\/+$/, '');
  }
  // 3. Render default RENDER_EXTERNAL_URL
  if (process.env.RENDER_EXTERNAL_URL) {
    return process.env.RENDER_EXTERNAL_URL.replace(/\/+$/, '');
  }
  // 4. Default fallback
  return 'https://sitehub-lnuh.onrender.com';
}

function resolveCallbackUrl(baseUrl: string): string {
  if (process.env.GITHUB_CALLBACK_URL) {
    return process.env.GITHUB_CALLBACK_URL;
  }
  return `${baseUrl}/api/authgithub/callback`;
}

export function getServerConfig(): ServerConfig {
  const appBaseUrl = resolveAppBaseUrl();
  const githubClientId = process.env.GITHUB_CLIENT_ID?.trim() || '';
  const githubClientSecret = process.env.GITHUB_CLIENT_SECRET?.trim() || '';
  const githubCallbackUrl = resolveCallbackUrl(appBaseUrl);

  const isProduction = process.env.NODE_ENV === 'production';

  // Public fallbacks are allowed ONLY outside production. In production the server refuses to
  // start without real secrets (see validateEnvironmentAtStartup).
  const sessionSecret =
    process.env.SESSION_SECRET?.trim() ||
    process.env.APP_ENCRYPTION_KEY?.trim() ||
    (isProduction ? '' : 'sitehub-dev-only-session-secret');

  const tokenEncryptionKey =
    process.env.TOKEN_ENCRYPTION_KEY?.trim() ||
    process.env.APP_ENCRYPTION_KEY?.trim() ||
    (isProduction ? '' : 'sitehub-dev-only-encryption-key-32');

  const parsedBudget = parseFloat(process.env.DAILY_BUDGET_USD || '');

  const isGitHubConfigured = Boolean(githubClientId && githubClientSecret);

  return {
    appName: process.env.APP_NAME || 'SiteHub',
    appMode: (process.env.APP_MODE as 'personal' | 'public') || 'personal',
    port: parseInt(process.env.PORT || '3000', 10),
    appBaseUrl,
    githubClientId,
    githubClientSecret,
    githubCallbackUrl,
    sessionSecret,
    tokenEncryptionKey,
    databaseUrl: process.env.DATABASE_URL,
    isGitHubConfigured,
    isProduction,
    adminPassphrase: process.env.ADMIN_PASSPHRASE?.trim() || '',
    dailyBudgetUsd: Number.isFinite(parsedBudget) && parsedBudget > 0 ? parsedBudget : 1,
  };
}

export function validateEnvironmentAtStartup(): { valid: boolean; missing: string[]; warnings: string[] } {
  const missing: string[] = [];
  const warnings: string[] = [];

  if (!process.env.GITHUB_CLIENT_ID) missing.push('GITHUB_CLIENT_ID');
  if (!process.env.GITHUB_CLIENT_SECRET) missing.push('GITHUB_CLIENT_SECRET');

  const fatal: string[] = [];
  if (process.env.NODE_ENV === 'production') {
    if (!process.env.SESSION_SECRET) fatal.push('SESSION_SECRET');
    if (!process.env.TOKEN_ENCRYPTION_KEY) fatal.push('TOKEN_ENCRYPTION_KEY');
    if (!process.env.ADMIN_PASSPHRASE) fatal.push('ADMIN_PASSPHRASE');
    if (fatal.length) {
      throw new Error(
        `Refusing to start in production: set ${fatal.join(', ')} in the Render dashboard (Environment).`
      );
    }
    if ((process.env.TOKEN_ENCRYPTION_KEY || '').length < 32) {
      throw new Error('TOKEN_ENCRYPTION_KEY must be at least 32 characters.');
    }
    if ((process.env.SESSION_SECRET || '').length < 32) {
      throw new Error('SESSION_SECRET must be at least 32 characters.');
    }
  } else {
    if (!process.env.SESSION_SECRET) warnings.push('SESSION_SECRET not set; using a dev-only fallback.');
    if (!process.env.TOKEN_ENCRYPTION_KEY) warnings.push('TOKEN_ENCRYPTION_KEY not set; using a dev-only fallback.');
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    warnings.push('ANTHROPIC_API_KEY is not set; AI generation will use the offline demo engine.');
  }

  return {
    valid: missing.length === 0,
    missing,
    warnings,
  };
}
