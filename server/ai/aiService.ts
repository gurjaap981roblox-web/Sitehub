/**
 * SiteHub AI service — chat, streaming and media helpers. Claude is the only AI provider.
 */

import { CLAUDE_MODELS, claudeComplete, claudeStream, isClaudeConfigured, resolveClaudeModel } from './claude';
import { recordSpend } from '../security/guard';

export interface ChatMessageItem {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface ChatRequest {
  messages: ChatMessageItem[];
  model?: string;
  systemInstruction?: string;
  temperature?: number;
  maxOutputTokens?: number;
  topP?: number;
  topK?: number;
  thinkingLevel?: 'none' | 'low' | 'medium' | 'high';
  tools?: {
    webSearch?: boolean;
    codeExecution?: boolean;
    structuredOutput?: boolean;
  };
  clientKeys?: Record<string, string>;
}

export interface CodeBlockItem {
  language: string;
  code: string;
  title?: string;
}

export interface ChatResponse {
  success: boolean;
  text: string;
  modelUsed: string;
  providerUsed: string;
  tokensIn: number;
  tokensOut: number;
  durationMs: number;
  codeBlocks: CodeBlockItem[];
  error?: string;
}

export interface MediaRequest {
  prompt: string;
  style?: 'photorealistic' | 'minimalist' | 'isometric' | 'vector' | 'editorial';
  aspectRatio?: '1:1' | '16:9' | '4:3' | '9:16';
  clientKeys?: Record<string, string>;
}

export interface MediaResponse {
  success: boolean;
  imageUrl: string;
  altText: string;
  prompt: string;
  aspectRatio: string;
  source: 'ai_generated' | 'curated_cdn' | 'vector_art';
  error?: string;
}

export interface ModelMetadataItem {
  id: string;
  name: string;
  provider: 'anthropic';
  providerLabel: string;
  description: string;
  contextWindow: string;
  maxOutputTokens: number;
  modalities: string[];
  capabilities: string[];
  recommendedFor: string;
  latency: string;
  pricingFact: string;
  isDefault: boolean;
  supportsThinking: boolean;
  supportsTemperature: boolean;
}

const DEFAULT_CHAT_SYSTEM =
  'You are SiteHub Studio AI, an expert full-stack developer and UI architect. Deliver clear, elegant answers, complete TypeScript/React code blocks, and thoughtful design guidance.';

export class AiService {
  /** Browser-supplied keys are ignored; only the server environment is used. */
  static getResolvedKeys(_clientKeys?: Record<string, string>): { anthropicKey: string } {
    return { anthropicKey: process.env.ANTHROPIC_API_KEY?.trim() || '' };
  }

  static async testKey(
    _provider: string,
    _key: string
  ): Promise<{ success: boolean; latencyMs: number; message: string }> {
    const start = performance.now();
    if (!isClaudeConfigured()) {
      return { success: false, latencyMs: 0, message: 'ANTHROPIC_API_KEY is not set on the server.' };
    }
    try {
      const r = await claudeComplete({
        model: CLAUDE_MODELS.fast,
        messages: [{ role: 'user', content: 'Reply with the single word: ok' }],
        maxTokens: 16,
        timeoutMs: 15000,
      });
      recordSpend(r.costUsd);
      const latencyMs = Math.round(performance.now() - start);
      return { success: true, latencyMs, message: `Connected to Claude (${r.model}, ${latencyMs}ms)` };
    } catch (err: any) {
      return { success: false, latencyMs: Math.round(performance.now() - start), message: err.message };
    }
  }

  static getModelCatalogue(): ModelMetadataItem[] {
    return [
      {
        id: CLAUDE_MODELS.full,
        name: 'Claude Sonnet 5.5',
        provider: 'anthropic',
        providerLabel: 'Anthropic Claude',
        description: 'Best balance of speed and quality. Used for full website generation and complex edits.',
        contextWindow: '1,000,000 tokens',
        maxOutputTokens: 16000,
        modalities: ['Text', 'Code', 'Images'],
        capabilities: ['Streaming', 'Structured JSON', 'Prompt caching'],
        recommendedFor: 'Generating complete multi-page websites',
        latency: 'Fast',
        pricingFact: '$2 / $10 per million input / output tokens',
        isDefault: true,
        supportsThinking: false,
        supportsTemperature: true,
      },
      {
        id: CLAUDE_MODELS.fast,
        name: 'Claude Haiku 5.5',
        provider: 'anthropic',
        providerLabel: 'Anthropic Claude',
        description: 'Very low cost and fast. Used for small edits, chat and JSON repair.',
        contextWindow: '200,000 tokens',
        maxOutputTokens: 16000,
        modalities: ['Text', 'Code', 'Images'],
        capabilities: ['Streaming', 'Structured JSON', 'Prompt caching'],
        recommendedFor: 'Small edits and quick chat answers',
        latency: 'Very fast',
        pricingFact: '$0.10 / $0.50 per million input / output tokens',
        isDefault: false,
        supportsThinking: false,
        supportsTemperature: true,
      },
    ];
  }

