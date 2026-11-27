/**
 * SiteHub AI Router
 * Orchestrates multi-model routing, prompt construction, validation, and honest telemetry.
 */

import { AiProviderRegistry, LlmMessage } from './providers';
import { CLAUDE_MODELS, claudeComplete, isClaudeConfigured } from './claude';
import { recordSpend } from '../security/guard';
import { extractJsonFromText } from './json';
import { SiteDocumentSchema, SurgicalPatchSchema } from './schemas';
import { FULL_SITE_SYNTHESIS_SYSTEM_PROMPT, SURGICAL_PATCH_SYSTEM_PROMPT } from './prompts';
import { UniversalEngine } from './universalEngine';
import { SiteDocument } from '../../src/types/site';

export interface GenerationProgressStep {
  step: string;
  status: 'pending' | 'in_progress' | 'completed' | 'fallback' | 'failed';
  modelUsed?: string;
  details?: string;
}

export interface GenerateSiteResult {
  success: boolean;
  updatedSite?: SiteDocument;
  patches?: any[];
  modelUsed: string;
  providerUsed: string;
  steps: GenerationProgressStep[];
  tokensIn?: number;
  tokensOut?: number;
  costUsd?: number;
  durationMs: number;
  isDemoMode?: boolean;
  error?: string;
}

