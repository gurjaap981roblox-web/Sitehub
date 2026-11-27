/**
 * SiteHub AI provider registry — Claude only.
 * Keys come from the server environment (ANTHROPIC_API_KEY). Browser-supplied keys are ignored.
 */

import { CLAUDE_MODELS, claudeComplete, isClaudeConfigured, resolveClaudeModel } from './claude';
import { recordSpend } from '../security/guard';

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
  costUsd?: number;
  durationMs: number;
  error?: string;
  isFallback?: boolean;
}

export interface ResolvedAiKeys {
  anthropicKey?: string;
}

export class AiProviderRegistry {
  /** Client-supplied keys are deliberately ignored. */
  static getResolvedKeys(_clientKeys?: Record<string, string>): ResolvedAiKeys {
    return { anthropicKey: process.env.ANTHROPIC_API_KEY?.trim() || undefined };
  }

  static getAvailableProviders(keys: ResolvedAiKeys): string[] {
    return keys.anthropicKey ? ['claude'] : [];
  }

  /**
   * Calls Claude. If the requested model fails, retries once with the other Claude tier.
   */
  static async executeWithFallback(
    messages: LlmMessage[],
    requestedModel: string = 'auto',
    _clientKeys?: Record<string, string>,
    systemInstruction?: string,
    options: { maxTokens?: number; preferFast?: boolean } = {}
  ): Promise<ProviderCallResult> {
    const startTime = performance.now();
    if (!isClaudeConfigured()) {
      return {
        success: false,
        provider: 'none',
        model: 'none',
        durationMs: 0,
        error: 'NO_API_KEYS_CONFIGURED: set ANTHROPIC_API_KEY in the Render dashboard (Environment).',
      };
    }

    const primary = resolveClaudeModel(
      requestedModel,
      options.preferFast ? CLAUDE_MODELS.fast : CLAUDE_MODELS.full
    );
    const secondary = primary === CLAUDE_MODELS.full ? CLAUDE_MODELS.fast : CLAUDE_MODELS.full;
    const errors: string[] = [];

    for (const [i, model] of [primary, secondary].entries()) {
      try {
        const r = await claudeComplete({
          system: systemInstruction,
          messages,
          model,
          maxTokens: options.maxTokens ?? 16000,
        });
        recordSpend(r.costUsd);
        if (r.text.trim()) {
          return {
            success: true,
            content: r.text,
            provider: 'claude',
            model: r.model,
            tokensIn: r.tokensIn,
            tokensOut: r.tokensOut,
            costUsd: r.costUsd,
            durationMs: Math.round(performance.now() - startTime),
            isFallback: i > 0,
          };
        }
      } catch (err: any) {
        errors.push(`${model}: ${err.message}`);
        console.warn(`[AI Provider Failed] ${model}: ${err.message}`);
        // Auth/billing errors will not be fixed by switching models.
        if (/HTTP (401|403|402)/.test(err.message)) break;
      }
    }

    return {
      success: false,
      provider: 'claude',
      model: primary,
      durationMs: Math.round(performance.now() - startTime),
      error: `Claude request failed:\n${errors.join('\n')}`,
    };
  }
}