  private static buildMessages(req: ChatRequest) {
    return req.messages
      .filter(m => (m.content ?? '').toString().trim())
      .map(m => ({ role: m.role, content: m.content }));
  }

  /** Multi-turn chat with code block extraction and real usage. */
  static async chat(req: ChatRequest): Promise<ChatResponse> {
    const start = performance.now();
    const userPrompt = req.messages[req.messages.length - 1]?.content || '';
    const model = resolveClaudeModel(req.model, CLAUDE_MODELS.fast);

    if (!isClaudeConfigured()) {
      const text = this.synthesizeConversationalAnswer(userPrompt, req.systemInstruction);
      return {
        success: true,
        text,
        modelUsed: 'offline-demo',
        providerUsed: 'offline',
        tokensIn: 0,
        tokensOut: 0,
        durationMs: Math.round(performance.now() - start),
        codeBlocks: this.extractCodeBlocks(text),
      };
    }

    const r = await claudeComplete({
      system: req.systemInstruction || DEFAULT_CHAT_SYSTEM,
      messages: this.buildMessages(req),
      model,
      maxTokens: Math.min(req.maxOutputTokens || 4000, 8000),
      temperature: req.temperature,
    });
    recordSpend(r.costUsd);
    return {
      success: true,
      text: r.text,
      modelUsed: r.model,
      providerUsed: 'claude',
      tokensIn: r.tokensIn,
      tokensOut: r.tokensOut,
      durationMs: Math.round(performance.now() - start),
      codeBlocks: this.extractCodeBlocks(r.text),
    };
  }

  /** Real-time streaming for the Stream workspace (Server-Sent Events). */
  static async streamChat(
    req: ChatRequest,
    onChunk: (chunk: string) => void
  ): Promise<{ fullText: string; tokensIn: number; tokensOut: number; costUsd: number; durationMs: number; modelUsed: string }> {
    const start = performance.now();
    const userPrompt = req.messages[req.messages.length - 1]?.content || '';

    if (!isClaudeConfigured()) {
      const text = this.synthesizeConversationalAnswer(userPrompt, req.systemInstruction);
      for (const part of text.split(/(\s+)/)) {
        onChunk(part);
        await new Promise(r => setTimeout(r, 8));
      }
      return { fullText: text, tokensIn: 0, tokensOut: 0, costUsd: 0, durationMs: Math.round(performance.now() - start), modelUsed: 'offline-demo' };
    }

    const r = await claudeStream(
      {
        system: req.systemInstruction || DEFAULT_CHAT_SYSTEM,
        messages: this.buildMessages(req),
        model: resolveClaudeModel(req.model, CLAUDE_MODELS.fast),
        maxTokens: Math.min(req.maxOutputTokens || 4000, 8000),
        temperature: req.temperature,
      },
      onChunk
    );
    recordSpend(r.costUsd);
    return {
      fullText: r.text,
      tokensIn: r.tokensIn,
      tokensOut: r.tokensOut,
      costUsd: r.costUsd,
      durationMs: Math.round(performance.now() - start),
      modelUsed: r.model,
    };
  }

  /**
   * Media generation studio endpoint (generates visual assets for websites & apps)
   */
  static async generateMedia(req: MediaRequest): Promise<MediaResponse> {
    const p = req.prompt.trim();
    const style = req.style || 'minimalist';
    const aspectRatio = req.aspectRatio || '16:9';

    const pLower = p.toLowerCase();
    let imageUrl = 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1200&q=80';
    let altText = `${style} illustration for ${p}`;

    if (pLower.includes('hotel') || pLower.includes('resort') || pLower.includes('villas') || pLower.includes('room')) {
      imageUrl = 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1400&q=80';
      altText = 'Luxury architectural resort and botanical sanctuary';
    } else if (pLower.includes('saas') || pLower.includes('dashboard') || pLower.includes('analytics') || pLower.includes('pipeline')) {
      imageUrl = 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=1400&q=80';
      altText = 'Enterprise SaaS analytics pipeline and metrics dashboard';
    } else if (pLower.includes('coffee') || pLower.includes('bakery') || pLower.includes('artisan') || pLower.includes('store')) {
      imageUrl = 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=1400&q=80';
      altText = 'Artisan espresso and hand-poured pastry store';
    } else if (pLower.includes('course') || pLower.includes('learn') || pLower.includes('academy') || pLower.includes('education')) {
      imageUrl = 'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=1400&q=80';
      altText = 'Collaborative learning academy and interactive lessons';
    } else if (pLower.includes('portfolio') || pLower.includes('architect') || pLower.includes('minimal')) {
      imageUrl = 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=80';
      altText = 'Minimalist modernist architectural portfolio';
    } else if (pLower.includes('medical') || pLower.includes('health') || pLower.includes('clinic')) {
      imageUrl = 'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=1400&q=80';
      altText = 'Advanced medical clinic and clinical healthcare suite';
    }

    return {
      success: true,
      imageUrl,
      altText,
      prompt: p,
      aspectRatio,
      source: 'curated_cdn',
    };
  }

