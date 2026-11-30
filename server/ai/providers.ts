/**
 * SiteHub AI Provider Registry & OpenAI-Compatible Client
 * Real execution engine for KiraAI (DeepSeek/GLM), NVIDIA Nemotron, Google Gemini, and OpenAI.
 */

import { GoogleGenAI } from '@google/genai';

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ProviderCallResult {
  success: boolean;
  content?: string;
  provider: string;
  model: string;
  tokensIn?: number;
  tokensOut?: number;
  durationMs: number;
  error?: string;
  isFallback?: boolean;
}

export type ClaudeEffort = 'low' | 'medium' | 'high' | 'xhigh' | 'max';

export interface ResolvedAiKeys {
  anthropicKey?: string;
  kiraKey?: string;
  kiraCodeKey?: string;
  nemotronKey?: string;
  geminiKey?: string;
  openaiKey?: string;
}

export class AiProviderRegistry {
  /**
   * Resolves effective API keys from server environment or client overrides.
   */
  static getResolvedKeys(clientKeys?: Record<string, string>): ResolvedAiKeys {
    const fromClient = (name: string) => {
      const val = clientKeys?.[name]?.trim();
      return val && val !== 'configured_in_environment' && val !== 'live' ? val : undefined;
    };

    return {
      anthropicKey: fromClient('ANTHROPIC_API_KEY') || process.env.ANTHROPIC_API_KEY?.trim(),
      kiraKey: fromClient('KIRA_API_KEY') || process.env.KIRA_API_KEY?.trim(),
      kiraCodeKey: fromClient('KIRA_CODE_API_KEY') || process.env.KIRA_CODE_API_KEY?.trim(),
      nemotronKey: fromClient('NEMOTRON_API_KEY') || process.env.NEMOTRON_API_KEY?.trim(),
      geminiKey: fromClient('GEMINI_API_KEY') || process.env.GEMINI_API_KEY?.trim(),
      openaiKey: fromClient('OPENAI_API_KEY') || process.env.OPENAI_API_KEY?.trim(),
    };
  }

  /**
   * Checks which providers have keys configured.
   */
  static getAvailableProviders(keys: ResolvedAiKeys): string[] {
    const available: string[] = [];
    if (keys.anthropicKey) available.push('claude');
    if (!this.nonClaudeAllowed()) return available;
    if (keys.kiraCodeKey) available.push('kira-coding');
    if (keys.kiraKey) available.push('kira-general');
    if (keys.nemotronKey) available.push('nemotron-ultra');
    if (keys.geminiKey) available.push('gemini');
    if (keys.openaiKey) available.push('openai');
    return available;
  }

  /**
   * Founder policy: Claude is the only AI provider unless ALLOW_NON_CLAUDE_PROVIDERS=true.
   * The other provider code stays in place but is not called by default.
   */
  static nonClaudeAllowed(): boolean {
    return process.env.ALLOW_NON_CLAUDE_PROVIDERS === 'true';
  }

  static defaultClaudeModel(): string {
    return process.env.CLAUDE_MODEL?.trim() || 'claude-sonnet-5-5';
  }

  /**
   * Maps SiteHub's "thinking level" setting to Claude's effort control.
   * Current Claude models think adaptively and reject temperature/top_p/top_k,
   * so effort is the knob for depth vs. speed/cost.
   */
  static effortFromThinkingLevel(level?: string): ClaudeEffort | undefined {
    if (!level) return undefined;
    if (level === 'none' || level === 'low') return 'low';
    if (level === 'medium') return 'medium';
    if (level === 'high') return 'high';
    if (level === 'max') return 'max';
    return undefined;
  }

  /** Models that support server-side refusal fallbacks (Haiku 5.5 does not). */
  private static supportsServerFallback(model: string): boolean {
    return /^claude-(opus-5-5|sonnet-5-5|opus-5|fable-5)/.test(model);
  }

  /**
   * Calls the Anthropic Messages API directly (no SDK dependency needed).
   */
  static async callClaude(
    apiKey: string,
    model: string,
    messages: LlmMessage[],
    systemInstruction?: string,
    maxTokens: number = 8000,
    timeoutMs: number = 90000,
    effort?: ClaudeEffort
  ): Promise<{ content: string; tokensIn?: number; tokensOut?: number }> {
    const system = systemInstruction || messages.find(m => m.role === 'system')?.content;
    const convo = messages
      .filter(m => m.role !== 'system')
      .map(m => ({ role: m.role as 'user' | 'assistant', content: m.content }));
    if (convo.length === 0 || convo[0].role !== 'user') {
      convo.unshift({ role: 'user', content: 'Continue.' });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const useFallback = this.supportsServerFallback(model);
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      };
      // If the model declines a request, let the API retry it on a suitable fallback model.
      if (useFallback) headers['anthropic-beta'] = 'server-side-fallback-2026-07-01';

      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model,
          max_tokens: maxTokens,
          ...(system ? { system } : {}),
          ...(effort ? { output_config: { effort } } : {}),
          ...(useFallback ? { fallbacks: 'default' } : {}),
          messages: convo,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        throw new Error(`Claude API returned HTTP ${response.status}: ${errorText.slice(0, 300)}`);
      }

