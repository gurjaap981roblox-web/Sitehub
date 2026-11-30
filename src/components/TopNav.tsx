/**
 * TopNav Component
 * Top bar with editable site name, project switcher, device toggles, tab buttons, GitHub sync, Deploy, and Multilingual switcher.
 */

import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  Code2,
  Copy,
  Download,
  Eye,
  FileCode,
  FolderGit2,
  FolderOpen,
  Globe,
  KeyRound,
  Laptop,
  Maximize2,
  Menu,
  Palette,
  Redo2,
  Rocket,
  Settings as SettingsIcon,
  Share2,
  Sliders,
  Smartphone,
  Sparkles,
  Tablet,
  Terminal,
  Undo2,
  Cpu,
  Zap,
} from 'lucide-react';
import { DeviceMode, LanguageCode, SiteDocument, WorkspaceTab } from '../types/site';
import { STARTER_TEMPLATES } from '../lib/templates';
import { translations } from '../lib/translations';

interface TopNavProps {
  appName: string;
  site: SiteDocument;
  onUpdateSiteName: (name: string) => void;
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  deviceMode: DeviceMode;
  onSelectDeviceMode: (mode: DeviceMode) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onOpenGitHub: () => void;
  onOpenDeploy: () => void;
  onOpenSecrets: () => void;
  onOpenSettings: () => void;
  onSelectTemplate: (template: SiteDocument) => void;
  currentLang: LanguageCode;
  onSelectLanguage: (lang: LanguageCode) => void;
  onExport: (format: 'zip' | 'html' | 'json') => void;
  onToggleMobileMenu?: () => void;
  onToggleMobileAi?: () => void;
  isMobileAiOpen?: boolean;
  isRunSettingsOpen?: boolean;
  onToggleRunSettings?: () => void;
  selectedModel?: string;
  hasValidApiKey?: boolean;
}