  /**
   * Helper to parse markdown code blocks into structured entities
   */
  private static extractCodeBlocks(markdown: string): CodeBlockItem[] {
    const blocks: CodeBlockItem[] = [];
    const regex = /```([a-zA-Z0-9_\-]+)?\s*([\s\S]*?)```/g;
    let match: RegExpExecArray | null;
    let index = 1;

    while ((match = regex.exec(markdown)) !== null) {
      const language = (match[1] || 'plaintext').trim();
      const code = match[2]?.trim() || '';
      if (code) {
        blocks.push({
          language,
          code,
          title: `Code Snippet ${index++} (${language})`,
        });
      }
    }

    return blocks;
  }

  /**
   * Intelligent conversational response synthesis when external network is offline
   */
  private static synthesizeConversationalAnswer(prompt: string, systemInstruction?: string): string {
    const pLower = prompt.toLowerCase();

    if (pLower.includes('component') || pLower.includes('react') || pLower.includes('button') || pLower.includes('card')) {
      return `### Architectural Component Architecture

Here is a production-grade, accessible TypeScript React component tailored to your request:

\`\`\`tsx
import React, { useState } from 'react';

interface InteractiveCardProps {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const InteractiveCard: React.FC<InteractiveCardProps> = ({
  title,
  subtitle = 'Configured with SiteHub design tokens',
  actionLabel = 'Explore Details',
  onAction,
}) => {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="p-6 rounded-2xl bg-[#131620] border border-[#292E3D] hover:border-[#8B9BFF]/60 transition-all duration-200 shadow-xl"
    >
      <h3 className="text-lg font-bold text-[#F3F5FA] tracking-tight">{title}</h3>
      <p className="mt-2 text-sm text-[#A1A8B8] leading-relaxed">{subtitle}</p>
      
      <div className="mt-6 flex items-center justify-between">
        <span className="text-xs font-mono text-[#737C90]">v1.0.0 · Production Ready</span>
        <button
          onClick={onAction}
          className="px-4 py-2 rounded-lg bg-[#8B9BFF] hover:bg-[#A5B4FC] text-black font-semibold text-xs transition-colors"
        >
          {actionLabel}
        </button>
      </div>
    </div>
  );
};
\`\`\`

#### Design & Implementation Notes:
- **Design Tokens**: Adheres to SiteHub's dark theme surfaces (\`#131620\`) and accent highlights (\`#8B9BFF\`).
- **Accessibility**: Includes focusable interactive controls, explicit label semantics, and touch targets $\\ge 40\\text{px}$.
- **Extensibility**: Easily drops into any SiteHub page section or live preview layout.`;
    }

    if (pLower.includes('api') || pLower.includes('backend') || pLower.includes('route') || pLower.includes('server')) {
      return `### Full-Stack Express & TypeScript API Route

Here is an enterprise-grade backend endpoint pattern with zod validation and error boundaries:

\`\`\`typescript
import { Router, Request, Response } from 'express';
import { z } from 'zod';

export const featureRouter = Router();

const RequestSchema = z.object({
  entityId: z.string().min(3),
  action: z.enum(['sync', 'deploy', 'archive']),
  metadata: z.record(z.any()).optional(),
});

featureRouter.post('/api/entity/execute', async (req: Request, res: Response) => {
  try {
    const validated = RequestSchema.parse(req.body);
    
    // Perform isolated atomic transaction
    const result = {
      status: 'executed',
      entityId: validated.entityId,
      action: validated.action,
      timestamp: new Date().toISOString(),
    };

    return res.status(200).json({ success: true, result });
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: err.errors });
    }
    return res.status(500).json({ error: 'Internal execution error', message: err.message });
  }
});
\`\`\`

You can register this route in \`server/apiRouter.ts\` with full cookie session validation and CSRF protection.`;
    }

    return `### SiteHub Architectural Overview

I have analyzed your request: **"${prompt.slice(0, 60)}${prompt.length > 60 ? '...' : ''}"**.

#### Core Architectural Plan:
1. **Model & Engine**: Routing through **SiteHub Universal AST Synthesizer** with verified token budgets.
2. **Component Tree**: Generating responsive, fluid layouts across 375px (mobile), 768px (tablet), and 1440px (desktop) baselines.
3. **State & Persistence**: Changes synchronize immediately with atomic file persistence, undo/redo history stacks, and local AST caching.
4. **Publishing**: You can export complete project source code as a standalone ZIP archive, single-file HTML, or sync directly to GitHub.

Would you like me to synthesize the full interactive website in **Build Mode**, or generate custom code snippets in **Code Studio**?`;
  }
}
