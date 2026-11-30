/**
 * SideNav Component
 * Compact developer sidebar navigation inspired by Google AI Studio.
 * Houses primary modes: Chat, Stream, Generate Media, Build, Code, History, Projects, Secrets, Settings.
 */

import React from 'react';
import {
  Clock,
  Code2,
  FolderGit2,
  HelpCircle,
  ImagePlus,
  Gauge,
  KeyRound,
  Layout,
  MessageSquareCode,
  Palette,
  Settings,
  Sparkles,
  Zap,
} from 'lucide-react';
import { WorkspaceTab } from '../types/site';

interface SideNavProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const SideNav: React.FC<SideNavProps> = ({
  activeTab,
  onSelectTab,
  isMobileOpen = false,
  onCloseMobile,
}) => {
  const primaryNavItems: {
    id: WorkspaceTab;
    label: string;
    icon: React.ElementType;
    badge?: string;
  }[] = [
    { id: 'chat', label: 'Chat', icon: MessageSquareCode },
    { id: 'stream', label: 'Stream', icon: Zap },
    { id: 'media', label: 'Generate Media', icon: ImagePlus },
    { id: 'build', label: 'Build', icon: Layout, badge: 'AI Studio' },
    { id: 'code', label: 'Code', icon: Code2 },
    { id: 'history', label: 'History', icon: Clock },
    { id: 'projects', label: 'Projects', icon: FolderGit2 },
  ];

  const secondaryNavItems: {
    id: WorkspaceTab;
    label: string;
    icon: React.ElementType;
  }[] = [
    { id: 'control', label: 'Control Panel', icon: Gauge },
    { id: 'secrets', label: 'Browser API Keys', icon: KeyRound },
    { id: 'settings', label: 'Studio Settings', icon: Settings },
  ];

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 md:hidden animate-in fade-in"
        />
      )}

      {/* Sidebar Container */}
      <nav
        className={`w-16 shrink-0 sh-glass border-r border-line/80 flex flex-col items-center py-3 select-none z-40 transition-transform duration-200 ${
          isMobileOpen
            ? 'fixed inset-y-0 left-0 flex translate-x-0 w-56 shadow-2xl items-start px-3'
            : 'hidden md:flex'
        }`}
      >
        {/* Brand Geometric Monogram on Mobile Drawer */}
        {isMobileOpen && (
          <div className="w-full pb-4 mb-2 border-b border-line flex items-center justify-between pt-1">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg sh-btn-primary flex items-center justify-center">
                <Sparkles className="w-3.5 h-3.5 text-white" />
              </div>
              <span className="font-display font-bold text-sm text-fg">Site<span className="sh-gradient-text">Hub</span></span>
            </div>
            <button
              onClick={onCloseMobile}
              className="text-xs text-fg-3 hover:text-fg p-1"
            >
              Close
            </button>
          </div>
        )}

        {/* Primary Workspace Nav Buttons */}
        <div className={`w-full flex flex-col gap-1.5 ${isMobileOpen ? 'items-stretch' : 'items-center'}`}>
          {primaryNavItems.map(item => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <button
                key={item.id}
                onClick={() => {
                  onSelectTab(item.id);
                  if (onCloseMobile) onCloseMobile();
                }}
                title={item.label}
                className={`relative group flex items-center transition-all ${
                  isMobileOpen
                    ? `w-full px-3 py-2 rounded-xl text-xs gap-3 ${
                        isActive
                          ? 'bg-gradient-to-r from-accent/25 to-accent-2/5 text-fg font-semibold border border-accent/30'
                          : 'text-fg-2 hover:bg-surface-2 hover:text-fg'
                      }`
                    : `w-11 h-11 justify-center rounded-xl ${
                        isActive
                          ? 'bg-gradient-to-br from-accent/30 via-accent/10 to-accent-2/10 text-fg sh-glow'
                          : 'text-fg-3 hover:bg-surface-2 hover:text-fg'
                      }`
                }`}
              >
                {/* Active Indicator Bar on Desktop */}
                {!isMobileOpen && isActive && (
                  <div className="absolute left-0 w-1 h-6 rounded-r-full -translate-x-2.5 bg-gradient-to-b from-accent to-accent-2 shadow-[0_0_12px_rgb(124_92_255/0.9)]" />
                )}

                <Icon className={`w-5 h-5 shrink-0 ${isActive ? 'text-white' : ''}`} />

                {/* Mobile Text Label */}
                {isMobileOpen && (
                  <span className="truncate">{item.label}</span>
                )}

                {/* Desktop Floating Tooltip */}
                {!isMobileOpen && (
                  <div className="absolute left-14 hidden group-hover:flex items-center px-2.5 py-1 bg-surface-3 border border-line text-fg text-[11px] font-medium rounded-lg shadow-xl whitespace-nowrap z-50 pointer-events-none">
                    {item.label}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Spacer */}
        <div className="flex-1 w-full my-2 border-b border-line/50" />

        {/* Bottom Secondary Nav */}
        <div className={`w-full flex flex-col gap-1.5 ${isMobileOpen ? 'items-stretch' : 'items-center'}`}>
          {secondaryNavItems.map(item => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <button
                key={item.id}
                onClick={() => {
                  onSelectTab(item.id);
                  if (onCloseMobile) onCloseMobile();
                }}
                title={item.label}
                className={`relative group flex items-center transition-all ${
                  isMobileOpen
                    ? `w-full px-3 py-2 rounded-xl text-xs gap-3 ${
                        isActive
                          ? 'bg-gradient-to-r from-accent/25 to-accent-2/5 text-fg font-semibold border border-accent/30'
                          : 'text-fg-2 hover:bg-surface-2 hover:text-fg'
                      }`
                    : `w-11 h-11 justify-center rounded-xl ${
                        isActive
                          ? 'bg-gradient-to-br from-accent/30 via-accent/10 to-accent-2/10 text-fg sh-glow'
                          : 'text-fg-3 hover:bg-surface-2 hover:text-fg'
                      }`
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-accent-fg' : ''}`} />
                {isMobileOpen && <span className="truncate">{item.label}</span>}
                {!isMobileOpen && (
                  <div className="absolute left-14 hidden group-hover:flex items-center px-2.5 py-1 bg-surface-3 border border-line text-fg text-[11px] font-medium rounded-lg shadow-xl whitespace-nowrap z-50 pointer-events-none">
                    {item.label}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
