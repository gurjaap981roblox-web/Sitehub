/**
 * Tests for the Claude integration: provider policy, effort mapping, request shape,
 * and the "Get code" snippet generator.
 */

import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert';
import { AiProviderRegistry } from '../server/ai/providers';
import { generateSnippet } from '../src/lib/claudeCodeSnippets';
import { DEFAULT_RUN_SETTINGS } from '../src/components/RunSettingsPanel';

const realFetch = globalThis.fetch;

describe('Claude provider', () => {
  afterEach(() => {
    globalThis.fetch = realFetch;
    delete process.env.ALLOW_NON_CLAUDE_PROVIDERS;
  });

  it('only offers Claude unless non-Claude providers are allowed', () => {
    const keys = { anthropicKey: 'a', geminiKey: 'g' };
    assert.deepStrictEqual(AiProviderRegistry.getAvailableProviders(keys), ['claude']);
    process.env.ALLOW_NON_CLAUDE_PROVIDERS = 'true';
    assert.ok(AiProviderRegistry.getAvailableProviders(keys).includes('gemini'));
  });

  it('maps thinking levels to effort', () => {
    assert.strictEqual(AiProviderRegistry.effortFromThinkingLevel('none'), 'low');
    assert.strictEqual(AiProviderRegistry.effortFromThinkingLevel('medium'), 'medium');
    assert.strictEqual(AiProviderRegistry.effortFromThinkingLevel('max'), 'max');
    assert.strictEqual(AiProviderRegistry.effortFromThinkingLevel(undefined), undefined);
  });

  it('sends effort and fallbacks, never sampling params', async () => {
    let sent: any;
    let headers: any;
    globalThis.fetch = (async (_url: string, init: any) => {
      sent = JSON.parse(init.body);
      headers = init.headers;
      return new Response(
        JSON.stringify({ content: [{ type: 'text', text: 'hi' }], stop_reason: 'end_turn', usage: { input_tokens: 3, output_tokens: 1 } }),
        { status: 200 }
      );
    }) as any;

    const result = await AiProviderRegistry.callClaude('k', 'claude-sonnet-5-5', [{ role: 'user', content: 'yo' }], 'sys', 100, 5000, 'high');
    assert.strictEqual(result.content, 'hi');
    assert.deepStrictEqual(sent.output_config, { effort: 'high' });
    assert.strictEqual(sent.fallbacks, 'default');
    assert.strictEqual(headers['anthropic-beta'], 'server-side-fallback-2026-07-01');
    assert.strictEqual(sent.temperature, undefined);
    assert.strictEqual(sent.top_p, undefined);
  });

  it('omits fallbacks for Haiku 5.5', async () => {
    let sent: any;
    globalThis.fetch = (async (_u: string, init: any) => {
      sent = JSON.parse(init.body);
      return new Response(JSON.stringify({ content: [{ type: 'text', text: 'x' }], stop_reason: 'end_turn' }), { status: 200 });
    }) as any;
    await AiProviderRegistry.callClaude('k', 'claude-haiku-5-5', [{ role: 'user', content: 'yo' }]);
    assert.strictEqual(sent.fallbacks, undefined);
  });

  it('throws a readable error on refusal', async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ content: [], stop_reason: 'refusal', stop_details: { category: 'cyber' } }), { status: 200 })) as any;
    await assert.rejects(
      AiProviderRegistry.callClaude('k', 'claude-sonnet-5-5', [{ role: 'user', content: 'x' }]),
      /declined this request \(cyber\)/
    );
  });
});

describe('Get code snippets', () => {
  const messages = [
    { role: 'assistant' as const, content: 'Welcome!' },
    { role: 'user' as const, content: "Build a bakery site with Joe's menu" },
  ];

  it('produces valid JSON in the cURL body, starting with a user turn', () => {
    const code = generateSnippet('curl', { settings: DEFAULT_RUN_SETTINGS, messages });
    const json = code.slice(code.indexOf("-d '") + 4, code.lastIndexOf("'")).replace(/'\\''/g, "'");
    const body = JSON.parse(json);
    assert.strictEqual(body.model, 'claude-sonnet-5-5');
    assert.strictEqual(body.messages[0].role, 'user');
    assert.strictEqual(body.messages[0].content, "Build a bakery site with Joe's menu");
    assert.strictEqual(body.temperature, undefined);
  });

  it('uses the SDKs and includes the unsent draft', () => {
    const py = generateSnippet('python', { settings: DEFAULT_RUN_SETTINGS, messages, draft: 'Add a cart' });
    assert.match(py, /import anthropic/);
    assert.match(py, /Add a cart/);
    const ts = generateSnippet('typescript', { settings: { ...DEFAULT_RUN_SETTINGS, model: 'claude-haiku-5-5' }, messages });
    assert.match(ts, /client\.messages\.create/);
    assert.doesNotMatch(ts, /fallbacks/);
  });
});
