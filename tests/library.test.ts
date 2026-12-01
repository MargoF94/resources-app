import { describe, expect, test } from 'vitest';
import { emptyCollections, isDataPath, mergeRecords, parseFile, resourcePath, toFiles } from '../src/lib/merge';
import { findProduct, guessProduct, SEED_PRODUCTS } from '../src/lib/products';
import { keyIndex, makeResource, matches, releaseSuggestions, releasesInUse, resourcesCsv, sortResources, statusCounts, topicByName, withStatus } from '../src/lib/resources';
import { commitMessage } from '../src/lib/sync.svelte';
import type { Product, Resource, Topic } from '../src/lib/types';

const T = '2026-12-01T00:00:00.000Z';
const NOW = new Date('2026-12-01T10:00:00.000Z');
const products = SEED_PRODUCTS;
const productMap = new Map<string, Product>(products.map((p) => [p.id, p]));

function res(id: string, extra: Partial<Resource> = {}): Resource {
  return { id, createdAt: T, updatedAt: T, url: `https://example.com/${id}`, title: id, status: 'to-read', productId: '', ...extra };
}

describe('guessing the product', () => {
  const guess = (title: string, url = '') => products.find((p) => p.id === guessProduct(products, { title, url }))?.name ?? '';

  test('names, old names and keywords', () => {
    expect(guess('Getting started with Data Cloud')).toBe('Data 360');
    expect(guess('', 'https://help.salesforce.com/s/articleView?id=sf.c360_a_identity_resolution.htm&type=5')).toBe('Data 360');
    expect(guess('Interaction Studio web SDK')).toBe('Marketing Cloud Personalization');
    expect(guess('AMPscript functions reference')).toBe('Marketing Cloud Engagement');
    expect(guess('', 'https://fin.ai/help/en/articles/fin-setup')).toBe('Fin');
    expect(guess('Build your first agent with Agent Builder')).toBe('Agentforce');
  });

  test('the longest match wins', () => {
    expect(guess('What is Marketing Cloud Next?')).toBe('Marketing Cloud Next');
    expect(guess('Marketing Cloud Personalization recipes')).toBe('Marketing Cloud Personalization');
    expect(guess('Agentforce in Slack')).toBe('Agentforce');
  });

  test('nothing when unsure', () => {
    expect(guess('Quarterly planning notes')).toBe('');
    expect(guess('General availability of new features')).toBe('');
    expect(guess('Fins and financial planning')).toBe('');
  });

  test('finding a product by name, other name or id', () => {
    expect(findProduct(products, 'data cloud')?.id).toBe('data-360');
    expect(findProduct(products, 'Agentforce')?.id).toBe('agentforce');
    expect(findProduct(products, 'slack')?.id).toBe('slack');
    expect(findProduct(products, 'D360')?.id).toBe('data-360');
    expect(findProduct(products, 'mcp')?.id).toBe('marketing-cloud-personalization');
    expect(findProduct(products, 'Nope')).toBeUndefined();
  });
});

describe('new resources', () => {
  test('sorted and openable → To read; otherwise Inbox', () => {
    expect(makeResource({ url: 'https://x.com', productId: 'data-360', addedVia: 'app' }, NOW).status).toBe('to-read');
    expect(makeResource({ url: 'https://x.com', addedVia: 'claude' }, NOW).status).toBe('inbox');
    expect(makeResource({ url: 'https://x.com', productId: 'data-360', access: 'Needs Google sign-in', addedVia: 'claude' }, NOW).status).toBe('inbox');
  });

  test('blank fields are left out; the main product is not repeated', () => {
    const r = makeResource({ url: ' https://x.com ', title: ' T ', productId: 'slack', alsoProductIds: ['slack', 'fin'], summary: ' ', addedVia: 'app' }, NOW);
    expect(r.url).toBe('https://x.com');
    expect(r.title).toBe('T');
    expect(r.alsoProductIds).toEqual(['fin']);
    expect('summary' in r).toBe(false);
    expect(makeResource({ url: 'https://x.com', tagIds: ['a', 'a', 'b'], addedVia: 'app' }, NOW).tagIds).toEqual(['a', 'b']);
  });

  test('status changes keep their dates', () => {
    const r = withStatus(res('a'), 'reading', NOW);
    expect(r.startedOn).toBe('2026-12-01');
    const done = withStatus({ ...r, startedOn: '2026-11-20' }, 'read', NOW);
    expect([done.startedOn, done.finishedOn]).toEqual(['2026-11-20', '2026-12-01']);
  });

  test('duplicates are found by address key', () => {
    const idx = keyIndex([res('a', { url: 'https://docs.google.com/document/d/1AbCdEfGhIjKlMnOp/edit' })]);
    expect(idx.get('gdrive:1AbCdEfGhIjKlMnOp')?.id).toBe('a');
  });

  test('topics are found by name, or made', () => {
    const topics: Topic[] = [{ id: 't1', createdAt: T, updatedAt: T, productId: 'data-360', name: 'Identity Resolution', order: 0 }];
    expect(topicByName(topics, 'data-360', 'identity resolution').isNew).toBe(false);
    const made = topicByName(topics, 'data-360', '  Segmentation  ');
    expect([made.isNew, made.topic.name, made.topic.order]).toEqual([true, 'Segmentation', 1]);
    expect(topicByName(topics, 'agentforce', 'Identity Resolution').isNew).toBe(true);
  });
});

