/**
 * Claude (Anthropic Messages API) client — SiteHub's only AI provider.
 * The API key is read from the server environment ONLY (ANTHROPIC_API_KEY).
 * It is never accepted from the browser and never sent to it.
 */

export const CLAUDE_MODELS = {
  /** Full site generation and complex edits */
  full: 'claude-sonnet-5-5',
  /** Small edits, patches, JSON repair, chat */
  fast: 'claude-haiku-5-5',
} as const;

/** USD per million tokens (platform.claude.com pricing, Nov 2026). */
export const PRICE_PER_MTOK: Record<string, { input: number; output: number }> = {
  'claude-sonnet-5-5': { input: 2, output: 10 },
  'claude-haiku-5-5': { input: 0.1, output: 0.5 },
};

const API_URL = 'https://api.anthropic.com/v1/messages';
const API_VERSION = '2023-06-01';

export interface ClaudeMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface ClaudeCallOptions {
  system?: string;
  messages: ClaudeMessage[];
  model?: string;
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
}

export interface ClaudeResult {
  text: string;
  model: string;
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
}

export function getAnthropicKey(): string {
  return process.env.ANTHROPIC_API_KEY?.trim() || '';
}

export function isClaudeConfigured(): boolean {
  return getAnthropicKey().length > 0;
}

/** Maps any requested model id to an allowed Claude model. Unknown ids fall back. */
export function resolveClaudeModel(requested: string | undefined, fallback: string): string {
  if (!requested || requested === 'auto') return fallback;
  if (requested in PRICE_PER_MTOK) return requested;
  if (requested.includes('haiku')) return CLAUDE_MODELS.fast;
  if (requested.includes('sonnet')) return CLAUDE_MODELS.full;
  return fallback;
}

export function estimateCostUsd(model: string, tokensIn: number, tokensOut: number): number {
  const p = PRICE_PER_MTOK[model];
  if (!p) return 0;
  return (tokensIn * p.input + tokensOut * p.output) / 1_000_000;
}

/** Anthropic requires the first message to be 'user' and roles to alternate. */
function normalizeMessages(messages: ClaudeMessage[]): { role: 'user' | 'assistant'; content: string }[] {
  const out: { role: 'user' | 'assistant'; content: string }[] = [];
  for (const m of messages) {
    if (m.role === 'system') continue;
    const content = (m.content ?? '').toString();
    if (!content.trim()) continue;
    const last = out[out.length - 1];
    if (last && last.role === m.role) {
      last.content += `\n\n${content}`;
    } else {
      out.push({ role: m.role, content });
    }
  }
  while (out.length && out[0].role !== 'user') out.shift();
  return out;
}

function buildBody(opts: ClaudeCallOptions, model: string, stream: boolean) {
  const systemFromMessages = opts.messages.filter(m => m.role === 'system').map(m => m.content).join('\n\n');
  const system = [opts.system, systemFromMessages].filter(Boolean).join('\n\n');
  const body: Record<string, unknown> = {
    model,
    max_tokens: Math.min(Math.max(opts.maxTokens ?? 8000, 256), 32000),
    messages: normalizeMessages(opts.messages),
    stream,
  };
  if (system) {
    // cache_control lets Anthropic reuse the long system prompt at ~10% of the input price.
    body.system = [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }];
  }
  if (typeof opts.temperature === 'number') {
    body.temperature = Math.max(0, Math.min(1, opts.temperature));
  }
  return body;
}

function headers(key: string) {
  return {
    'content-type': 'application/json',
    'x-api-key': key,
    'anthropic-version': API_VERSION,
  };
}

async function readError(resp: Response): Promise<string> {
  const text = await resp.text().catch(() => '');
  let msg = text.slice(0, 300);
  try {
    msg = JSON.parse(text)?.error?.message || msg;
  } catch {
    /* keep raw */
  }
  // Never echo anything that could contain a key.
  return `Claude API HTTP ${resp.status}: ${msg.replace(/sk-ant-[A-Za-z0-9_-]+/g, '[redacted]')}`;
}

export async function claudeComplete(opts: ClaudeCallOptions): Promise<ClaudeResult> {
  const key = getAnthropicKey();
  if (!key) throw new Error('NO_API_KEY: ANTHROPIC_API_KEY is not set on the server.');
  const model = resolveClaudeModel(opts.model, CLAUDE_MODELS.full);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 120_000);
  try {
    const resp = await fetch(API_URL, {
      method: 'POST',
      headers: headers(key),
      body: JSON.stringify(buildBody(opts, model, false)),
      signal: controller.signal,
    });
    if (!resp.ok) throw new Error(await readError(resp));
    const data: any = await resp.json();
    const text = (data.content || [])
      .filter((b: any) => b.type === 'text')
      .map((b: any) => b.text)
      .join('');
    const tokensIn =
      (data.usage?.input_tokens ?? 0) +
      (data.usage?.cache_creation_input_tokens ?? 0) +
      (data.usage?.cache_read_input_tokens ?? 0);
    const tokensOut = data.usage?.output_tokens ?? 0;
    return { text, model, tokensIn, tokensOut, costUsd: estimateCostUsd(model, tokensIn, tokensOut) };
  } finally {
    clearTimeout(timer);
  }
}

export async function claudeStream(
  opts: ClaudeCallOptions,
  onText: (piece: string) => void
): Promise<ClaudeResult> {
  const key = getAnthropicKey();
  if (!key) throw new Error('NO_API_KEY: ANTHROPIC_API_KEY is not set on the server.');
  const model = resolveClaudeModel(opts.model, CLAUDE_MODELS.fast);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 180_000);
  try {
    const resp = await fetch(API_URL, {
      method: 'POST',
      headers: headers(key),
      body: JSON.stringify(buildBody(opts, model, true)),
      signal: controller.signal,
    });
    if (!resp.ok || !resp.body) throw new Error(await readError(resp));

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let text = '';
    let tokensIn = 0;
    let tokensOut = 0;

    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        let evt: any;
        try {
          evt = JSON.parse(payload);
        } catch {
          continue;
        }
        if (evt.type === 'message_start') {
          const u = evt.message?.usage;
          tokensIn =
            (u?.input_tokens ?? 0) + (u?.cache_creation_input_tokens ?? 0) + (u?.cache_read_input_tokens ?? 0);
        } else if (evt.type === 'content_block_delta' && evt.delta?.type === 'text_delta') {
          text += evt.delta.text;
          onText(evt.delta.text);
        } else if (evt.type === 'message_delta') {
          tokensOut = evt.usage?.output_tokens ?? tokensOut;
        } else if (evt.type === 'error') {
          throw new Error(evt.error?.message || 'Claude stream error');
        }
      }
    }
    return { text, model, tokensIn, tokensOut, costUsd: estimateCostUsd(model, tokensIn, tokensOut) };
  } finally {
    clearTimeout(timer);
  }
}
