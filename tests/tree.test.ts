import { describe, expect, test } from 'vitest';
import { ancestorsOf, buildTree, canBeParent, childrenByParent, descendantsOf, progressOf } from '../src/lib/tree';
import type { Resource } from '../src/lib/types';

const T = '2026-12-01T00:00:00.000Z';
const res = (id: string, parentId?: string, status: Resource['status'] = 'to-read'): Resource => ({ id, createdAt: T, updatedAt: T, url: `https://x.com/${id}`, title: id, status, productId: '', ...(parentId ? { parentId } : {}) });

// video ─ deck ─ notes-on-deck
//       └ recording
// other
const all = [res('video'), res('deck', 'video', 'read'), res('notes-on-deck', 'deck', 'reference'), res('recording', 'video'), res('other')];
const byId = new Map(all.map((r) => [r.id, r]));
const kids = childrenByParent(all);

describe('parents and children', () => {
  test('children, ancestors and everything under a resource', () => {
    expect(kids.get('video')!.map((r) => r.id)).toEqual(['deck', 'recording']);
    expect(ancestorsOf(byId.get('notes-on-deck')!, byId).map((r) => r.id)).toEqual(['deck', 'video']);
    expect(descendantsOf('video', kids).map((r) => r.id)).toEqual(['deck', 'notes-on-deck', 'recording']);
    expect(progressOf('video', kids)).toEqual({ done: 2, all: 3 });
  });

  test('no loops: not under itself or under its own children', () => {
    expect(canBeParent(byId.get('video')!, byId.get('deck')!, byId)).toBe(false);
    expect(canBeParent(byId.get('video')!, byId.get('notes-on-deck')!, byId)).toBe(false);
    expect(canBeParent(byId.get('video')!, byId.get('video')!, byId)).toBe(false);
    expect(canBeParent(byId.get('other')!, byId.get('deck')!, byId)).toBe(true);
    // A loop already in the data (two devices at once) doesn't hang anything.
    const a = res('a', 'b');
    const b = res('b', 'a');
    expect(ancestorsOf(a, new Map([['a', a], ['b', b]])).map((r) => r.id)).toEqual(['b']);
    expect(buildTree([a, b]).length).toBeGreaterThan(0);
  });

  test('a list folds children under their parent when both are in it', () => {
    const shape = (rows: ReturnType<typeof buildTree>): unknown => rows.map((t) => (t.children.length ? [t.r.id, shape(t.children)] : t.r.id));
    expect(shape(buildTree(all))).toEqual([['video', [['deck', ['notes-on-deck']], 'recording']], 'other']);
    // The parent filtered out: its children are rows of their own.
    expect(shape(buildTree(all.filter((r) => r.id !== 'video')))).toEqual([['deck', ['notes-on-deck']], 'recording', 'other']);
  });
});
