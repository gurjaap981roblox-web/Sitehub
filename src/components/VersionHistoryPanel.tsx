import React, { useMemo, useState } from 'react';
import { History, RotateCcw, Save, Trash2 } from 'lucide-react';
import { StorageService } from '../lib/storage';
import { describeDiff, diffDocuments, type SiteVersion } from '../lib/versionHistory';
import type { SiteDocument } from '../types/site';

interface Props {
  site: SiteDocument;
  /** Called with the chosen snapshot's document. */
  onRestore: (version: SiteVersion) => void;
  onSaveVersion: () => void;
  /** Bump to refresh the list after a save from outside. */
  refreshKey?: number;
}

export const VersionHistoryPanel: React.FC<Props> = ({ site, onRestore, onSaveVersion, refreshKey = 0 }) => {
  const [tick, setTick] = useState(0);
  const versions = useMemo(
    () => StorageService.getVersions(site.id),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [site.id, tick, refreshKey]
  );
  const totalCost = versions.reduce((sum, v) => sum + (v.costUsd || 0), 0);

  return (
    <section className="rounded-xl bg-[#131620] border border-[#292E3D] overflow-hidden">
      <header className="px-4 py-3 flex items-center justify-between border-b border-[#292E3D]">
        <div className="flex items-center gap-2 text-xs">
          <History className="w-4 h-4 text-[#8B9BFF]" />
          <span className="font-bold text-[#F3F5FA]">Version history</span>
          <span className="text-[#737C90] font-mono text-[11px]">
            {versions.length} saved · ${totalCost.toFixed(3)} AI cost
          </span>
        </div>
        <button
          onClick={() => {
            onSaveVersion();
            setTick(t => t + 1);
          }}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#191D29] hover:bg-[#222838] text-[11px] text-[#F3F5FA]"
        >
          <Save className="w-3.5 h-3.5" />
          Save version
        </button>
      </header>

      {versions.length === 0 ? (
        <p className="p-4 text-xs text-[#737C90]">
          No versions yet. A snapshot is saved automatically before and after every AI change.
        </p>
      ) : (
        <ul className="divide-y divide-[#292E3D]/60 max-h-80 overflow-y-auto">
          {versions.map((v, i) => {
            const older = versions[i + 1];
            const summary = older ? describeDiff(diffDocuments(older.document, v.document)) : 'first snapshot';
            return (
              <li key={v.id} className="px-4 py-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#191D29] text-[#8B9BFF] shrink-0">
                      #{v.number}
                    </span>
                    <span className="font-semibold text-[#F3F5FA] truncate">{v.label}</span>
                    {i === 0 && <span className="text-[10px] text-emerald-400 shrink-0">latest</span>}
                  </div>
                  <span className="text-[10px] text-[#737C90] shrink-0">
                    {new Date(v.createdAt).toLocaleString()}
                  </span>
                </div>
                {v.prompt && <p className="text-[11px] text-[#A1A8B8] line-clamp-2">“{v.prompt}”</p>}
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#737C90]">
                    {summary}
                    {v.model ? ` · ${v.model}` : ''}
                    {typeof v.costUsd === 'number' && v.costUsd > 0 ? ` · $${v.costUsd.toFixed(4)}` : ''}
                  </span>
                  <span className="flex items-center gap-1">
                    <button
                      onClick={() => onRestore(v)}
                      className="flex items-center gap-1 px-3 py-2 rounded-lg text-[#8B9BFF] hover:bg-[#191D29]"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Restore
                    </button>
                    {i !== 0 && (
                      <button
                        onClick={() => {
                          StorageService.versions().remove(site.id, v.id);
                          setTick(t => t + 1);
                        }}
                        aria-label="Delete version"
                        className="p-2 rounded-lg text-[#737C90] hover:text-red-400 hover:bg-[#191D29]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