describe('finding and sorting', () => {
  const topics = new Map<string, Topic>();
  const list = [
    res('a', { productId: 'data-360', title: 'Identity rules', tagIds: ['t-hands', 't-cert'], status: 'reading' }),
    res('b', { productId: 'agentforce', alsoProductIds: ['data-360'], title: 'Grounding agents', starred: true, tagIds: ['t-cert'] }),
    res('c', { title: 'Unsorted thing', status: 'inbox', createdAt: '2026-12-02T00:00:00.000Z' }),
    res('d', { productId: 'slack', status: 'read', deleted: true }),
  ];
  const find = (f: Parameters<typeof matches>[1]) => list.filter((r) => matches(r, f, productMap, topics)).map((r) => r.id);

  test('by product (main or also), status, tag, star and words', () => {
    expect(find({ product: 'data-360' })).toEqual(['a', 'b']);
    expect(find({ product: 'none' })).toEqual(['c']);
    expect(find({ status: 'open' })).toEqual(['a', 'b', 'c']);
    expect(find({ tags: ['t-hands', 't-cert'] })).toEqual(['a']);
    expect(find({ tags: ['t-hands', 't-cert'], tagMode: 'any' })).toEqual(['a', 'b']);
    expect(find({ starred: true })).toEqual(['b']);
    expect(find({ q: 'data cloud grounding' })).toEqual(['b']);
  });

  test('sorting', () => {
    expect(sortResources(list.slice(0, 3), 'added').map((r) => r.id)[0]).toBe('c');
    expect(sortResources(list.slice(0, 3), 'status').map((r) => r.id)).toEqual(['c', 'b', 'a']);
    expect(statusCounts(list)).toMatchObject({ inbox: 1, 'to-read': 1, reading: 1, read: 0 });
  });

  test('releases newest first', () => {
    const rs = ["Summer '26", "Winter '27", "Spring '27"].map((release, i) => res(String(i), { release }));
    expect(releasesInUse(rs)).toEqual(["Spring '27", "Winter '27", "Summer '26"]);
  });

  test('release suggestions: next, current, previous', () => {
    expect(releaseSuggestions(new Date(2026, 11, 1))).toEqual(["Spring '27", "Winter '27", "Summer '26"]);
    expect(releaseSuggestions(new Date(2027, 2, 1))).toEqual(["Summer '27", "Spring '27", "Winter '27"]);
    expect(releaseSuggestions(new Date(2027, 6, 1))).toEqual(["Winter '28", "Summer '27", "Spring '27"]);
    expect(releaseSuggestions(new Date(2027, 0, 10))).toEqual(["Spring '27", "Winter '27", "Summer '26"]);
  });

  test('CSV export', () => {
    const csv = resourcesCsv([res('a', { productId: 'data-360', title: 'Say "hi", ok' })], productMap, topics);
    expect(csv.split('\r\n')[1]).toBe('"Say ""hi"", ok",https://example.com/a,Data 360,,,,To read,,web,example.com,,,,2026-12-01,');
  });
});

