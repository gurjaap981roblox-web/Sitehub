/**
 * Version history for SiteHub projects.
 * Every AI change (and manual restore) saves a snapshot of the whole SiteDocument so it can be
 * restored later. Pure logic over a tiny key/value interface, so it works in the browser
 * (localStorage) and in tests (in-memory).
 */

import type { SiteDocument } from '../types/site';

export interface SiteVersion {
  id: string;
  siteId: string;
  /** 1, 2, 3 ... per project, never reused */
  number: number;
  document: SiteDocument;
  label: string;
  source: 'ai' | 'manual' | 'restore' | 'baseline';
  prompt?: string;
  model?: string;
  tokensIn?: number;
  tokensOut?: number;
  costUsd?: number;
  createdAt: string;
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface VersionDiff {
  pagesAdded: string[];
  pagesRemoved: string[];
  sectionsAdded: number;
  sectionsRemoved: number;
  pagesChanged: string[];
  themeChanged: boolean;
}

export const MAX_VERSIONS_PER_SITE = 30;
/** localStorage is ~5 MB per origin; keep version data well below that. */
export const MAX_BYTES_PER_SITE = 1_500_000;

const KEY = 'sitehub_versions_v1';

type Db = Record<string, SiteVersion[]>;

export class VersionStore {
  constructor(private store: KeyValueStore, private key: string = KEY) {}

  private read(): Db {
    try {
      const raw = this.store.getItem(this.key);
      return raw ? (JSON.parse(raw) as Db) : {};
    } catch {
      return {};
    }
  }

  private write(db: Db): boolean {
    try {
      this.store.setItem(this.key, JSON.stringify(db));
      return true;
    } catch {
      return false; // quota exceeded
    }
  }

  /** Newest first. */
  list(siteId: string): SiteVersion[] {
    return [...(this.read()[siteId] || [])].sort((a, b) => b.number - a.number);
  }

  get(siteId: string, versionId: string): SiteVersion | undefined {
    return (this.read()[siteId] || []).find(v => v.id === versionId);
  }

  /**
   * Saves a snapshot. Returns the new version, or the latest one unchanged if the document is
   * identical to it (no duplicate snapshots).
   */
  add(
    siteId: string,
    document: SiteDocument,
    meta: Partial<Omit<SiteVersion, 'id' | 'siteId' | 'number' | 'document' | 'createdAt'>> = {}
  ): SiteVersion {
    const db = this.read();
    const existing = db[siteId] || [];
    const latest = existing.reduce<SiteVersion | undefined>(
      (best, v) => (!best || v.number > best.number ? v : best),
      undefined
    );
    const snapshot = JSON.parse(JSON.stringify(document)) as SiteDocument;

    if (latest && stableStringify(latest.document) === stableStringify(snapshot)) {
      return latest;
    }

    const number = (latest?.number ?? 0) + 1;
    const version: SiteVersion = {
      id: `ver-${siteId}-${number}-${Date.now().toString(36)}`,
      siteId,
      number,
      document: snapshot,
      label: meta.label || defaultLabel(meta.source || 'manual', number),
      source: meta.source || 'manual',
      prompt: meta.prompt,
      model: meta.model,
      tokensIn: meta.tokensIn,
      tokensOut: meta.tokensOut,
      costUsd: meta.costUsd,
      createdAt: new Date().toISOString(),
    };

    let list = [...existing, version];
    list = trim(list);
    db[siteId] = list;

    // If the browser refuses the write (quota), drop the oldest snapshots until it fits.
    while (!this.write(db) && list.length > 1) {
      list = list.slice(1);
      db[siteId] = list;
    }
    return version;
  }

  remove(siteId: string, versionId: string): void {
    const db = this.read();
    db[siteId] = (db[siteId] || []).filter(v => v.id !== versionId);
    this.write(db);
  }

  removeAll(siteId: string): void {
    const db = this.read();
    delete db[siteId];
    this.write(db);
  }

