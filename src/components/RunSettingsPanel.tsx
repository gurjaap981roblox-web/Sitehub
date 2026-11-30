/**
 * RunSettingsPanel Component
 * Contextual right-side settings panel inspired by professional AI developer studios.
 * Configures model selection, temperature, token limits, thinking level, tools, and system instructions.
 */

import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Cpu,
  HelpCircle,
  Info,
  RotateCcw,
  Sliders,
  Sparkles,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { RunSettings } from '../types/site';

export interface ModelOption {
  id: string;
  name: string;
  provider: 'anthropic' | 'google' | 'nvidia' | 'kira' | 'openai';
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
  /** Legacy providers only run when the server sets ALLOW_NON_CLAUDE_PROVIDERS=true. */
  legacy?: boolean;
}

export const SUPPORTED_MODELS: ModelOption[] = [
  {
    id: 'claude-sonnet-5-5',
    name: 'Claude Sonnet 5.5',
    provider: 'anthropic',
    providerLabel: 'Anthropic Claude',
    description: 'Fast, highly capable model for everyday coding, website generation, and chat. SiteHub default.',
    contextWindow: '1,000,000 tokens',
    maxOutputTokens: 32768,
    modalities: ['Text', 'Code', 'Images'],
    capabilities: ['Adaptive Thinking', 'Effort Control', 'Tool Use', 'Structured JSON'],
    recommendedFor: 'Default model for chat, streaming, and full website generation',
    latency: 'Fast',
    pricingFact: '$2 / $10 per 1M input / output tokens',
    isDefault: true,
    supportsThinking: true,
    supportsTemperature: false,
  },
  {
    id: 'claude-opus-5-5',
    name: 'Claude Opus 5.5',
    provider: 'anthropic',
    providerLabel: 'Anthropic Claude',
    description: 'Most capable Opus model for complex multi-page apps, deep refactoring, and hard debugging.',
    contextWindow: '1,000,000 tokens',
    maxOutputTokens: 32768,
    modalities: ['Text', 'Code', 'Images'],
    capabilities: ['Adaptive Thinking', 'Effort Control', 'Tool Use', 'Structured JSON'],
    recommendedFor: 'Complex architectures and high-stakes code generation',
    latency: 'Moderate',
    pricingFact: '$4 / $20 per 1M input / output tokens',
    isDefault: false,
    supportsThinking: true,
    supportsTemperature: false,
  },
  {
    id: 'claude-haiku-5-5',
    name: 'Claude Haiku 5.5',
    provider: 'anthropic',
    providerLabel: 'Anthropic Claude',
    description: 'Fastest and cheapest Claude model for quick edits, copywriting, and translations.',
    contextWindow: '1,000,000 tokens',
    maxOutputTokens: 32768,
    modalities: ['Text', 'Code', 'Images'],
    capabilities: ['Adaptive Thinking', 'Effort Control', 'Tool Use'],
    recommendedFor: 'Micro-edits, copy, translations, and high-volume tasks',
    latency: 'Fastest',
    pricingFact: '$0.10 / $0.50 per 1M input / output tokens (prompts up to 100K)',
    isDefault: false,
    supportsThinking: true,
    supportsTemperature: false,
  },
  {
    id: 'gemini-3.8-flash',
    name: 'Gemini 3.8 Flash',
    provider: 'google',
    providerLabel: 'Google Gemini',
    description: 'Ultra-fast multimodal model optimized for reasoning, agentic coding, and high-speed generation.',
    contextWindow: '1,048,576 tokens',
    maxOutputTokens: 8192,
    modalities: ['Text', 'Code', 'Images', 'Audio'],
    capabilities: ['Streaming', 'Thinking', 'Search Grounding', 'Structured JSON', 'Tool Calling'],
    recommendedFor: 'Default model for real-time chat, token streaming, and full website generation',
    latency: '~240ms TTFT',
    pricingFact: 'Google GenAI Standard Tier (verified 2026)',
    isDefault: false,
    supportsThinking: true,
    supportsTemperature: true,
    legacy: true,
  },
  {
    id: 'gemini-4-argon',
    name: 'Gemini 4 Argon',
    provider: 'google',
    providerLabel: 'Google Gemini',
    description: 'Flagship deep-reasoning foundation model built for multi-file AST architecture, security auditing, and complex engineering.',
    contextWindow: '2,097,152 tokens',
    maxOutputTokens: 16384,
    modalities: ['Text', 'Code', 'Images', 'Video'],
    capabilities: ['Streaming', 'Extended Thinking', 'Code Execution', 'AST Compilation'],
    recommendedFor: 'Complex enterprise architectures, deep refactoring, and logic debugging',
    latency: '~650ms TTFT',
    pricingFact: 'Google GenAI Paid Tier (verified 2026)',
    isDefault: false,
    supportsThinking: true,
    supportsTemperature: true,
    legacy: true,
  },
  {
    id: 'nvidia/nemotron-3-ultra',
    name: 'Nemotron 3 Ultra',
    provider: 'nvidia',
    providerLabel: 'NVIDIA NIM',
    description: 'Enterprise open model with exceptional strict-instruction compliance and accessibility heuristics.',
    contextWindow: '131,072 tokens',
    maxOutputTokens: 4096,
    modalities: ['Text', 'Code'],
    capabilities: ['Streaming', 'Accessibility Auditing', 'Layout Planning'],
    recommendedFor: 'Layout review, WCAG compliance checking, and responsive breakpoint testing',
    latency: '~390ms TTFT',
    pricingFact: 'NVIDIA NIM Developer API (verified 2026)',
    isDefault: false,
    supportsThinking: false,
    supportsTemperature: true,
    legacy: true,
  },
  {
    id: 'deepseek-v4.1-flash',
    name: 'DeepSeek V4.1 Flash',
    provider: 'kira',
    providerLabel: 'KiraAI / DeepSeek',
    description: 'Specialized code generation engine tailored for TypeScript, Tailwind CSS, and React component trees.',
    contextWindow: '128,000 tokens',
    maxOutputTokens: 8192,
    modalities: ['Text', 'Code'],
    capabilities: ['Streaming', 'Code Generation', 'Fast Completion'],
    recommendedFor: 'Rapid frontend component writing, CSS styling, and snippet generation',
    latency: '~310ms TTFT',
    pricingFact: 'KiraAI Developer API (verified 2026)',
    isDefault: false,
    supportsThinking: false,
    supportsTemperature: true,
    legacy: true,
  },
];

