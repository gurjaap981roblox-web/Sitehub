/**
 * ProjectsWorkspace Component
 * Manages active projects, starter templates, creation flows, exports, and switching.
 */

import React, { useState } from 'react';
import {
  Archive,
  ArrowRight,
  Copy,
  Download,
  FolderGit2,
  FolderOpen,
  Layout,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { STARTER_TEMPLATES } from '../lib/templates';
import { SiteDocument } from '../types/site';

interface ProjectsWorkspaceProps {
  currentSite: SiteDocument;
  allSites: SiteDocument[];
  onSelectSite: (site: SiteDocument) => void;
  onCreateNewProject: () => void;
  onDeleteSite: (id: string) => void;
  onExport: (format: 'zip' | 'html' | 'json') => void;
  onOpenBuildMode: () => void;
}

export const ProjectsWorkspace: React.FC<ProjectsWorkspaceProps> = ({
  currentSite,
  allSites,
  onSelectSite,
  onCreateNewProject,
  onDeleteSite,
  onExport,
  onOpenBuildMode,
}) => {
  const [activeTab, setActiveTab] = useState<'my_projects' | 'templates'>('my_projects');

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden select-none">
      {/* Header */}
      <div className="h-12 px-6 border-b border-line flex items-center justify-between shrink-0 bg-surface/80 backdrop-blur-md">
        <div className="flex items-center gap-2 text-xs">
          <FolderGit2 className="w-4 h-4 text-accent-fg" />
          <span className="font-bold text-fg">Project Manager</span>
          <span className="text-fg-3">·</span>
          <span className="text-fg-2 font-mono text-[11px]">
            {allSites.length} saved projects
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onExport('zip')}
            className="flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs bg-surface-3 hover:bg-elevated text-fg border border-line transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export ZIP</span>
          </button>
          <button
            onClick={onCreateNewProject}
            className="flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs sh-btn-primary font-semibold transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Project</span>
          </button>
        </div>
      </div>

      {/* Tabs Bar */}
      <div className="px-6 py-2.5 border-b border-line bg-surface-2 flex items-center gap-2">
        <button
          onClick={() => setActiveTab('my_projects')}
          className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === 'my_projects'
              ? 'bg-surface-3 text-accent-fg border border-line'
              : 'text-fg-3 hover:text-fg'
          }`}
        >
          My Projects ({allSites.length})
        </button>
        <button
          onClick={() => setActiveTab('templates')}
          className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === 'templates'
              ? 'bg-surface-3 text-accent-fg border border-line'
              : 'text-fg-3 hover:text-fg'
          }`}
        >
          Starter Architecture Templates ({STARTER_TEMPLATES.length})
        </button>
      </div>

      {/* Projects Grid */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8 space-y-6 max-w-6xl mx-auto w-full">
        {activeTab === 'my_projects' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {allSites.map(site => {
              const isCurrent = site.id === currentSite.id;
              const sectionsCount = site.pages?.[0]?.sections?.length || 0;

              return (
                <div
                  key={site.id}
                  className={`rounded-2xl p-5 border transition-all flex flex-col justify-between space-y-4 shadow-xl ${
                    isCurrent
                      ? 'bg-surface-3 border-accent shadow-accent/10'
                      : 'bg-surface-2 border-line hover:border-accent/50'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-canvas text-accent-fg">
                        {site.category || 'website'}
                      </span>
                      {isCurrent && (
                        <span className="text-[10px] font-bold text-emerald-400 font-mono">
                          ACTIVE STUDIO
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm font-bold text-fg tracking-tight truncate">
                      {site.name}
                    </h3>

                    <p className="text-[11px] text-fg-2 line-clamp-2 leading-relaxed">
                      {site.description || site.title}
                    </p>
                  </div>

                  <div className="space-y-3 pt-3 border-t border-line/60 text-xs">
                    <div className="flex items-center justify-between text-[10px] font-mono text-fg-3">
                      <span>{sectionsCount} sections</span>
                      <span>·</span>
                      <span>v{site.version}</span>
                      <span>·</span>
                      <span className="uppercase">{site.language}</span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <button
                        onClick={() => {
                          onSelectSite(site);
                          onOpenBuildMode();
                        }}
                        className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                          isCurrent
                            ? 'sh-btn-primary hover:bg-accent-fg'
                            : 'bg-canvas text-fg hover:bg-elevated border border-line'
                        }`}
                      >
                        <Layout className="w-3.5 h-3.5" />
                        <span>{isCurrent ? 'Open Studio' : 'Switch & Open'}</span>
                      </button>

                      {allSites.length > 1 && !isCurrent && (
                        <button
                          onClick={() => onDeleteSite(site.id)}
                          title="Delete project"
                          className="p-2 rounded-lg bg-canvas hover:bg-rose-500/20 text-fg-3 hover:text-rose-400 border border-line transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {STARTER_TEMPLATES.map(tpl => (
              <div
                key={tpl.id}
                className="rounded-2xl p-5 bg-surface-2 border border-line hover:border-accent/60 transition-all flex flex-col justify-between space-y-4 shadow-xl"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-canvas text-accent-fg">
                      Template
                    </span>
                    <span className="text-[10px] font-mono text-fg-3 uppercase">
                      {tpl.language}
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-fg">{tpl.name}</h3>

                  <p className="text-[11px] text-fg-2 leading-relaxed">
                    {tpl.description}
                  </p>
                </div>

                <button
                  onClick={() => {
                    onSelectSite(tpl);
                    onOpenBuildMode();
                  }}
                  className="w-full py-2 px-3 rounded-lg text-xs font-semibold sh-btn-primary flex items-center justify-center gap-1.5 transition-all"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Use This Architecture</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