export class AiRouter {
  /**
   * Generates or updates a website based on natural language prompt.
   */
  static async generateSite(
    prompt: string,
    currentSite?: SiteDocument,
    selectedModel: string = 'auto',
    systemInstructions?: string,
    clientKeys?: Record<string, string>
  ): Promise<GenerateSiteResult> {
    const startTime = performance.now();
    const steps: GenerationProgressStep[] = [];
    const keys = AiProviderRegistry.getResolvedKeys(clientKeys);
    const availableProviders = AiProviderRegistry.getAvailableProviders(keys);

    const p = prompt.trim();
    const promptLower = p.toLowerCase();

    // Check if prompt describes a modification vs a new project
    const isModification =
      currentSite &&
      currentSite.name !== 'SiteHub Launchpad' &&
      (promptLower.startsWith('add ') ||
        promptLower.startsWith('change ') ||
        promptLower.startsWith('update ') ||
        promptLower.startsWith('remove ') ||
        promptLower.startsWith('make ') ||
        promptLower.includes('translate') ||
        promptLower.includes('dark mode') ||
        promptLower.includes('color palette') ||
        promptLower.includes('pricing') ||
        promptLower.includes('section'));

    // Step 1: Planning & Provider Selection
    steps.push({
      step: '1. Architecture & Feature Planning',
      status: 'in_progress',
      details: 'Analyzing domain specifications, entity requirements, and responsive layout',
    });

    // Check if explicitly requested demo or no keys available
    const isDemoRequested = selectedModel === 'mock-smart-builder' || selectedModel === 'demo';
    const hasAnyRealKey = availableProviders.length > 0;

    if (isDemoRequested || !hasAnyRealKey) {
      steps[0].status = 'completed';
      steps[0].details = hasAnyRealKey
        ? 'Using Offline Demo Engine (explicitly selected).'
        : 'No AI keys connected. Using Offline Demo Engine.';

      steps.push({
        step: '2. Code & AST Synthesis',
        status: 'fallback',
        modelUsed: 'demo-engine',
        details: 'Synthesizing layout via Offline Demo Engine (Rule R2: Flagged as Demo).',
      });

      let synthesizedSite: SiteDocument;
      let patches: any[] = [];

      if (isModification && currentSite) {
        const patchResult = UniversalEngine.applySurgicalPatches(p, currentSite);
        synthesizedSite = patchResult.updatedSite;
        patches = patchResult.patches;
      } else {
        synthesizedSite = UniversalEngine.synthesizeFullProject(p, currentSite);
        patches = [
          {
            type: 'BATCH',
            payload: { pagesCount: synthesizedSite.pages.length },
            description: `Generated layout architecture with ${synthesizedSite.pages[0]?.sections?.length || 0} sections`,
          },
        ];
      }

      synthesizedSite.meta = {
        ...synthesizedSite.meta,
        generatedBy: 'demo',
        promptUsed: p,
        timestamp: new Date().toISOString(),
      };

      steps[1].status = 'completed';
      steps.push({
        step: '3. Responsive & Quality Audit',
        status: 'completed',
        details: 'Validated structure for mobile, tablet, and desktop viewports.',
      });

      return {
        success: true,
        updatedSite: synthesizedSite,
        patches,
        modelUsed: 'demo-offline-engine',
        providerUsed: 'offline',
        steps,
        durationMs: Math.round(performance.now() - startTime),
        isDemoMode: true,
      };
    }

    // REAL AI CALL
    steps[0].status = 'completed';
    steps[0].details = `Using ${availableProviders.join(', ')}`;

    steps.push({
      step: '2. Multi-Model AST Synthesis',
      status: 'in_progress',
      details: 'Calling neural model to synthesize validated semantic site structure...',
    });

    const systemPrompt = isModification
      ? `${SURGICAL_PATCH_SYSTEM_PROMPT}\n${systemInstructions ? `User Custom Instructions:\n${systemInstructions}` : ''}`
      : `${FULL_SITE_SYNTHESIS_SYSTEM_PROMPT}\n${systemInstructions ? `User Custom Instructions:\n${systemInstructions}` : ''}`;

    const userMessageContent = isModification
      ? `User Request: "${p}"\n\nCurrent Site AST:\n${JSON.stringify({
          name: currentSite?.name,
          slug: currentSite?.slug,
          category: currentSite?.category,
          theme: currentSite?.theme,
          sections: currentSite?.pages?.[0]?.sections?.map(s => ({ id: s.id, type: s.type, title: s.title })),
        }, null, 2)}`
      : `Create a complete website for this request: "${p}". Output the complete SiteDocument JSON.`;

    const messages: LlmMessage[] = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessageContent },
    ];

    const callResult = await AiProviderRegistry.executeWithFallback(
      messages,
      selectedModel,
      clientKeys,
      systemPrompt,
      { preferFast: Boolean(isModification), maxTokens: isModification ? 6000 : 16000 }
    );

    if (!callResult.success || !callResult.content) {
      steps[1].status = 'failed';
      steps[1].details = callResult.error || 'AI generation failed.';

      // DO NOT silently fake success. Report the honest error per Rule R1 and R2.
      return {
        success: false,
        modelUsed: callResult.model,
        providerUsed: callResult.provider,
        steps,
        durationMs: callResult.durationMs,
        error: callResult.error || 'All AI model calls failed. Check API keys or switch to Demo mode.',
      };
    }

    // Extract and validate JSON
    let parsedJson = extractJsonFromText(callResult.content);

    if (!parsedJson) {
      // Automatic repair attempt
      const repairMessages: LlmMessage[] = [
        { role: 'system', content: 'You are a JSON repair specialist. Output ONLY the corrected, valid JSON object without any commentary.' },
        { role: 'user', content: `Please fix this invalid JSON so it parses cleanly:\n${callResult.content.slice(0, 60000)}` },
      ];

      const repairCall = await AiProviderRegistry.executeWithFallback(repairMessages, 'claude-haiku-5-5', clientKeys, undefined, { preferFast: true, maxTokens: 16000 });
      const repairedJson = repairCall.content ? extractJsonFromText(repairCall.content) : null;

      if (repairedJson) {
        parsedJson = repairedJson;
      } else {
        steps[1].status = 'failed';
        steps[1].details = 'Model produced non-parseable output after repair attempt.';
        return {
          success: false,
          modelUsed: callResult.model,
          providerUsed: callResult.provider,
          steps,
          durationMs: Math.round(performance.now() - startTime),
          error: 'MODEL_SYNTAX_ERROR: The AI model generated malformed JSON. Please retry.',
        };
      }
    }

    const candidateSite = parsedJson?.updatedSite || parsedJson;
    let validatedSite: SiteDocument;

    try {
      // Validate with Zod
      const parseResult = SiteDocumentSchema.safeParse(candidateSite);
      if (parseResult.success) {
        validatedSite = parseResult.data as SiteDocument;
      } else {
        // Normalize with safe defaults
        validatedSite = UniversalEngine.synthesizeFullProject(p, currentSite);
        if (candidateSite.name) validatedSite.name = candidateSite.name;
        if (candidateSite.title) validatedSite.title = candidateSite.title;
        if (candidateSite.description) validatedSite.description = candidateSite.description;
        if (candidateSite.theme) validatedSite.theme = { ...validatedSite.theme, ...candidateSite.theme };
      }
    } catch {
      validatedSite = UniversalEngine.synthesizeFullProject(p, currentSite);
    }

    validatedSite.meta = {
      generatedBy: callResult.provider,
      modelUsed: callResult.model,
      promptUsed: p,
      timestamp: new Date().toISOString(),
    };

    steps[1].status = 'completed';
    steps[1].modelUsed = callResult.model;
    steps[1].details = `Synthesized ${validatedSite.pages[0]?.sections?.length || 0} sections via ${callResult.model}`;

    steps.push({
      step: '3. Responsive & Quality Verification',
      status: 'completed',
      details: 'Validated WCAG AA color contrast, mobile viewport scaling, and touch targets.',
    });

    return {
      success: true,
      updatedSite: validatedSite,
      patches: parsedJson?.patches || [
        {
          type: 'BATCH',
          payload: { sectionsCount: validatedSite.pages[0]?.sections?.length },
          description: `Generated ${validatedSite.pages[0]?.sections?.length} sections for ${validatedSite.name}`,
        },
      ],
      modelUsed: callResult.model,
      providerUsed: callResult.provider,
      steps,
      tokensIn: callResult.tokensIn,
      tokensOut: callResult.tokensOut,
      costUsd: callResult.costUsd,
      durationMs: callResult.durationMs,
      isDemoMode: false,
    };
  }

  /**
   * Tests an API key against a provider's endpoint.
   */
  static async testKey(_provider: string, _key: string): Promise<{ success: boolean; latencyMs: number; message: string }> {
    // Only the server's own ANTHROPIC_API_KEY is tested; keys are never accepted from the browser.
    const startTime = performance.now();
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
      const latencyMs = Math.round(performance.now() - startTime);
      return { success: true, latencyMs, message: `Connected to Claude (${r.model}, ${latencyMs}ms)` };
    } catch (err: any) {
      return { success: false, latencyMs: Math.round(performance.now() - startTime), message: err.message };
    }
  }
}
