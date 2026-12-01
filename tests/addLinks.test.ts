import { describe, expect, test } from 'vitest';
import { addLinks } from '../src/lib/addLinks';
import { emptyCollections } from '../src/lib/merge';
import type { Resource } from '../src/lib/types';

const NOW = new Date('2026-12-01T10:00:00.000Z');
const T = '2026-11-01T00:00:00.000Z';

describe('adding a list of links (as Claude does)', () => {
  test('products by name or guess, topics made, duplicates and bad addresses skipped', () => {
    const c = emptyCollections();
    const existing: Resource = { id: 'x', createdAt: T, updatedAt: T, url: 'https://example.com/old', title: 'Old', status: 'read', productId: '' };
    c.resources = [existing];
    const { data, report } = addLinks(
      c,
      [
        { url: 'https://help.salesforce.com/s/articleView?id=sf.c360_a_identity_resolution.htm&type=5', title: 'Identity resolution', topics: ['Identity Resolution'] },
        { url: 'docs.google.com/document/d/1AbCdEfGhIjKlMnOp/edit', product: 'data cloud', topics: ['identity resolution', 'Segmentation'], access: 'Needs Google sign-in' },
        { url: 'https://example.com/old/', title: 'Same page again' },
        { url: 'not a link at all' },
        { url: 'https://example.com/fin', product: 'Fin', also: ['Agentforce', 'Nope'], status: 'reference', tags: [' cert ', '', 'Cert'], aiSummary: '## Fin\n- setup', notes: 'mine' },
        { url: 'https://example.com/mystery', product: 'Commerce Cloud' },
        { url: 'https://docs.google.com/document/d/1AbCdEfGhIjKlMnOp/view', title: 'Repeated in the list' },
        { url: 'https://example.com/deck', title: 'Deck', parent: 'https://example.com/fin' },
        { url: 'https://example.com/old-part', parent: 'old' },
        { url: 'https://example.com/lost', parent: 'nowhere' },
      ],
      NOW,
    );

    expect(report.added.slice(0, 4).map((r) => [r.productId, r.status])).toEqual([
      ['data-360', 'to-read'],
      ['data-360', 'inbox'],
      ['fin', 'reference'],
      ['', 'inbox'],
    ]);
    // Under a link earlier in the list (by address), an old one (by title), or nowhere.
    expect(report.added.slice(4).map((r) => r.parentId)).toEqual([report.added[2].id, 'x', undefined]);
    expect(report.unknownParents).toEqual(['nowhere']);
    expect(report.guessed.map((r) => r.title)).toEqual(['Identity resolution']);
    expect(report.skipped.map((s) => s.reason)).toEqual(['already in the library as “Old”', 'not a web address', expect.stringMatching(/^already in the library/)]);
    expect(report.unknownProducts).toEqual(['Commerce Cloud']);

    // "identity resolution" was made once and reused, whatever the letter case.
    expect(report.madeTopics.map((t) => t.name)).toEqual(['Identity Resolution', 'Segmentation']);
    expect(report.added[1].topicIds).toEqual(report.madeTopics.map((t) => t.id));
    expect(report.added[0].topicIds).toEqual([report.madeTopics[0].id]);

    const fin = report.added[2];
    expect(fin.alsoProductIds).toEqual(['agentforce']);
    expect(fin.tagIds).toEqual(['tag-cert']);
    expect(report.madeTags.map((t) => [t.id, t.name, t.color])).toEqual([['tag-cert', 'cert', 'grey']]);
    expect(report.notes.map((n) => [n.kindId, n.body, n.resourceIds])).toEqual([
      ['ai-summary', '## Fin\n- setup', [fin.id]],
      ['my-notes', 'mine', [fin.id]],
    ]);
    expect(fin.addedVia).toBe('claude');
    expect(fin.finishedOn).toBe('2026-12-01');

    // The starting products are there for a new data repo; the old resource is kept.
    expect(data.products.length).toBe(9);
    expect(data.resources.length).toBe(8);
    expect(data.topics.length).toBe(2);
    expect([data.tags.length, data.notes.length, data.noteKinds.length]).toEqual([1, 2, 3]);
  });
});