describe('the data repo', () => {
  test('one file for the library, one per product for resources', () => {
    const c = emptyCollections();
    c.products = products.slice(0, 1);
    c.resources = [res('a', { productId: 'data-360' }), res('b')];
    const files = toFiles(c);
    expect([...files.keys()].sort()).toEqual(['library.json', 'resources/data-360.json', 'resources/unsorted.json']);
    expect([...files.keys()].every(isDataPath)).toBe(true);
    expect(parseFile(files.get('resources/unsorted.json')!).resources?.map((r) => r.id)).toEqual(['b']);
    expect(files.get('resources/data-360.json')).toContain('\n    {"createdAt":');
    expect(resourcePath('a/b')).toBe('resources/a_b.json');
    expect(commitMessage('resources/data-360.json')).toBe('Update resources: data-360');
  });

  test('newest edit wins; starting products lose to any change', () => {
    const changed = { ...products[0], name: 'Data 360 (renamed)', updatedAt: T };
    expect(mergeRecords(products, [changed]).find((p) => p.id === 'data-360')?.name).toBe('Data 360 (renamed)');
  });

  test('refuses other files and newer versions', () => {
    expect(() => parseFile('{"app":"study-log"}')).toThrow(/not a Resource Log/);
    expect(() => parseFile('{"app":"resource-log","schema":99}')).toThrow(/newer version/);
  });
});

describe('short product names', () => {
  test('your own, or made from the name', async () => {
    const { productShort } = await import('../src/lib/products');
    expect(SEED_PRODUCTS.map(productShort)).toEqual(['D360', 'MCN', 'MCE', 'AGF', 'SLK', 'FIN', 'SFP', 'MCP', 'GEN']);
    expect(productShort({ name: 'Commerce Cloud' })).toBe('CC');
    expect(productShort({ name: 'Tableau' })).toBe('TAB');
    expect(productShort({ name: 'Customer 360 Platform' })).toBe('C360P');
    expect(productShort({ name: 'Data 360', short: '  ' })).toBe('D360');
  });
});

describe('notes, tags and saved pages', () => {
  test('tag words and the old notes box are carried over once', async () => {
    const { carryOver, tagIdFor } = await import('../src/lib/notes');
    const r1 = res('a', { tags: ['Hands-on', 'cert'], notes: 'old notes' });
    const r2 = res('b', { tags: ['hands-on'] });
    const out = carryOver({ resources: [r1, r2], tags: [], notes: [] });
    expect(out.tags.map((t) => t.id)).toEqual([tagIdFor('Hands-on'), tagIdFor('cert')]);
    expect(out.resources.map((r) => [r.tagIds, 'tags' in r, 'notes' in r])).toEqual([
      [[tagIdFor('hands-on'), tagIdFor('cert')], false, false],
      [[tagIdFor('hands-on')], false, false],
    ]);
    expect(out.notes).toMatchObject([{ id: 'note-a', kindId: 'my-notes', body: 'old notes', resourceIds: ['a'] }]);
    // Run again on the result: nothing left to do.
    const again = carryOver({ resources: out.resources, tags: out.tags, notes: out.notes });
    expect([again.resources.length, again.tags.length, again.notes.length]).toEqual([0, 0, 0]);
  });

  test('tag groups, matching tags, note titles', async () => {
    const { groupTags, hasTags, noteTitle } = await import('../src/lib/notes');
    const tag = (id: string, groupId: string, order: number) => ({ id, createdAt: T, updatedAt: T, name: id, color: 'grey' as const, groupId, order });
    const groups = [{ id: 'g2', createdAt: T, updatedAt: T, name: 'Level', order: 1 }, { id: 'g1', createdAt: T, updatedAt: T, name: 'Cert', order: 0 }];
    const out = groupTags([tag('b', 'g1', 1), tag('a', 'g1', 0), tag('c', '', 0), tag('d', 'gone', 0)], groups);
    expect(out.map((g) => [g.group?.name ?? 'Other', g.tags.map((t) => t.id)])).toEqual([['Cert', ['a', 'b']], ['Level', []], ['Other', ['c', 'd']]]);
    expect([hasTags(['a', 'b'], ['a', 'c'], 'all'), hasTags(['a', 'b'], ['a', 'c'], 'any'), hasTags(undefined, [], 'all')]).toEqual([false, true, true]);
    expect(noteTitle({ title: '', body: '\n## **Key** points of [Data 360](https://x)\nmore' })).toBe('Key points of Data 360');
  });

  test('a page saved with SingleFile says where and when', async () => {
    const { readSavedPage } = await import('../src/lib/copies');
    const html = '<!DOCTYPE html> <html lang=en><!--\n Page saved with SingleFile \n url: https://datacloud.hubs.vidyard.com/watch/abc \n saved date: Tue Dec 01 2026 11:14:54 GMT+0900 (Japan Standard Time)\n--><meta charset=utf-8> <title>TRE &amp; more - Hub</title>';
    expect(readSavedPage(html)).toEqual({ url: 'https://datacloud.hubs.vidyard.com/watch/abc', savedAt: '2026-12-01T02:14:54.000Z', title: 'TRE & more - Hub' });
  });
});