      const data: any = await response.json();
      if (data.stop_reason === 'refusal') {
        const category = data.stop_details?.category ? ` (${data.stop_details.category})` : '';
        throw new Error(`Claude declined this request${category}. Try rephrasing the prompt.`);
      }
      const content = Array.isArray(data.content)
        ? data.content.filter((b: any) => b.type === 'text').map((b: any) => b.text).join('')
        : '';
      return { content, tokensIn: data.usage?.input_tokens, tokensOut: data.usage?.output_tokens };
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Calls an OpenAI-compatible API endpoint (KiraAI, NVIDIA NIM, OpenAI).
   */
  static async callOpenAiCompatible(
    baseUrl: string,
    apiKey: string,
    model: string,
    messages: LlmMessage[],
    temperature: number = 0.3,
    maxTokens: number = 4000,
    timeoutMs: number = 25000
  ): Promise<{ content: string; tokensIn?: number; tokensOut?: number }> {
    const url = `${baseUrl.replace(/\/+$/, '')}/chat/completions`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages,
          temperature,
          max_tokens: maxTokens,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        throw new Error(`Provider returned HTTP ${response.status}: ${errorText.slice(0, 300)}`);
      }

      const data: any = await response.json();
      const content = data.choices?.[0]?.message?.content || '';
      const tokensIn = data.usage?.prompt_tokens;
      const tokensOut = data.usage?.completion_tokens;

      return { content, tokensIn, tokensOut };
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Calls Google Gemini via @google/genai SDK.
   */
  static async callGemini(
    apiKey: string,
    model: string,
    messages: LlmMessage[],
    systemInstruction?: string,
    timeoutMs: number = 25000
  ): Promise<{ content: string; tokensIn?: number; tokensOut?: number }> {
    const ai = new GoogleGenAI({ apiKey });

    // Extract user content and system prompt
    const userMessages = messages.filter(m => m.role === 'user' || m.role === 'assistant');
    const combinedContent = userMessages.map(m => `${m.role}: ${m.content}`).join('\n\n');
    const sysPrompt = systemInstruction || messages.find(m => m.role === 'system')?.content;

    const response = await ai.models.generateContent({
      model: model || 'gemini-2.5-flash',
      contents: combinedContent,
      config: {
        systemInstruction: sysPrompt,
        responseMimeType: 'application/json',
      },
    });

    const content = response.text || '';
    const tokensIn = response.usageMetadata?.promptTokenCount;
    const tokensOut = response.usageMetadata?.candidatesTokenCount;

    return { content, tokensIn, tokensOut };
  }

