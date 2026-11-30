/**
 * GetCodeModal Component
 * Shows the current conversation + run settings as ready-to-run Claude API code.
 */

import React, { useMemo, useState } from 'react';
import { Check, Code2, Copy, X } from 'lucide-react';
import { ChatMessage, RunSettings } from '../types/site';
import { generateSnippet, SnippetLanguage } from '../lib/claudeCodeSnippets';

interface GetCodeModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: RunSettings;
  messages: ChatMessage[];
  draft?: string;
}

const TABS: { id: SnippetLanguage; label: string }[] = [
  { id: 'python', label: 'Python' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'curl', label: 'cURL' },
];

export const GetCodeModal: React.FC<GetCodeModalProps> = ({ isOpen, onClose, settings, messages, draft }) => {
  const [lang, setLang] = useState<SnippetLanguage>('python');
  const [copied, setCopied] = useState(false);

  const code = useMemo(
    () => generateSnippet(lang, { settings, messages, draft }),
    [lang, settings, messages, draft]
  );

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const usingLegacyModel = !settings.model.startsWith('claude');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 text-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="get-code-title"
    >
      <div
        className="w-full max-w-3xl max-h-[85vh] flex flex-col bg-[#0F1118] border border-[#292E3D] rounded-2xl shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="h-12 px-4 border-b border-[#292E3D] flex items-center justify-between bg-[#131620] shrink-0">
          <div className="flex items-center gap-2">
            <Code2 className="w-4 h-4 text-[#8B9BFF]" />
            <h2 id="get-code-title" className="text-xs font-bold uppercase tracking-tight text-[#F3F5FA]">
              Get code
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="p-1 rounded hover:bg-[#202536] text-[#737C90] hover:text-[#F3F5FA]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 pt-3 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex gap-1 p-1 bg-[#131620] border border-[#292E3D] rounded-lg">
            {TABS.map(tab => (
              <button
                key={tab.id}
                onClick={() => setLang(tab.id)}
                className={`px-3 py-1 rounded text-[11px] font-medium transition-colors ${
                  lang === tab.id ? 'bg-[#8B9BFF] text-black font-bold' : 'text-[#A1A8B8] hover:text-[#F3F5FA]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <button
            onClick={handleCopy}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#191D29] border border-[#292E3D] text-[#F3F5FA] hover:border-[#8B9BFF]/50"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        <p className="px-4 pt-2 text-[11px] text-[#737C90]">
          This code runs your current conversation and Run Settings against the Claude API. Set
          <code className="mx-1 px-1 rounded bg-[#191D29] text-[#A1A8B8]">ANTHROPIC_API_KEY</code>
          in your environment first.
          {usingLegacyModel && ' Your selected model is a legacy provider, so the code uses Claude Sonnet 5.5.'}
        </p>

        <pre className="m-4 mt-3 p-4 flex-1 overflow-auto rounded-xl bg-[#0B0D12] border border-[#292E3D] text-[11.5px] leading-relaxed font-mono text-[#D6DBE7] whitespace-pre select-text">
          {code}
        </pre>
      </div>
    </div>
  );
};
