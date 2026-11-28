import { describe, it } from 'node:test';
import assert from 'node:assert';
import { VersionStore, diffDocuments, describeDiff, MAX_VERSIONS_PER_SITE, type KeyValueStore } from '../src/lib/versionHistory';

function memory(limitBytes = Infinity): KeyValueStore {
  const m = new Map<string, string>();
  return {
    getItem: k => m.get(k) ?? null,
    setItem: (k, v) => {
      if (v.length > limitBytes) throw new Error('QuotaExceededError');
      m.set(k, v);
    },
  };
}

const doc = (sections: string[], extra: any = {}): any => ({
  id: 's1',
  name: 'Test',
  theme: { isDark: false },
  pages: [{ id: 'home', name: 'Home', sections: sections.map(id => ({ id, type: 'hero', props: {} })) }],
  version: 1,
  updatedAt: 'x',
  ...extra,
});

describe('VersionStore', () => {
  it('numbers versions per project and lists newest first', () => {
    const vs = new VersionStore(memory());
    vs.add('s1', doc(['a']), { source: 'baseline' });
    vs.add('s1', doc(['a', 'b']), { source: 'ai', prompt: 'add b', model: 'claude-sonnet-5-5', costUsd: 0.09 });
    vs.add('other', doc(['z']));
    const list = vs.list('s1');
    assert.deepStrictEqual(list.map(v => v.number), [2, 1]);
    assert.strictEqual(list[0].prompt, 'add b');
    assert.strictEqual(vs.list('other').length, 1);
  });

  it('does not save a duplicate snapshot, ignoring updatedAt/version', () => {
    const vs = new VersionStore(memory());
    const a = vs.add('s1', doc(['a']));
    const b = vs.add('s1', doc(['a'], { updatedAt: 'later', version: 7 }));
    assert.strictEqual(a.id, b.id);
    assert.strictEqual(vs.list('s1').length, 1);
  });

  it('snapshots are copies, later edits do not change them', () => {
    const vs = new VersionStore(memory());
    const d = doc(['a']);
    const v = vs.add('s1', d);
    d.pages[0].sections.push({ id: 'b', type: 'hero', props: {} });
    assert.strictEqual(vs.get('s1', v.id)!.document.pages[0].sections.length, 1);
  });

  it('keeps at most MAX_VERSIONS_PER_SITE and never reuses numbers', () => {
    const vs = new VersionStore(memory());
    for (let i = 0; i < MAX_VERSIONS_PER_SITE + 5; i++) vs.add('s1', doc(['a', `s${i}`]));
    const list = vs.list('s1');
    assert.strictEqual(list.length, MAX_VERSIONS_PER_SITE);
    assert.strictEqual(list[0].number, MAX_VERSIONS_PER_SITE + 5);
  });

  it('drops oldest snapshots when the browser quota is hit', () => {
    const vs = new VersionStore(memory(6000));
    for (let i = 0; i < 20; i++) vs.add('s1', doc(['a', `s${i}`, 'x'.repeat(200)]));
    const list = vs.list('s1');
    assert.ok(list.length >= 1 && list.length < 20);
    assert.strictEqual(list[0].number, 20); // newest is kept
  });

  it('totals AI cost and removes versions', () => {
    const vs = new VersionStore(memory());
    const v1 = vs.add('s1', doc(['a']), { costUsd: 0.1 });
    vs.add('s1', doc(['a', 'b']), { costUsd: 0.25 });
    assert.ok(Math.abs(vs.totalCostUsd('s1') - 0.35) < 1e-9);
    vs.remove('s1', v1.id);
    assert.strictEqual(vs.list('s1').length, 1);
    vs.removeAll('s1');
    assert.strictEqual(vs.list('s1').length, 0);
  });

  it('survives corrupted storage', () => {
    const store = memory();
    store.setItem('sitehub_versions_v1', '{not json');
    const vs = new VersionStore(store);
    assert.deepStrictEqual(vs.list('s1'), []);
    assert.doesNotThrow(() => vs.add('s1', doc(['a'])));
  });
});

describe('diffDocuments', () => {
  it('summarises added sections, pages and theme changes', () => {
    const before = doc(['a']);
    const after = doc(['a', 'b']);
    after.pages.push({ id: 'about', name: 'About', sections: [{ id: 'c', type: 'hero', props: {} }] });
    after.theme = { isDark: true };
    const d = diffDocuments(before, after);
    assert.deepStrictEqual(d.pagesAdded, ['About']);
    assert.strictEqual(d.sectionsAdded, 2);
    assert.strictEqual(d.themeChanged, true);
    assert.match(describeDiff(d), /\+1 page/);
    assert.strictEqual(describeDiff(diffDocuments(before, before)), 'no visible changes');
  });
});