export const TopNav: React.FC<TopNavProps> = ({
  appName,
  site,
  onUpdateSiteName,
  activeTab,
  onSelectTab,
  deviceMode,
  onSelectDeviceMode,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onOpenGitHub,
  onOpenDeploy,
  onOpenSecrets,
  onOpenSettings,
  onSelectTemplate,
  currentLang,
  onSelectLanguage,
  onExport,
  onToggleMobileMenu,
  onToggleMobileAi,
  isMobileAiOpen,
  isRunSettingsOpen,
  onToggleRunSettings,
  selectedModel = 'claude-sonnet-5-5',
  hasValidApiKey = true,
}) => {
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameValue, setNameValue] = useState(site.name);
  const [isTemplateMenuOpen, setIsTemplateMenuOpen] = useState(false);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [isLangMenuOpen, setIsLangMenuOpen] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  const t = translations[currentLang] || translations.en;

  const handleNameBlur = () => {
    setIsEditingName(false);
    if (nameValue.trim() && nameValue !== site.name) {
      onUpdateSiteName(nameValue.trim());
    }
  };

  const handleShareClick = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2000);
  };

  return (
    <header className="relative h-14 sh-glass border-b border-line/80 px-3 sm:px-4 flex items-center justify-between select-none z-30 shrink-0">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-accent/60 to-transparent" />
      {/* Left: Brand + Project Switcher + Title */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <div className="flex items-center gap-2 pr-2.5 sm:pr-3 border-r border-line shrink-0">
          <div className="w-8 h-8 rounded-xl sh-btn-primary flex items-center justify-center shrink-0">
            <div className="flex items-center justify-center">
              <svg className="w-4 h-4 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="12 2 2 7 12 12 22 7 12 2" />
                <polyline points="2 17 12 22 22 17" />
                <polyline points="2 12 12 17 22 12" />
              </svg>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-display font-bold text-[15px] tracking-tight text-fg">
              Site<span className="sh-gradient-text">Hub</span>
            </span>
            <span className="hidden sm:inline-block text-[9px] font-bold tracking-[0.14em] uppercase px-1.5 py-0.5 rounded-md bg-accent/15 text-accent-fg border border-accent/30 font-mono">
              STUDIO
            </span>
          </div>
        </div>

        {/* Project Selector & Editable Title (hidden on phones to keep the bar uncluttered) */}
        <div className="hidden sm:flex items-center gap-2 min-w-0">
          {isEditingName ? (
            <input
              type="text"
              autoFocus
              value={nameValue}
              onChange={e => setNameValue(e.target.value)}
              onBlur={handleNameBlur}
              onKeyDown={e => e.key === 'Enter' && handleNameBlur()}
              className="px-2 py-0.5 text-xs font-semibold bg-canvas border border-accent rounded text-white focus:outline-none"
            />
          ) : (
            <button
              onClick={() => {
                setNameValue(site.name);
                setIsEditingName(true);
              }}
              title="Click to rename project"
              className="px-2 py-1 rounded-lg text-xs font-semibold text-fg hover:text-white hover:bg-surface-3 transition-colors flex items-center gap-1.5 whitespace-nowrap max-w-[220px]"
            >
              <span className="truncate">{site.name}</span>
              <span className="text-[10px] text-fg-3 uppercase px-1.5 py-0.2 bg-surface-3 rounded">
                v{site.version}
              </span>
            </button>
          )}

          {/* Template Menu Dropdown */}
          <div className="relative">
            <button
              onClick={() => setIsTemplateMenuOpen(!isTemplateMenuOpen)}
              className="p-1 rounded text-fg-2 hover:text-fg hover:bg-surface-3 text-xs flex items-center gap-1"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <ChevronDown className="w-3 h-3" />
            </button>
            {isTemplateMenuOpen && (
              <div className="absolute top-8 left-0 w-64 bg-surface border border-line rounded-xl shadow-2xl p-2 z-50 space-y-1">
                <div className="sh-label px-2 py-1">
                  Starter Templates
                </div>
                {STARTER_TEMPLATES.map(tpl => (
                  <button
                    key={tpl.id}
                    onClick={() => {
                      onSelectTemplate(tpl);
                      setIsTemplateMenuOpen(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-fg-2 hover:text-white hover:bg-surface-3 flex items-center justify-between"
                  >
                    <span className="font-medium">{tpl.name}</span>
                    <span className="text-[10px] uppercase font-mono px-1 bg-canvas rounded text-fg-3">
                      {tpl.language}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Center: Workspace Switcher */}
      <nav aria-label="Workspaces" className="hidden lg:flex items-center gap-0.5 bg-canvas/70 p-1 rounded-xl border border-line shadow-[inset_0_1px_2px_rgb(0_0_0/0.5)]">
        {([
          { id: 'chat', label: 'Chat', icon: Sparkles },
          { id: 'build', label: 'Build', icon: Palette },
          { id: 'code', label: 'Code', icon: Code2 },
          { id: 'stream', label: 'Stream', icon: Zap },
          { id: 'projects', label: 'Projects', icon: FolderGit2 },
        ] as const).map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => onSelectTab(id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs transition-all ${
                active
                  ? 'bg-elevated text-fg font-semibold shadow-[inset_0_1px_0_rgb(255_255_255/0.07),0_2px_10px_-2px_rgb(0_0_0/0.6)]'
                  : 'text-fg-3 font-medium hover:text-fg hover:bg-surface-2'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? 'text-accent-fg' : ''}`} />
              <span>{label}</span>
              {active && (
                <span aria-hidden className="absolute -bottom-[5px] left-1/2 -translate-x-1/2 h-[2px] w-6 rounded-full bg-gradient-to-r from-accent to-accent-2 shadow-[0_0_10px_rgb(124_92_255/0.9)]" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Right: Device Modes, History, GitHub, Deploy & Settings */}
      <div className="flex items-center gap-2">
        {/* Device Viewport Toggle (Only in Visual Canvas mode) */}
        {activeTab === 'build' && (
          <div className="hidden sm:flex items-center gap-1 bg-canvas p-1 rounded-lg border border-line">
            <button
              onClick={() => onSelectDeviceMode('desktop')}
              title={t.devices.desktop}
              className={`p-1 rounded ${deviceMode === 'desktop' ? 'bg-surface-3 text-white' : 'text-fg-2 hover:text-fg'}`}
            >
              <Laptop className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onSelectDeviceMode('tablet')}
              title={t.devices.tablet}
              className={`p-1 rounded ${deviceMode === 'tablet' ? 'bg-surface-3 text-white' : 'text-fg-2 hover:text-fg'}`}
            >
              <Tablet className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onSelectDeviceMode('mobile')}
              title={t.devices.mobile}
              className={`p-1 rounded ${deviceMode === 'mobile' ? 'bg-surface-3 text-white' : 'text-fg-2 hover:text-fg'}`}
            >
              <Smartphone className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Undo / Redo */}
        <div className="hidden sm:flex items-center gap-0.5 border-r border-line pr-2">
          <button
            onClick={onUndo}
            disabled={!canUndo}
            title={t.actions.undo}
            className="p-1 rounded text-fg-2 hover:text-white disabled:opacity-30 disabled:hover:text-fg-2"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            title={t.actions.redo}
            className="p-1 rounded text-fg-2 hover:text-white disabled:opacity-30 disabled:hover:text-fg-2"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Language Switcher */}
        <div className="relative">
          <button
            onClick={() => setIsLangMenuOpen(!isLangMenuOpen)}
            className="px-2 py-1 rounded-lg bg-surface-3/80 hover:bg-surface-3 text-fg-2 text-xs flex items-center gap-1 border border-line-strong/60"
          >
            <Globe className="w-3.5 h-3.5 text-accent-fg" />
            <span className="uppercase font-mono text-[11px]">{currentLang}</span>
            <ChevronDown className="w-3 h-3 text-fg-3" />
          </button>
          {isLangMenuOpen && (
            <div className="absolute top-8 right-0 w-36 bg-surface border border-line rounded-xl shadow-2xl p-1.5 z-50 space-y-1">
              <button
                onClick={() => {
                  onSelectLanguage('en');
                  setIsLangMenuOpen(false);
                }}
                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between ${
                  currentLang === 'en' ? 'bg-accent/30 text-accent-fg font-semibold' : 'text-fg-2 hover:bg-surface-3'
                }`}
              >
                <span>English</span>
                {currentLang === 'en' && <Check className="w-3 h-3" />}
              </button>
              <button
                onClick={() => {
                  onSelectLanguage('hi');
                  setIsLangMenuOpen(false);
                }}
                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between ${
                  currentLang === 'hi' ? 'bg-accent/30 text-accent-fg font-semibold' : 'text-fg-2 hover:bg-surface-3'
                }`}
              >
                <span>हिन्दी (Hindi)</span>
                {currentLang === 'hi' && <Check className="w-3 h-3" />}
              </button>
              <button
                onClick={() => {
                  onSelectLanguage('pa');
                  setIsLangMenuOpen(false);
                }}
                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between ${
                  currentLang === 'pa' ? 'bg-accent/30 text-accent-fg font-semibold' : 'text-fg-2 hover:bg-surface-3'
                }`}
              >
                <span>ਪੰਜਾਬੀ (Punjabi)</span>
                {currentLang === 'pa' && <Check className="w-3 h-3" />}
              </button>
            </div>
          )}
        </div>

        {/* GitHub Sync Button */}
        <button
          onClick={onOpenGitHub}
          className="hidden lg:flex px-2.5 py-1.5 rounded-lg bg-surface-3 hover:bg-elevated text-fg text-xs font-medium items-center gap-1.5 border border-line-strong/60 shadow-sm transition-all whitespace-nowrap"
        >
          <FolderGit2 className="w-3.5 h-3.5 text-fg-2" />
          <span className="hidden xl:inline">{t.actions.saveToGitHub}</span>
        </button>

        {/* Export Dropdown */}
        <div className="hidden sm:block relative">
          <button
            onClick={() => setIsExportMenuOpen(!isExportMenuOpen)}
            className="p-1.5 rounded-lg bg-surface-3 hover:bg-elevated text-fg-2 text-xs flex items-center gap-1 border border-line-strong/60"
            title="Export bundle"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
          {isExportMenuOpen && (
            <div className="absolute top-8 right-0 w-48 bg-surface border border-line rounded-xl shadow-2xl p-1.5 z-50 space-y-1">
              <button
                onClick={() => {
                  onExport('zip');
                  setIsExportMenuOpen(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-fg-2 hover:bg-surface-3 flex items-center gap-2"
              >
                <Download className="w-3.5 h-3.5 text-accent-fg" />
                <span>{t.actions.exportZip}</span>
              </button>
              <button
                onClick={() => {
                  onExport('html');
                  setIsExportMenuOpen(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-fg-2 hover:bg-surface-3 flex items-center gap-2"
              >
                <FileCode className="w-3.5 h-3.5 text-amber-400" />
                <span>{t.actions.exportHtml}</span>
              </button>
              <button
                onClick={() => {
                  onExport('json');
                  setIsExportMenuOpen(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-fg-2 hover:bg-surface-3 flex items-center gap-2"
              >
                <Code2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>{t.actions.exportJson}</span>
              </button>
            </div>
          )}
        </div>

        {/* Share Button */}
        <button
          onClick={handleShareClick}
          title={t.actions.share}
          className="hidden sm:flex p-1.5 rounded-lg bg-surface-3 hover:bg-elevated text-fg-2 text-xs items-center gap-1 border border-line-strong/60"
        >
          {copiedShare ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Share2 className="w-3.5 h-3.5" />}
        </button>

        {/* AI Provider Status Button */}
        <button
          onClick={onOpenSecrets}
          title={hasValidApiKey ? `Active Provider: ${selectedModel}` : 'Configure AI Provider'}
          className={`hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono border transition-colors ${
            hasValidApiKey
              ? 'bg-surface-2 border-line text-accent-fg hover:border-accent/50'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-300 hover:bg-amber-500/20'
          }`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${hasValidApiKey ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'}`} />
          <span className="truncate max-w-[110px]">{selectedModel}</span>
        </button>

        {/* Deploy & Publish Button */}
        <button
          onClick={onOpenDeploy}
          className="px-3.5 py-1.5 rounded-lg sh-btn-primary text-xs flex items-center gap-1.5 shrink-0"
        >
          <Rocket className="w-3.5 h-3.5" />
          <span className="hidden xs:inline">{t.actions.deploy}</span>
        </button>

        {/* Run Settings Toggle Button */}
        {onToggleRunSettings && (
          <button
            onClick={onToggleRunSettings}
            title={isRunSettingsOpen ? 'Collapse Run Settings' : 'Expand Run Settings'}
            className={`hidden md:inline-flex p-1.5 rounded-lg border transition-colors ${
              isRunSettingsOpen
                ? 'bg-surface-3 border-accent text-accent-fg'
                : 'bg-surface-2 border-line text-fg-3 hover:text-fg hover:bg-surface-3'
            }`}
          >
            <Sliders className="w-4 h-4" />
          </button>
        )}

        {/* Settings Gear Button */}
        <button
          onClick={onOpenSettings}
          title="Studio Settings"
          className="hidden sm:flex p-1.5 rounded-lg text-fg-3 hover:text-fg hover:bg-surface-3 transition-colors"
        >
          <SettingsIcon className="w-4 h-4" />
        </button>

        {/* Mobile Menu Button */}
        {onToggleMobileMenu && (
          <button
            onClick={onToggleMobileMenu}
            className="md:hidden p-1.5 rounded-lg text-fg-3 hover:text-fg hover:bg-surface-3 transition-colors"
            title="Open Studio Menu"
          >
            <Menu className="w-4 h-4" />
          </button>
        )}
      </div>
    </header>
  );
};
