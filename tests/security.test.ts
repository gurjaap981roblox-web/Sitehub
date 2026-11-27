/**
 * Tests for owner login tokens, budget tracking, Claude helpers and production config checks.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createOwnerToken, verifyOwnerToken, recordSpend, getBudgetStatus } from '../server/security/guard';
import { estimateCostUsd, resolveClaudeModel, CLAUDE_MODELS } from '../server/ai/claude';
import { validateEnvironmentAtStartup } from '../server/config';

describe('Owner token', () => {
  it('accepts a freshly signed token', () => {
    assert.strictEqual(verifyOwnerToken(createOwnerToken()), true);
  });
  it('rejects tampered, expired and missing tokens', () => {
    const t = createOwnerToken();
    assert.strictEqual(verifyOwnerToken(t.slice(0, -2) + 'zz'), false);
    assert.strictEqual(verifyOwnerToken(createOwnerToken(Date.now() - 8 * 24 * 3600 * 1000)), false);
    assert.strictEqual(verifyOwnerToken(undefined), false);
    assert.strictEqual(verifyOwnerToken('garbage'), false);
  });
});

describe('Claude helpers', () => {
  it('computes cost from published per-million prices', () => {
    // Sonnet 5.5: $2 in / $10 out per million tokens
    assert.ok(Math.abs(estimateCostUsd('claude-sonnet-5-5', 3000, 8000) - 0.086) < 1e-9);
    assert.ok(Math.abs(estimateCostUsd('claude-haiku-5-5', 3000, 8000) - 0.0043) < 1e-9);
    assert.strictEqual(estimateCostUsd('unknown-model', 1000, 1000), 0);
  });
  it('maps any requested model to an allowed Claude model', () => {
    assert.strictEqual(resolveClaudeModel('auto', CLAUDE_MODELS.full), CLAUDE_MODELS.full);
    assert.strictEqual(resolveClaudeModel('gemini-3.8-flash', CLAUDE_MODELS.fast), CLAUDE_MODELS.fast);
    assert.strictEqual(resolveClaudeModel('claude-haiku-5-5', CLAUDE_MODELS.full), 'claude-haiku-5-5');
  });
});

describe('Daily budget', () => {
  it('accumulates spend', () => {
    const before = getBudgetStatus().spentUsd;
    recordSpend(0.25);
    assert.ok(Math.abs(getBudgetStatus().spentUsd - before - 0.25) < 1e-6);
  });
});

describe('Production startup validation', () => {
  it('refuses to start in production without secrets', () => {
    const saved = { ...process.env };
    process.env.NODE_ENV = 'production';
    delete process.env.SESSION_SECRET;
    delete process.env.TOKEN_ENCRYPTION_KEY;
    delete process.env.ADMIN_PASSPHRASE;
    try {
      assert.throws(() => validateEnvironmentAtStartup(), /Refusing to start in production/);
    } finally {
      process.env = saved;
    }
  });
  it('accepts a fully configured production environment', () => {
    const saved = { ...process.env };
    process.env.NODE_ENV = 'production';
    process.env.SESSION_SECRET = 's'.repeat(40);
    process.env.TOKEN_ENCRYPTION_KEY = 'k'.repeat(40);
    process.env.ADMIN_PASSPHRASE = 'correct horse battery staple';
    try {
      assert.doesNotThrow(() => validateEnvironmentAtStartup());
    } finally {
      process.env = saved;
    }
  });
});