  /** Total estimated cost of all AI versions of a project. */
  totalCostUsd(siteId: string): number {
    return this.list(siteId).reduce((sum, v) => sum + (v.costUsd || 0), 0);
  }
}

function defaultLabel(source: SiteVersion['source'], number: number): string {
  switch (source) {
    case 'ai':
      return `AI change #${number}`;
    case 'restore':
      return `Restored version #${number}`;
    case 'baseline':
      return 'Before first AI change';
    default:
      return `Saved version #${number}`;
  }
}

/** Keep the newest MAX_VERSIONS_PER_SITE and stay under the byte budget (always keep newest). */
function trim(list: SiteVersion[]): SiteVersion[] {
  let out = [...list].sort((a, b) => a.number - b.number);
  if (out.length > MAX_VERSIONS_PER_SITE) out = out.slice(out.length - MAX_VERSIONS_PER_SITE);
  while (out.length > 1 && JSON.stringify(out).length > MAX_BYTES_PER_SITE) out = out.slice(1);
  return out;
}

/** JSON.stringify with sorted keys, ignoring volatile fields, so equal documents compare equal. */
export function stableStringify(doc: unknown): string {
  const volatile = new Set(['updatedAt', 'version']);
  const walk = (v: any, top: boolean): any => {
    if (Array.isArray(v)) return v.map(x => walk(x, false));
    if (v && typeof v === 'object') {
      return Object.keys(v)
        .filter(k => !(top && volatile.has(k)))
        .sort()
        .reduce((acc: any, k) => {
          acc[k] = walk(v[k], false);
          return acc;
        }, {});
    }
    return v;
  };
  return JSON.stringify(walk(doc, true));
}

/** Human-friendly summary of what changed between two documents. */
export function diffDocuments(from: SiteDocument, to: SiteDocument): VersionDiff {
  const fromPages = new Map((from.pages || []).map(p => [p.id, p]));
  const toPages = new Map((to.pages || []).map(p => [p.id, p]));
  const name = (p: any) => p.name || p.title || p.id;

  const pagesAdded = [...toPages.values()].filter(p => !fromPages.has(p.id)).map(name);
  const pagesRemoved = [...fromPages.values()].filter(p => !toPages.has(p.id)).map(name);

  let sectionsAdded = 0;
  let sectionsRemoved = 0;
  const pagesChanged: string[] = [];

  for (const [id, after] of toPages) {
    const before = fromPages.get(id);
    if (!before) {
      sectionsAdded += (after.sections || []).length;
      continue;
    }
    const b = new Set((before.sections || []).map((s: any) => s.id));
    const a = new Set((after.sections || []).map((s: any) => s.id));
    sectionsAdded += [...a].filter(x => !b.has(x)).length;
    sectionsRemoved += [...b].filter(x => !a.has(x)).length;
    if (stableStringify(before) !== stableStringify(after)) pagesChanged.push(name(after));
  }
  for (const [id, before] of fromPages) {
    if (!toPages.has(id)) sectionsRemoved += (before.sections || []).length;
  }

  return {
    pagesAdded,
    pagesRemoved,
    sectionsAdded,
    sectionsRemoved,
    pagesChanged,
    themeChanged: stableStringify((from as any).theme) !== stableStringify((to as any).theme),
  };
}

export function describeDiff(d: VersionDiff): string {
  const parts: string[] = [];
  if (d.pagesAdded.length) parts.push(`+${d.pagesAdded.length} page${d.pagesAdded.length > 1 ? 's' : ''}`);
  if (d.pagesRemoved.length) parts.push(`-${d.pagesRemoved.length} page${d.pagesRemoved.length > 1 ? 's' : ''}`);
  if (d.sectionsAdded) parts.push(`+${d.sectionsAdded} section${d.sectionsAdded > 1 ? 's' : ''}`);
  if (d.sectionsRemoved) parts.push(`-${d.sectionsRemoved} section${d.sectionsRemoved > 1 ? 's' : ''}`);
  if (d.pagesChanged.length) parts.push(`${d.pagesChanged.length} page${d.pagesChanged.length > 1 ? 's' : ''} edited`);
  if (d.themeChanged) parts.push('theme changed');
  return parts.length ? parts.join(' · ') : 'no visible changes';
}
