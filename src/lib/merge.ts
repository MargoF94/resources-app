// Merging, and the layout of the private data repo:
//   library.json                  products, topics, tags, tag groups, note kinds, settings
//   resources/<product>.json      the resources whose main product it is
//   resources/unsorted.json       resources without a product yet
//   notes.json                    Markdown notes
//   copies.json                   the list of saved copies (the files themselves: copies/<resource>/)
//   checks.json                   the weekly link check's answers (written by the workflow only)
// Records are written one per line with sorted keys, so git diffs show exactly
// which records changed and a file's text (and git sha) only changes with its data.
import { APP_ID, COLLECTION_NAMES, SCHEMA, type BaseRecord, type CollectionName, type Collections } from './types';

export const MAIN_PATH = 'library.json';
export const NOTES_PATH = 'notes.json';
export const COPIES_PATH = 'copies.json';
export const CHECKS_PATH = 'checks.json';
const RESOURCE_FILE = /^resources\/[A-Za-z0-9_-]+\.json$/;

export function isDataPath(path: string): boolean {
  return path === MAIN_PATH || path === NOTES_PATH || path === COPIES_PATH || path === CHECKS_PATH || RESOURCE_FILE.test(path);
}

export function emptyCollections(): Collections {
  return { products: [], topics: [], resources: [], settings: [], notes: [], noteKinds: [], tags: [], tagGroups: [], copies: [], checks: [] };
}

const byId = (x: BaseRecord, y: BaseRecord) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0);

/** Merges two versions of a collection; for each id the newest `updatedAt` wins. */
export function mergeRecords<T extends BaseRecord>(a: T[], b: T[]): T[] {
  const map = new Map<string, T>();
  for (const rec of [...a, ...b]) {
    const existing = map.get(rec.id);
    if (!existing || rec.updatedAt > existing.updatedAt) map.set(rec.id, rec);
  }
  return [...map.values()].sort(byId);
}

export function mergeCollections(a: Collections, b: Partial<Collections>): Collections {
  const out = emptyCollections();
  for (const name of COLLECTION_NAMES) {
    (out as unknown as Record<string, BaseRecord[]>)[name] = mergeRecords((a[name] ?? []) as BaseRecord[], (b[name] ?? []) as BaseRecord[]);
  }
  return out;
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) {
      const v = (value as Record<string, unknown>)[key];
      if (v !== undefined) out[key] = sortKeys(v);
    }
    return out;
  }
  return value;
}

/** A data file: header fields, then each collection as an array with one record per line. */
export function serialize(header: Record<string, unknown>, collections: Partial<Record<CollectionName, BaseRecord[]>>): string {
  const head = Object.entries(header).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
  const names = Object.keys(collections).sort() as CollectionName[];
  const body = names.map((name) => {
    const recs = [...collections[name]!].sort(byId).map((r) => '    ' + JSON.stringify(sortKeys(r)));
    return recs.length ? `  ${JSON.stringify(name)}: [\n${recs.join(',\n')}\n  ]` : `  ${JSON.stringify(name)}: []`;
  });
  return '{\n' + [...head, ...body].join(',\n') + '\n}\n';
}

/** File names stay readable and safe whatever the id looks like. */
const safe = (id: string) => id.replace(/[^A-Za-z0-9_-]/g, '_');

/** The file a resource is kept in: its main product's, or the unsorted one. */
export const resourcePath = (productId: string) => `resources/${productId ? safe(productId) : 'unsorted'}.json`;

/** Where a saved copy's bytes go in the data repo. */
export const copyPath = (resourceId: string, id: string, ext: string) =>
  `copies/${safe(resourceId)}/${safe(id)}${ext ? '.' + ext.replace(/[^A-Za-z0-9]/g, '').toLowerCase() : ''}`;

/** Every file the data repo should hold for these collections, path → text. */
export function toFiles(c: Collections): Map<string, string> {
  const header = { app: APP_ID, schema: SCHEMA };
  const files = new Map<string, string>();
  files.set(MAIN_PATH, serialize(header, { products: c.products, topics: c.topics, settings: c.settings, tags: c.tags, tagGroups: c.tagGroups, noteKinds: c.noteKinds }));
  if (c.notes.length) files.set(NOTES_PATH, serialize(header, { notes: c.notes }));
  if (c.copies.length) files.set(COPIES_PATH, serialize(header, { copies: c.copies }));
  // checks.json is the link check workflow's: the app only reads it.
  const groups = new Map<string, BaseRecord[]>();
  for (const r of c.resources) {
    const path = resourcePath(r.productId);
    const g = groups.get(path);
    if (g) g.push(r);
    else groups.set(path, [r]);
  }
  for (const [path, list] of groups) files.set(path, serialize(header, { resources: list }));
  return files;
}

/** Reads any data file or a full backup; returns its collections. */
export function parseFile(text: string): Partial<Collections> {
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('This file is damaged or is not a Resource Log file.');
  }
  if (!data || typeof data !== 'object' || data.app !== APP_ID) throw new Error('This file is not a Resource Log file.');
  if (typeof data.schema === 'number' && data.schema > SCHEMA) {
    throw new Error('Your data was saved by a newer version of the app. Close and reopen the app to update it.');
  }
  const out: Partial<Collections> = {};
  for (const name of COLLECTION_NAMES) {
    if (Array.isArray(data[name])) (out as Record<string, unknown>)[name] = data[name];
  }
  return out;
}

/** A single-file backup of everything (Settings → Download backup). */
export function toBackup(c: Collections, savedAt: string): string {
  const all: Partial<Record<CollectionName, BaseRecord[]>> = {};
  for (const name of COLLECTION_NAMES) all[name] = c[name];
  return serialize({ app: APP_ID, schema: SCHEMA, backup: true, savedAt }, all);
}

/** Git's blob id for a text file, used to tell whether a file in the repo already has this content. */
export async function gitBlobSha(text: string): Promise<string> {
  const body = new TextEncoder().encode(text);
  const head = new TextEncoder().encode(`blob ${body.length}\0`);
  const all = new Uint8Array(head.length + body.length);
  all.set(head);
  all.set(body, head.length);
  const hash = await crypto.subtle.digest('SHA-1', all);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