  /**
   * Executes LLM call with intelligent fallback across configured providers.
   */
  static async executeWithFallback(
    messages: LlmMessage[],
    requestedModel: string = 'auto',
    clientKeys?: Record<string, string>,
    systemInstruction?: string
  ): Promise<ProviderCallResult> {
    const startTime = performance.now();
    const keys = this.getResolvedKeys(clientKeys);
    const errors: string[] = [];

    // Define priority chain based on user keys
    // Priority:
    // 1. Kira Code (DeepSeek / GLM) if key exists
    // 2. Gemini if key exists
    // 3. Nemotron 3 Ultra if key exists
    // 4. Kira General if key exists
    // 5. OpenAI if key exists

    interface CallTarget {
      provider: string;
      model: string;
      caller: () => Promise<{ content: string; tokensIn?: number; tokensOut?: number }>;
    }

    const targets: CallTarget[] = [];

    // Claude first (founder policy: Claude is the primary/only provider)
    if (keys.anthropicKey) {
      const claudeModel =
        requestedModel && requestedModel.startsWith('claude') ? requestedModel : this.defaultClaudeModel();
      targets.push({
        provider: 'claude',
        model: claudeModel,
        // Full website JSON can be large: allow 16k output tokens and 3 minutes.
        caller: () => this.callClaude(keys.anthropicKey!, claudeModel, messages, systemInstruction, 16000, 180000),
      });
    }

    const allowOthers = this.nonClaudeAllowed();

    // User explicitly requested a model
    if (allowOthers && requestedModel && requestedModel !== 'auto') {
      if (requestedModel.includes('deepseek') || requestedModel.includes('glm')) {
        if (keys.kiraCodeKey) {
          targets.push({
            provider: 'kira-coding',
            model: requestedModel,
            caller: () =>
              this.callOpenAiCompatible(
                process.env.KIRA_BASE_URL || 'https://api.kiraai.vn/v1',
                keys.kiraCodeKey!,
                requestedModel,
                messages
              ),
          });
        }
      } else if (requestedModel.includes('gemini')) {
        if (keys.geminiKey) {
          targets.push({
            provider: 'gemini',
            model: requestedModel,
            caller: () => this.callGemini(keys.geminiKey!, requestedModel, messages, systemInstruction),
          });
        }
      } else if (requestedModel.includes('nemotron')) {
        if (keys.nemotronKey) {
          targets.push({
            provider: 'nemotron-ultra',
            model: 'nvidia/nemotron-3-ultra',
            caller: () =>
              this.callOpenAiCompatible(
                'https://integrate.api.nvidia.com/v1',
                keys.nemotronKey!,
                'nvidia/nemotron-3-ultra',
                messages
              ),
          });
        }
      }
    }

    // Add fallback options based on available keys (only when non-Claude providers are allowed)
    if (allowOthers && keys.kiraCodeKey && !targets.some(t => t.provider === 'kira-coding')) {
      targets.push({
        provider: 'kira-coding',
        model: 'deepseek-v4.1-flash',
        caller: () =>
          this.callOpenAiCompatible(
            process.env.KIRA_BASE_URL || 'https://api.kiraai.vn/v1',
            keys.kiraCodeKey!,
            'deepseek-v4.1-flash',
            messages
          ),
      });
    }

    if (allowOthers && keys.geminiKey && !targets.some(t => t.provider === 'gemini')) {
      targets.push({
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        caller: () => this.callGemini(keys.geminiKey!, 'gemini-2.5-flash', messages, systemInstruction),
      });
    }

    if (allowOthers && keys.nemotronKey && !targets.some(t => t.provider === 'nemotron-ultra')) {
      targets.push({
        provider: 'nemotron-ultra',
        model: 'nvidia/nemotron-3-ultra',
        caller: () =>
          this.callOpenAiCompatible(
            'https://integrate.api.nvidia.com/v1',
            keys.nemotronKey!,
            'nvidia/nemotron-3-ultra',
            messages
          ),
      });
    }

    if (allowOthers && keys.kiraKey && !targets.some(t => t.provider === 'kira-general')) {
      targets.push({
        provider: 'kira-general',
        model: 'kira-general-strong',
        caller: () =>
          this.callOpenAiCompatible(
            process.env.KIRA_BASE_URL || 'https://api.kiraai.vn/v1',
            keys.kiraKey!,
            'kira-general-strong',
            messages
          ),
      });
    }

    if (allowOthers && keys.openaiKey && !targets.some(t => t.provider === 'openai')) {
      targets.push({
        provider: 'openai',
        model: 'gpt-4o',
        caller: () =>
          this.callOpenAiCompatible(
            'https://api.openai.com/v1',
            keys.openaiKey!,
            'gpt-4o',
            messages
          ),
      });
    }

    // If no real keys are configured at all
    if (targets.length === 0) {
      return {
        success: false,
        provider: 'none',
        model: 'none',
        durationMs: Math.round(performance.now() - startTime),
        error: 'NO_API_KEYS_CONFIGURED: Set ANTHROPIC_API_KEY in the Render environment variables (Claude API key from console.anthropic.com).',
      };
    }

    // Try each target in sequence
    for (const target of targets) {
      try {
        const result = await target.caller();
        const durationMs = Math.round(performance.now() - startTime);

        if (result.content && result.content.trim()) {
          return {
            success: true,
            content: result.content,
            provider: target.provider,
            model: target.model,
            tokensIn: result.tokensIn,
            tokensOut: result.tokensOut,
            durationMs,
          };
        }
      } catch (err: any) {
        errors.push(`${target.provider} (${target.model}): ${err.message}`);
        console.warn(`[AI Provider Failed] ${target.provider}: ${err.message}`);
      }
    }

    const durationMs = Math.round(performance.now() - startTime);
    return {
      success: false,
      provider: targets[0]?.provider || 'unknown',
      model: targets[0]?.model || 'unknown',
      durationMs,
      error: `All AI providers failed:\n${errors.join('\n')}`,
    };
  }
}
