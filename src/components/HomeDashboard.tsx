/**
 * HomeDashboard Component
 * Studio start screen: hero with primary actions, a live editor preview of the active
 * site (real render, real theme colors), and feature cards that open each tool.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Check,
  ChevronDown,
  Component,
  Eye,
  FileText,
  Globe,
  LayoutGrid,
  MessageSquareCode,
  MousePointerClick,
  Palette,
  Plus,
  Redo2,
  Rocket,
  Search,
  Settings2,
  Smartphone,
  Sparkles,
  Tablet,
  Laptop,
  Undo2,
  Wand2,
  Zap,
} from 'lucide-react';
import { SiteDocument, WorkspaceTab } from '../types/site';
import { LiveSiteRenderer } from './LiveSiteRenderer';

interface HomeDashboardProps {
  site: SiteDocument;
  templateCount: number;
  appName: string;
  onOpenTab: (tab: WorkspaceTab) => void;
  onNewProject: () => void;
  onOpenDeploy: () => void;
}

const PREVIEW_WIDTH = 1280;

/** Renders the active site at desktop width, scaled down to fit its container. */
const ScaledPreview: React.FC<{ site: SiteDocument; appName: string }> = ({ site, appName }) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.4);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const update = () => setScale(el.clientWidth / PREVIEW_WIDTH);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={boxRef} className="relative w-full h-full overflow-hidden" aria-hidden>
      <div
        className="absolute top-0 left-0 origin-top-left pointer-events-none"
        style={{ width: PREVIEW_WIDTH, transform: `scale(${scale})` }}
      >
        <LiveSiteRenderer site={site} appName={appName} isPreview />
      </div>
    </div>
  );
};

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  site,
  templateCount,
  appName,
  onOpenTab,
  onNewProject,
  onOpenDeploy,
}) => {
  const home = site.pages.find(p => p.isHome) || site.pages[0];
  const sectionCount = home?.sections?.length ?? 0;
  const swatches = [site.theme.primaryColor, site.theme.secondaryColor, site.theme.accentColor, site.theme.backgroundColor, site.theme.textColor];

  const features = [
    { icon: Wand2, title: 'AI-Powered', text: 'Claude designs unique, professional websites tailored to your idea.', tab: 'build' as WorkspaceTab },
    { icon: LayoutGrid, title: `${templateCount}+ Templates`, text: 'Start from ready-made sites and customize every section.', tab: 'projects' as WorkspaceTab },
    { icon: Zap, title: 'Lightning Fast', text: 'Generate a full multi-section site and preview it instantly.', tab: 'stream' as WorkspaceTab },
    { icon: Search, title: 'SEO Optimized', text: 'Clean semantic code with titles and descriptions on every page.', tab: 'code' as WorkspaceTab },
    { icon: Globe, title: 'Publish & Domains', text: 'Publish to a live link or push to GitHub in one click.', tab: null },
  ];

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-6">
        {/* Hero + editor preview */}
        <section className="grid xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-6 xl:gap-8 items-center">
          <div className="space-y-6 py-2">
            <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-accent/15 border border-accent/30 text-[11px] font-semibold tracking-wide text-accent-fg uppercase">
              AI Website Builder
            </span>
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight leading-[1.08] text-fg">
              Build Stunning
              <br />
              Websites with <span className="sh-gradient-text">AI</span>
            </h1>
            <p className="text-fg-2 text-[15px] leading-relaxed max-w-md">
              Create professional websites in minutes with {appName}&rsquo;s Claude-powered builder. No code, no design
              skills required.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => onOpenTab('build')}
                className="sh-btn-primary inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm"
              >
                <Sparkles className="w-4 h-4" />
                Generate My Website
              </button>
              <button
                onClick={() => onOpenTab('chat')}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium text-fg-2 hover:text-fg"
              >
                Ask AI Chat
                <span className="w-6 h-6 rounded-full border border-line-strong flex items-center justify-center">
                  <ArrowRight className="w-3 h-3" />
                </span>
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3 pt-2 max-w-lg">
              {[
                { icon: Bot, t: 'AI Generated', s: 'Full site from one prompt' },
                { icon: MousePointerClick, t: 'No Code', s: 'Click to edit & reorder' },
                { icon: Smartphone, t: 'Mobile Ready', s: 'Perfect on all devices' },
              ].map(({ icon: Icon, t, s }) => (
                <div key={t} className="flex items-start gap-2">
                  <Icon className="w-4 h-4 text-accent-fg mt-0.5 shrink-0" />
                  <div>
                    <div className="text-[12px] font-semibold text-fg">{t}</div>
                    <div className="text-[11px] text-fg-3 leading-snug">{s}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Editor window */}
          <div className="rounded-2xl border border-line-strong bg-surface shadow-[0_40px_100px_-40px_rgb(79_91_255/0.55)] overflow-hidden">
            {/* Window bar */}
            <div className="h-11 px-3 flex items-center gap-3 border-b border-line bg-surface-2">
              <div className="flex gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#ff5f57]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#febc2e]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#28c840]" />
              </div>
              <button
                onClick={() => onOpenTab('build')}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface-3 border border-line text-[11px] text-fg-2"
              >
                {home?.title || 'Home'}
                <ChevronDown className="w-3 h-3" />
              </button>
              <div className="hidden md:flex items-center gap-1 text-fg-3 mx-auto">
                <Laptop className="w-3.5 h-3.5 text-fg-2" />
                <Tablet className="w-3.5 h-3.5" />
                <Smartphone className="w-3.5 h-3.5" />
              </div>
              <div className="ml-auto flex items-center gap-2">
                <span className="hidden lg:inline-flex items-center gap-1 text-[11px] text-fg-3">
                  <Check className="w-3 h-3" /> Saved
                </span>
                <Undo2 className="hidden lg:block w-3.5 h-3.5 text-fg-3" />
                <Redo2 className="hidden lg:block w-3.5 h-3.5 text-fg-3" />
                <button
                  onClick={() => onOpenTab('build')}
                  className="px-2.5 py-1 rounded-md bg-surface-3 border border-line text-[11px] text-fg-2 hover:text-fg inline-flex items-center gap-1"
                >
                  <Eye className="w-3 h-3" /> Preview
                </button>
                <button onClick={onOpenDeploy} className="px-2.5 py-1 rounded-md sh-btn-primary text-[11px] inline-flex items-center gap-1">
                  <Rocket className="w-3 h-3" /> Publish
                </button>
              </div>
            </div>

            <div className="flex h-[300px] sm:h-[360px]">
              {/* Tool rail */}
              <div className="hidden sm:flex w-14 shrink-0 flex-col items-center gap-3 py-3 border-r border-line bg-surface-2/60">
                {[
                  { icon: LayoutGrid, label: 'Sections', tab: 'build' as WorkspaceTab, active: true },
                  { icon: FileText, label: 'Pages', tab: 'build' as WorkspaceTab },
                  { icon: Palette, label: 'Theme', tab: 'build' as WorkspaceTab },
                  { icon: Component, label: 'Blocks', tab: 'build' as WorkspaceTab },
                  { icon: Wand2, label: 'AI Tools', tab: 'chat' as WorkspaceTab },
                  { icon: Settings2, label: 'Settings', tab: 'settings' as WorkspaceTab },
                ].map(({ icon: Icon, label, tab, active }) => (
                  <button key={label} onClick={() => onOpenTab(tab)} className="flex flex-col items-center gap-1 group">
                    <span className={`w-8 h-8 rounded-lg flex items-center justify-center ${active ? 'bg-accent/20 text-accent-fg' : 'text-fg-3 group-hover:text-fg group-hover:bg-surface-3'}`}>
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="text-[9px] text-fg-3">{label}</span>
                  </button>
                ))}
              </div>

              {/* Live preview of the active site */}
              <button
                onClick={() => onOpenTab('build')}
                title="Open in Website Builder"
                className="flex-1 min-w-0 bg-canvas focus-visible:outline-offset-[-2px]"
              >
                <ScaledPreview site={site} appName={appName} />
              </button>

              {/* Inspector */}
              <div className="hidden lg:flex w-52 shrink-0 flex-col gap-3 p-3 border-l border-line bg-surface-2/60 text-[11px]">
                <div className="font-semibold text-fg">Site Style</div>
                <div className="flex gap-1 p-0.5 rounded-md bg-surface-3 border border-line text-[10px]">
                  <span className="flex-1 text-center py-1 rounded bg-elevated text-fg">Theme</span>
                  <span className="flex-1 text-center py-1 text-fg-3">Pages</span>
                </div>
                <div>
                  <div className="text-fg-3 mb-1.5">Colors</div>
                  <div className="flex gap-1.5">
                    {swatches.map((c, i) => (
                      <span key={i} title={c} className="w-6 h-6 rounded-md border border-white/10" style={{ background: c }} />
                    ))}
                  </div>
                </div>
                <div
                  className="h-14 rounded-lg border border-white/10"
                  style={{ background: `linear-gradient(135deg, ${site.theme.primaryColor}, ${site.theme.accentColor})` }}
                />
                <div className="space-y-1.5">
                  <div className="flex justify-between"><span className="text-fg-3">Heading font</span><span className="text-fg truncate ml-2">{site.theme.fontHeading}</span></div>
                  <div className="flex justify-between"><span className="text-fg-3">Body font</span><span className="text-fg truncate ml-2">{site.theme.fontBody}</span></div>
                  <div className="flex justify-between"><span className="text-fg-3">Sections</span><span className="text-fg">{sectionCount}</span></div>
                  <div className="flex justify-between"><span className="text-fg-3">Pages</span><span className="text-fg">{site.pages.length}</span></div>
                </div>
                <button onClick={() => onOpenTab('build')} className="mt-auto py-1.5 rounded-md bg-surface-3 border border-line text-fg-2 hover:text-fg">
                  Edit Style
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Feature cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {features.map(({ icon: Icon, title, text, tab }) => (
            <button
              key={title}
              onClick={() => (tab ? onOpenTab(tab) : onOpenDeploy())}
              className="text-left p-5 rounded-xl border border-line bg-surface/80 hover:border-accent/50 hover:bg-surface-2 transition-colors group flex flex-col items-start justify-start"
            >
              <Icon className="w-6 h-6 text-accent-fg mb-4" strokeWidth={1.75} />
              <div className="text-[14px] font-semibold text-fg">{title}</div>
              <p className="text-[12px] text-fg-3 leading-relaxed mt-1.5">{text}</p>
            </button>
          ))}
        </section>

        {/* Quick start */}
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface/60 px-5 py-4">
          <div className="flex items-center gap-3">
            <MessageSquareCode className="w-5 h-5 text-accent-fg" />
            <div>
              <div className="text-[13px] font-semibold text-fg">Working on: {site.name}</div>
              <div className="text-[12px] text-fg-3">{site.pages.length} pages · {sectionCount} sections on the home page</div>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={() => onOpenTab('projects')} className="px-3.5 py-2 rounded-lg border border-line-strong text-[12px] text-fg-2 hover:text-fg">
              All projects
            </button>
            <button onClick={onNewProject} className="px-3.5 py-2 rounded-lg sh-btn-primary text-[12px] inline-flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" /> New Project
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