export const DEFAULT_RUN_SETTINGS: RunSettings = {
  model: 'claude-sonnet-5-5',
  provider: 'anthropic',
  temperature: 0.7,
  maxOutputTokens: 4096,
  topP: 0.95,
  topK: 40,
  thinkingLevel: 'medium',
  tools: {
    webSearch: false,
    codeExecution: false,
    structuredOutput: true,
  },
  systemInstructions:
    'You are SiteHub Studio AI, a senior full-stack software engineer and UI architect. Write clean, production-grade code, clear structural explanations, and thoughtful aesthetic recommendations.',
};

interface RunSettingsPanelProps {
  settings: RunSettings;
  onChangeSettings: (settings: RunSettings) => void;
  isOpen: boolean;
  onToggleOpen: () => void;
  estimatedPromptTokens?: number;
}

export const RunSettingsPanel: React.FC<RunSettingsPanelProps> = ({
  settings,
  onChangeSettings,
  isOpen,
  onToggleOpen,
  estimatedPromptTokens = 0,
}) => {
  const [showModelInfo, setShowModelInfo] = useState(false);
  const [isToolsOpen, setIsToolsOpen] = useState(true);
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);

  const currentModel =
    SUPPORTED_MODELS.find(m => m.id === settings.model) || SUPPORTED_MODELS[0];

  const handleModelChange = (modelId: string) => {
    const selected = SUPPORTED_MODELS.find(m => m.id === modelId) || SUPPORTED_MODELS[0];
    onChangeSettings({
      ...settings,
      model: selected.id,
      provider: selected.provider,
      maxOutputTokens: Math.min(settings.maxOutputTokens, selected.maxOutputTokens),
    });
  };

  const handleResetDefaults = () => {
    onChangeSettings(DEFAULT_RUN_SETTINGS);
  };

  if (!isOpen) {
    return (
      <button
        onClick={onToggleOpen}
        title="Open Run Settings"
        className="hidden md:flex flex-col items-center gap-1.5 py-3 px-1.5 bg-surface border-l border-line hover:bg-surface-3 text-fg-2 hover:text-fg transition-colors select-none text-[11px] font-medium"
      >
        <Sliders className="w-4 h-4 text-accent-fg" />
        <span className="[writing-mode:vertical-rl] tracking-wider uppercase text-[10px] font-mono">
          Run Settings
        </span>
      </button>
    );
  }

  return (
    <aside className="hidden md:flex w-80 shrink-0 sh-glass border-l border-line/80 flex-col h-full overflow-hidden select-none z-20">
      {/* Panel Header */}
      <div className="h-12 px-4 border-b border-line/80 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-accent-fg" />
          <h2 className="font-display text-sm font-bold text-fg">
            Run settings
          </h2>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={handleResetDefaults}
            title="Reset to defaults"
            className="p-1 rounded hover:bg-elevated text-fg-3 hover:text-fg-2 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onToggleOpen}
            title="Collapse settings"
            className="p-1 rounded hover:bg-elevated text-fg-3 hover:text-fg-2 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs text-fg-2">
        {/* Model Selector Section */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="sh-label">
              Model
            </label>
            <button
              onClick={() => setShowModelInfo(!showModelInfo)}
              className="text-[10px] text-accent-fg hover:underline flex items-center gap-1"
            >
              <Info className="w-3 h-3" />
              <span>{showModelInfo ? 'Hide specs' : 'Specs'}</span>
            </button>
          </div>

          <div className="relative">
            <select
              value={settings.model}
              onChange={e => handleModelChange(e.target.value)}
              className="w-full bg-surface-2 border border-line rounded-lg px-3 py-2 text-xs text-fg font-medium appearance-none focus:outline-none focus:border-accent transition-colors pr-8 cursor-pointer"
            >
              <optgroup label="Anthropic Claude">
                <option value="claude-sonnet-5-5">Claude Sonnet 5.5 (Default · Fast & Capable)</option>
                <option value="claude-opus-5-5">Claude Opus 5.5 (Most Capable)</option>
                <option value="claude-haiku-5-5">Claude Haiku 5.5 (Fastest · Cheapest)</option>
              </optgroup>
              <optgroup label="Legacy (server must allow non-Claude providers)">
                <option value="gemini-3.8-flash">Gemini 3.8 Flash</option>
                <option value="gemini-4-argon">Gemini 4 Argon</option>
                <option value="nvidia/nemotron-3-ultra">Nemotron 3 Ultra</option>
                <option value="deepseek-v4.1-flash">DeepSeek V4.1 Flash</option>
              </optgroup>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-fg-3 absolute right-3 top-3 pointer-events-none" />
          </div>

          {/* Model Information Card */}
          {showModelInfo && (
            <div className="p-3 bg-surface-2 border border-line rounded-xl space-y-2 text-[11px] animate-in fade-in duration-150">
              <div className="flex items-center justify-between border-b border-line/60 pb-1.5">
                <span className="font-bold text-fg">{currentModel.name}</span>
                <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-surface-3 text-accent-fg">
                  {currentModel.providerLabel}
                </span>
              </div>
              <p className="text-[10px] text-fg-2 leading-relaxed">
                {currentModel.description}
              </p>
              <div className="grid grid-cols-2 gap-1.5 pt-1 text-[10px] font-mono">
                <div>
                  <span className="text-fg-3">Context: </span>
                  <span className="text-fg">{currentModel.contextWindow}</span>
                </div>
                <div>
                  <span className="text-fg-3">Max Out: </span>
                  <span className="text-fg">{currentModel.maxOutputTokens.toLocaleString()} tok</span>
                </div>
                <div>
                  <span className="text-fg-3">Latency: </span>
                  <span className="text-fg">{currentModel.latency}</span>
                </div>
                <div>
                  <span className="text-fg-3">Provider: </span>
                  <span className="text-fg">{currentModel.legacy ? 'Legacy' : 'Primary'}</span>
                </div>
              </div>
              <div className="text-[9px] text-fg-3 pt-1 border-t border-line/60">
                {currentModel.pricingFact}
              </div>
            </div>
          )}
        </div>

        {/* Temperature Slider (Claude models control depth with Effort instead) */}
        {currentModel.supportsTemperature && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="sh-label flex items-center gap-1.5">
              <span>Temperature</span>
              <span className="font-normal font-mono text-fg-3 lowercase text-[10px]">
                (creativity)
              </span>
            </label>
            <span className="font-mono text-xs font-semibold text-accent-fg">
              {settings.temperature.toFixed(2)}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={2}
            step={0.05}
            value={settings.temperature}
            onChange={e =>
              onChangeSettings({ ...settings, temperature: parseFloat(e.target.value) })
            }
            className="w-full accent-accent cursor-pointer"
          />
          <div className="flex justify-between text-[9px] font-mono text-fg-3">
            <span>0.0 (Precise)</span>
            <span>1.0 (Balanced)</span>
            <span>2.0 (Creative)</span>
          </div>
        </div>
        )}

        {/* Token Limits */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="sh-label">
              Max Output Tokens
            </label>
            <span className="font-mono text-xs font-semibold text-accent-fg">
              {settings.maxOutputTokens}
            </span>
          </div>
          <input
            type="range"
            min={256}
            max={currentModel.maxOutputTokens}
            step={256}
            value={settings.maxOutputTokens}
            onChange={e =>
              onChangeSettings({
                ...settings,
                maxOutputTokens: parseInt(e.target.value, 10),
              })
            }
            className="w-full accent-accent cursor-pointer"
          />
          <div className="flex justify-between text-[9px] font-mono text-fg-3">
            <span>Est. Prompt: ~{estimatedPromptTokens} tok</span>
            <span>Limit: {currentModel.maxOutputTokens}</span>
          </div>
        </div>

        {/* Thinking / Effort (Claude: adaptive thinking, depth set by effort) */}
        {currentModel.supportsThinking && (
          <div className="space-y-2">
            <label className="sh-label">
              {currentModel.provider === 'anthropic' ? 'Effort' : 'Reasoning & Thinking'}
            </label>
            <div className="grid grid-cols-4 gap-1 p-1 bg-surface-2 border border-line rounded-lg">
              {(currentModel.provider === 'anthropic'
                ? (['low', 'medium', 'high', 'max'] as const)
                : (['none', 'low', 'medium', 'high'] as const)
              ).map(level => (
                <button
                  key={level}
                  onClick={() => onChangeSettings({ ...settings, thinkingLevel: level })}
                  className={`py-1 text-[10px] font-medium uppercase rounded transition-colors ${
                    settings.thinkingLevel === level
                      ? 'sh-btn-primary font-bold'
                      : 'text-fg-3 hover:text-fg'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Tools Section */}
        <div className="border-t border-line pt-4 space-y-3">
          <button
            onClick={() => setIsToolsOpen(!isToolsOpen)}
            className="w-full flex items-center justify-between sh-label"
          >
            <div className="flex items-center gap-1.5">
              <Wrench className="w-3.5 h-3.5 text-accent-fg" />
              <span>Tools & Grounding</span>
            </div>
            {isToolsOpen ? (
              <ChevronDown className="w-3.5 h-3.5 text-fg-3" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-fg-3" />
            )}
          </button>

          {isToolsOpen && (
            <div className="space-y-2.5 pt-1">
              <label className="flex items-center justify-between p-2 rounded-lg bg-surface-2 border border-line cursor-pointer hover:border-accent/40 transition-colors">
                <div>
                  <div className="text-[11px] font-medium text-fg">Structured JSON</div>
                  <div className="text-[9px] text-fg-3">Strict AST schema output</div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.tools.structuredOutput}
                  onChange={e =>
                    onChangeSettings({
                      ...settings,
                      tools: { ...settings.tools, structuredOutput: e.target.checked },
                    })
                  }
                  className="accent-accent cursor-pointer w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between p-2 rounded-lg bg-surface-2 border border-line cursor-pointer hover:border-accent/40 transition-colors">
                <div>
                  <div className="text-[11px] font-medium text-fg">Code Execution</div>
                  <div className="text-[9px] text-fg-3">Sandbox verification</div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.tools.codeExecution}
                  onChange={e =>
                    onChangeSettings({
                      ...settings,
                      tools: { ...settings.tools, codeExecution: e.target.checked },
                    })
                  }
                  className="accent-accent cursor-pointer w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between p-2 rounded-lg bg-surface-2 border border-line cursor-pointer hover:border-accent/40 transition-colors">
                <div>
                  <div className="text-[11px] font-medium text-fg">Web Search</div>
                  <div className="text-[9px] text-fg-3">Google Search grounding</div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.tools.webSearch}
                  onChange={e =>
                    onChangeSettings({
                      ...settings,
                      tools: { ...settings.tools, webSearch: e.target.checked },
                    })
                  }
                  className="accent-accent cursor-pointer w-4 h-4"
                />
              </label>
            </div>
          )}
        </div>

        {/* System Instructions & Advanced */}
        <div className="border-t border-line pt-4 space-y-3">
          <button
            onClick={() => setIsAdvancedOpen(!isAdvancedOpen)}
            className="w-full flex items-center justify-between sh-label"
          >
            <div className="flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-accent-fg" />
              <span>System & Advanced</span>
            </div>
            {isAdvancedOpen ? (
              <ChevronDown className="w-3.5 h-3.5 text-fg-3" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-fg-3" />
            )}
          </button>

          {isAdvancedOpen && (
            <div className="space-y-3 pt-1">
              <div>
                <label className="text-[10px] font-bold text-fg block mb-1">
                  System Instructions
                </label>
                <textarea
                  rows={4}
                  value={settings.systemInstructions}
                  onChange={e =>
                    onChangeSettings({
                      ...settings,
                      systemInstructions: e.target.value,
                    })
                  }
                  placeholder="Define role, tone, architecture rules..."
                  className="w-full bg-surface-2 border border-line rounded-lg p-2.5 text-[11px] text-fg placeholder-fg-3 resize-y focus:outline-none focus:border-accent"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-fg block mb-1">
                    Top-P
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.topP}
                    onChange={e =>
                      onChangeSettings({
                        ...settings,
                        topP: parseFloat(e.target.value) || 0.95,
                      })
                    }
                    className="w-full bg-surface-2 border border-line rounded-lg px-2 py-1.5 text-xs text-fg font-mono focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-fg block mb-1">
                    Top-K
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    step={1}
                    value={settings.topK}
                    onChange={e =>
                      onChangeSettings({
                        ...settings,
                        topK: parseInt(e.target.value, 10) || 40,
                      })
                    }
                    className="w-full bg-surface-2 border border-line rounded-lg px-2 py-1.5 text-xs text-fg font-mono focus:outline-none focus:border-accent"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
