/**
 * SideNav Component
 * Labeled studio sidebar: brand, workspace navigation, admin links, Claude status card,
 * and owner row. Icon-only between md and lg; slide-in drawer on phones.
 */

import React from 'react';
import {
  Clock,
  Code2,
  FolderGit2,
  Gauge,
  Home,
  ImagePlus,
  KeyRound,
  LayoutTemplate,
  Layout,
  MessageSquareCode,
  Settings,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { WorkspaceTab } from '../types/site';

interface SideNavProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
  appName?: string;
  modelLabel?: string;
}

interface NavItem {
  id: WorkspaceTab;
  label: string;
  icon: React.ElementType;
  /** Several items can open the same workspace; key keeps them distinct. */
  key?: string;
}

const PRIMARY: NavItem[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'projects', label: 'Projects', icon: FolderGit2 },
  { id: 'projects', key: 'templates', label: 'Templates', icon: LayoutTemplate },
  { id: 'build', label: 'Website Builder', icon: Layout },
  { id: 'chat', label: 'AI Chat', icon: MessageSquareCode },
  { id: 'media', label: 'AI Images', icon: ImagePlus },
  { id: 'code', label: 'Code', icon: Code2 },
  { id: 'stream', label: 'Stream', icon: Zap },
  { id: 'history', label: 'History', icon: Clock },
];

const SECONDARY: NavItem[] = [
  { id: 'control', label: 'Control Panel', icon: Gauge },
  { id: 'secrets', label: 'API Keys', icon: KeyRound },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const SideNav: React.FC<SideNavProps> = ({
  activeTab,
  onSelectTab,
  isMobileOpen = false,
  onCloseMobile,
  appName = 'SiteHub',
  modelLabel = 'claude-sonnet-5-5',
}) => {
  // Labels are shown in the mobile drawer and on large screens; md-lg is icon-only.
  const labelCls = isMobileOpen ? 'inline' : 'hidden lg:inline';

  const renderItem = (item: NavItem) => {
    const Icon = item.icon;
    const isActive = activeTab === item.id && !item.key;
    return (
      <button
        key={item.key || item.id}
        onClick={() => {
          onSelectTab(item.id);
          onCloseMobile?.();
        }}
        title={item.label}
        aria-current={isActive ? 'page' : undefined}
        className={`group relative w-full flex items-center gap-3 rounded-lg text-[13px] transition-colors ${
          isMobileOpen ? 'px-3 py-2' : 'justify-center lg:justify-start h-10 lg:h-9 lg:px-3'
        } ${
          isActive
            ? 'bg-accent/15 text-fg font-semibold shadow-[inset_0_0_0_1px_rgb(79_91_255/0.35)]'
            : 'text-fg-2 hover:bg-surface-3 hover:text-fg'
        }`}
      >
        <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-accent-fg' : ''}`} />
        <span className={`${labelCls} truncate`}>{item.label}</span>
        {!isMobileOpen && (
          <span className="lg:hidden absolute left-14 hidden group-hover:flex px-2.5 py-1 bg-surface-3 border border-line text-fg text-[11px] font-medium rounded-lg shadow-xl whitespace-nowrap z-50 pointer-events-none">
            {item.label}
          </span>
        )}
      </button>
    );
  };

  return (
    <>
      {isMobileOpen && (
        <div onClick={onCloseMobile} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 md:hidden" />
      )}

      <nav
        aria-label="Studio"
        className={`shrink-0 bg-surface/80 backdrop-blur-xl border-r border-line flex-col select-none z-40 overflow-y-auto ${
          isMobileOpen ? 'fixed inset-y-0 left-0 flex w-64 shadow-2xl p-3' : 'hidden md:flex w-16 lg:w-60 p-2 lg:p-3'
        }`}
      >
        {/* Brand */}
        <div className={`flex items-center gap-2.5 mb-4 h-10 ${isMobileOpen ? 'px-1' : 'justify-center lg:justify-start lg:px-1'}`}>
          <div className="w-8 h-8 rounded-xl sh-btn-primary flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <span className={`${labelCls} font-display font-bold text-[17px] tracking-tight text-fg`}>{appName}</span>
          {isMobileOpen && (
            <button onClick={onCloseMobile} aria-label="Close menu" className="ml-auto p-1.5 rounded-lg text-fg-3 hover:text-fg hover:bg-surface-3">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-col gap-0.5">{PRIMARY.map(renderItem)}</div>

        <div className="my-3 border-t border-line" />
        <div className="flex flex-col gap-0.5">{SECONDARY.map(renderItem)}</div>

        <div className="flex-1 min-h-4" />

        {/* Claude status card */}
        <div className={`${isMobileOpen ? 'block' : 'hidden lg:block'} rounded-xl border border-accent/30 bg-gradient-to-b from-accent/15 to-accent/5 p-3 mb-2`}>
          <div className="text-[13px] font-semibold text-fg">Powered by Claude</div>
          <p className="text-[11px] text-fg-2 mt-1 leading-relaxed">
            Add your Claude API key in the Control Panel to generate websites with AI.
          </p>
          <button
            onClick={() => {
              onSelectTab('control');
              onCloseMobile?.();
            }}
            className="mt-2.5 w-full py-1.5 rounded-lg sh-btn-primary text-[12px]"
          >
            Open Control Panel
          </button>
        </div>

        {/* Model row */}
        <div className={`${isMobileOpen ? 'flex' : 'hidden lg:flex'} items-center gap-2.5 rounded-xl border border-line bg-surface-2 px-3 py-2.5 mb-2`}>
          <Zap className="w-3.5 h-3.5 text-accent-fg shrink-0" />
          <div className="min-w-0">
            <div className="text-[10px] text-fg-3">Default model</div>
            <div className="text-[12px] font-mono text-fg truncate">{modelLabel}</div>
          </div>
        </div>

        {/* Owner row */}
        <div className={`${isMobileOpen ? 'flex' : 'hidden lg:flex'} items-center gap-2.5 px-1 pt-1`}>
          <div className="w-8 h-8 rounded-full bg-elevated border border-line-strong flex items-center justify-center text-[11px] font-bold text-fg shrink-0">
            {appName.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="text-[12px] font-semibold text-fg truncate">Studio owner</div>
            <div className="text-[10px] text-fg-3 truncate">Personal mode</div>
          </div>
        </div>
      </nav>
    </>
  );
};
