/**
 * "Get code" snippet generator.
 * Turns the current Run Settings + conversation into ready-to-run Claude API code
 * (cURL, Python SDK, TypeScript SDK), so a prompt prototyped in SiteHub can be
 * dropped straight into an app.
 */

import { ChatMessage, RunSettings } from '../types/site';

export type SnippetLanguage = 'curl' | 'python' | 'typescript';

export interface SnippetInput {
  settings: RunSettings;
  messages: Pick<ChatMessage, 'role' | 'content'>[];
  /** Unsent text in the prompt box; appended as the final user turn when present. */
  draft?: string;
}

const PLACEHOLDER_PROMPT = 'Describe the website you want to build.';

export function effortFor(settings: RunSettings): 'low' | 'medium' | 'high' | 'max' {
  switch (settings.thinkingLevel) {
    case 'none':
    case 'low':
      return 'low';
    case 'high':
      return 'high';
    case 'max':
      return 'max';
    default:
      return 'medium';
  }
}

/** Claude models with server-side refusal fallbacks (Haiku 5.5 has none). */
function usesFallback(model: string): boolean {
  return model === 'claude-sonnet-5-5' || model === 'claude-opus-5-5';
}

function claudeModel(settings: RunSettings): string {
  return settings.model.startsWith('claude') ? settings.model : 'claude-sonnet-5-5';
}

function buildMessages(input: SnippetInput): { role: 'user' | 'assistant'; content: string }[] {
  const msgs = input.messages
    .filter(m => (m.role === 'user' || m.role === 'assistant') && m.content.trim())
    .map(m => ({ role: m.role as 'user' | 'assistant', content: m.content }));
  if (input.draft?.trim()) msgs.push({ role: 'user', content: input.draft.trim() });
  // The Messages API requires the conversation to start with a user turn.
  while (msgs.length && msgs[0].role !== 'user') msgs.shift();
  if (msgs.length === 0) msgs.push({ role: 'user', content: PLACEHOLDER_PROMPT });
  return msgs;
}

function buildBody(input: SnippetInput) {
  const model = claudeModel(input.settings);
  return {
    model,
    max_tokens: input.settings.maxOutputTokens,
    ...(input.settings.systemInstructions.trim() ? { system: input.settings.systemInstructions.trim() } : {}),
    output_config: { effort: effortFor(input.settings) },
    ...(usesFallback(model) ? { fallbacks: 'default' } : {}),
    messages: buildMessages(input),
  };
}

const indent = (text: string, spaces: number) =>
  text
    .split('\n')
    .map((line, i) => (i === 0 ? line : ' '.repeat(spaces) + line))
    .join('\n');

function toPython(value: unknown, level = 0): string {
  const pad = '    '.repeat(level + 1);
  const end = '    '.repeat(level);
  if (value === null) return 'None';
  if (typeof value === 'boolean') return value ? 'True' : 'False';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    return `[\n${value.map(v => pad + toPython(v, level + 1)).join(',\n')},\n${end}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0) return '{}';
  return `{\n${entries.map(([k, v]) => `${pad}${JSON.stringify(k)}: ${toPython(v, level + 1)}`).join(',\n')},\n${end}}`;
}

export function generateSnippet(lang: SnippetLanguage, input: SnippetInput): string {
  const body = buildBody(input);
  const fallback = usesFallback(body.model);

  if (lang === 'curl') {
    const json = JSON.stringify(body, null, 2).replace(/'/g, `'\\''`);
    return [
      'curl https://api.anthropic.com/v1/messages \\',
      '  -H "content-type: application/json" \\',
      '  -H "x-api-key: $ANTHROPIC_API_KEY" \\',
      '  -H "anthropic-version: 2023-06-01" \\',
      ...(fallback ? ['  -H "anthropic-beta: server-side-fallback-2026-07-01" \\'] : []),
      `  -d '${json}'`,
    ].join('\n');
  }

  const { model, max_tokens, system, output_config, messages } = body as any;

  if (lang === 'python') {
    const args = [
      `model=${JSON.stringify(model)}`,
      `max_tokens=${max_tokens}`,
      ...(system ? [`system=${JSON.stringify(system)}`] : []),
      `output_config=${toPython(output_config, 1)}`,
      ...(fallback ? ['betas=["server-side-fallback-2026-07-01"]', 'fallbacks="default"'] : []),
      `messages=${toPython(messages, 1)}`,
    ];
    const call = fallback ? 'client.beta.messages.create' : 'client.messages.create';
    return [
      '# pip install anthropic',
      'import anthropic',
      '',
      'client = anthropic.Anthropic()  # reads ANTHROPIC_API_KEY',
      '',
      `message = ${call}(`,
      ...args.map(a => `    ${indent(a, 0)},`),
      ')',
      '',
      'if message.stop_reason == "refusal":',
      '    print("Claude declined this request.")',
      'else:',
      '    print("".join(block.text for block in message.content if block.type == "text"))',
    ].join('\n');
  }

  const tsObj = (v: unknown) => indent(JSON.stringify(v, null, 2), 2);
  const fields = [
    `model: ${JSON.stringify(model)}`,
    `max_tokens: ${max_tokens}`,
    ...(system ? [`system: ${JSON.stringify(system)}`] : []),
    `output_config: ${tsObj(output_config)}`,
    ...(fallback ? ['betas: ["server-side-fallback-2026-07-01"]', 'fallbacks: "default"'] : []),
    `messages: ${tsObj(messages)}`,
  ];
  const call = fallback ? 'client.beta.messages.create' : 'client.messages.create';
  return [
    '// npm install @anthropic-ai/sdk',
    'import Anthropic from "@anthropic-ai/sdk";',
    '',
    'const client = new Anthropic(); // reads ANTHROPIC_API_KEY',
    '',
    `const message = await ${call}({`,
    ...fields.map(f => `  ${f},`),
    '});',
    '',
    'if (message.stop_reason === "refusal") {',
    '  console.log("Claude declined this request.");',
    '} else {',
    '  for (const block of message.content) {',
    '    if (block.type === "text") console.log(block.text);',
    '  }',
    '}',
  ].join('\n');
}
