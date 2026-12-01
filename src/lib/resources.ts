// Statuses, finding and sorting resources, and making new ones (in the app, from a pasted
// batch, or from Claude's list of links). Nothing here touches the browser, so the script that
// adds links to the data repo uses the same rules.
import { displayTitle, formatOf, sourceOf, urlKey, type Format } from './links';
import { hasTags } from './notes';
import type { AddedVia, Note, Product, Resource, Status, Tag, Topic } from './types';
import { collator, newId, normalize, today } from './util';

export const STATUSES: { key: Status; label: string; hint: string }[] = [
  { key: 'inbox', label: 'Inbox', hint: 'Added, not sorted or checked yet' },
  { key: 'to-read', label: 'To read', hint: 'Sorted and waiting' },
  { key: 'reading', label: 'Reading', hint: 'Started' },
  { key: 'read', label: 'Read', hint: 'Done' },
  { key: 'reference', label: 'Reference', hint: 'Read, and kept handy for looking things up' },
  { key: 'outdated', label: 'Outdated', hint: 'Replaced by a newer page or release; kept for history' },
  { key: 'dropped', label: 'Dropped', hint: 'Decided not to read' },
];

export const STATUS_LABEL = Object.fromEntries(STATUSES.map((s) => [s.key, s.label])) as Record<Status, string>;

export function isStatus(value: unknown): value is Status {
  return typeof value === 'string' && value in STATUS_LABEL;
}

/** Statuses that still ask for your time. */
export const OPEN_STATUSES: Status[] = ['inbox', 'to-read', 'reading'];

/** Sets a new status, noting when it changed and the first time it was started and finished. */
export function withStatus(r: Resource, status: Status, now = new Date()): Resource {
  if (r.status === status) return r;
  const out: Resource = { ...r, status, statusAt: now.toISOString() };
  if (status === 'reading' && !out.startedOn) out.startedOn = today(now);
  if ((status === 'read' || status === 'reference') && !out.finishedOn) {
    out.finishedOn = today(now);
    out.startedOn ??= out.finishedOn;
  }
  return out;
}

export interface NewResource {
  url: string;
  title?: string;
  productId?: string;
  alsoProductIds?: string[];
  topicIds?: string[];
  tagIds?: string[];
  /** Tag words (from Claude's lists): carried over to tag records when the app opens. */
  tags?: string[];
  status?: Status;
  starred?: boolean;
  release?: string;
  summary?: string;
  notes?: string;
  access?: string;
  addedVia: AddedVia;
}

/**
 * A new resource. Without a status it goes to To read when it is sorted (has a product) and
 * could be opened, and to Inbox otherwise.
 */
export function makeResource(input: NewResource, now = new Date()): Resource {
  const iso = now.toISOString();
  const status: Status = input.status ?? (input.productId && !input.access ? 'to-read' : 'inbox');
  const r: Resource = {
    id: newId(),
    createdAt: iso,
    updatedAt: iso,
    url: input.url.trim(),
    title: (input.title ?? '').trim(),
    status,
    statusAt: iso,
    productId: input.productId ?? '',
    addedVia: input.addedVia,
  };
  const also = (input.alsoProductIds ?? []).filter((id) => id && id !== r.productId);
  if (also.length) r.alsoProductIds = [...new Set(also)];
  if (input.topicIds?.length) r.topicIds = [...new Set(input.topicIds)];
  if (input.tagIds?.length) r.tagIds = [...new Set(input.tagIds)];
  if (input.tags?.length) r.tags = input.tags;
  if (input.starred) r.starred = true;
  for (const key of ['release', 'summary', 'notes', 'access'] as const) {
    const v = input[key]?.trim();
    if (v) r[key] = v;
  }
  if (status === 'reading' || status === 'read' || status === 'reference') {
    r.startedOn = today(now);
    if (status !== 'reading') r.finishedOn = today(now);
  }
  return r;
}

/** Every resource by the key of its address, to find duplicates. */
export function keyIndex(resources: Resource[]): Map<string, Resource> {
  const out = new Map<string, Resource>();
  for (const r of resources) if (!r.deleted && !out.has(urlKey(r.url))) out.set(urlKey(r.url), r);
  return out;
}

/** All the products a resource belongs to, main one first. */
export function productIdsOf(r: Resource): string[] {
  return r.productId ? [r.productId, ...(r.alsoProductIds ?? [])] : [...(r.alsoProductIds ?? [])];
}

export interface Filter {
  /** A product id; "none" for resources without one. */
  product?: string;
  topic?: string;
  status?: Status | 'open';
  format?: Format;
  source?: string;
  /** Tag ids: resources with all of them, or with any one (tagMode). */
  tags?: string[];
  tagMode?: 'all' | 'any';
  starred?: boolean;
  /** Search words: all must appear somewhere. */
  q?: string;
}

export type SortKey = 'added' | 'title' | 'status' | 'updated';

export const SORTS: { key: SortKey; label: string }[] = [
  { key: 'added', label: 'Newest first' },
  { key: 'updated', label: 'Recently changed' },
  { key: 'title', label: 'Title' },
  { key: 'status', label: 'Status' },
];

/** Tags and notes, when the search should look at them too. */
export interface SearchExtra {
  tags?: Map<string, Tag>;
  notesFor?: (resourceId: string) => Note[];
}

/** The text a search looks through: title, address, summary, tags, topics, products and their other names, notes. */
export function searchText(r: Resource, products: Map<string, Product>, topics: Map<string, Topic>, extra: SearchExtra = {}): string {
  const names: string[] = [];
  for (const id of productIdsOf(r)) {
    const p = products.get(id);
    if (p) names.push(p.name, ...p.aliases);
  }
  for (const id of r.topicIds ?? []) {
    const t = topics.get(id);
    if (t) names.push(t.name);
  }
  for (const id of r.tagIds ?? []) {
    const t = extra.tags?.get(id);
    if (t) names.push(t.name);
  }
  for (const n of extra.notesFor?.(r.id) ?? []) names.push(n.title, n.body);
  return normalize([r.title, r.url, r.summary ?? '', r.notes ?? '', r.release ?? '', r.access ?? '', ...(r.tags ?? []), ...names, sourceOf(r.url)].join(' \n '));
}

export function matches(r: Resource, f: Filter, products: Map<string, Product>, topics: Map<string, Topic>, extra: SearchExtra = {}): boolean {
  if (r.deleted) return false;
  if (f.product === 'none' && r.productId) return false;
  if (f.product && f.product !== 'none' && !productIdsOf(r).includes(f.product)) return false;
  if (f.topic && !(r.topicIds ?? []).includes(f.topic)) return false;
  if (f.status === 'open' && !OPEN_STATUSES.includes(r.status)) return false;
  if (f.status && f.status !== 'open' && r.status !== f.status) return false;
  if (f.format && formatOf(r.url) !== f.format) return false;
  if (f.source && sourceOf(r.url) !== f.source) return false;
  if (f.tags?.length && !hasTags(r.tagIds, f.tags, f.tagMode ?? 'all')) return false;
  if (f.starred && !r.starred) return false;
  const words = normalize(f.q ?? '').split(' ').filter(Boolean);
  if (words.length) {
    const text = searchText(r, products, topics, extra);
    if (!words.every((w) => text.includes(w))) return false;
  }
  return true;
}

const STATUS_ORDER = Object.fromEntries(STATUSES.map((s, i) => [s.key, i])) as Record<Status, number>;

export function sortResources(list: Resource[], key: SortKey): Resource[] {
  const byTitle = (a: Resource, b: Resource) => collator.compare(displayTitle(a), displayTitle(b));
  const out = [...list];
  switch (key) {
    case 'title':
      return out.sort(byTitle);
    case 'status':
      // Starred first within each status.
      return out.sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || Number(!!b.starred) - Number(!!a.starred) || byTitle(a, b));
    case 'updated':
      return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || byTitle(a, b));
    default:
      return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || byTitle(a, b));
  }
}

/** How many resources have each status. */
export function statusCounts(list: Resource[]): Record<Status, number> {
  const out = Object.fromEntries(STATUSES.map((s) => [s.key, 0])) as Record<Status, number>;
  for (const r of list) if (!r.deleted) out[r.status]++;
  return out;
}

/** Tags in use, most used first. */
export function tagsInUse(list: Resource[]): string[] {
  const counts = new Map<string, { name: string; n: number }>();
  for (const r of list) {
    if (r.deleted) continue;
    for (const t of r.tags ?? []) {
      const k = normalize(t);
      const c = counts.get(k);
      if (c) c.n++;
      else counts.set(k, { name: t, n: 1 });
    }
  }
  return [...counts.values()].sort((a, b) => b.n - a.n || collator.compare(a.name, b.name)).map((c) => c.name);
}

/**
 * Releases in use, newest first. Salesforce's year starts with Winter: Winter '27 comes out in
 * autumn 2026, then Spring '27 and Summer '27.
 */
export function releasesInUse(list: Resource[]): string[] {
  const seasons: Record<string, number> = { winter: 0, spring: 1, summer: 2 };
  const rank = (s: string) => {
    const m = normalize(s).match(/(spring|summer|winter)\s*'?(\d{2})/);
    return m ? Number(m[2]) * 3 + seasons[m[1]] : -1;
  };
  const all = [...new Set(list.filter((r) => !r.deleted && r.release).map((r) => r.release!))];
  return all.sort((a, b) => rank(b) - rank(a) || collator.compare(a, b));
}

/**
 * The release out now, the one before and the next one. Salesforce releases Spring in
 * February, Summer in June and Winter (named for the next year) in October.
 */
export function releaseSuggestions(now = new Date()): string[] {
  const y = now.getFullYear() % 100;
  const m = now.getMonth(); // 0 = January
  // Index in a continuous sequence: (year, season) with Winter first.
  const idx = m >= 9 ? (y + 1) * 3 : m >= 5 ? y * 3 + 2 : m >= 1 ? y * 3 + 1 : y * 3;
  const name = (i: number) => `${['Winter', 'Spring', 'Summer'][i % 3]} '${String(Math.floor(i / 3) % 100).padStart(2, '0')}`;
  return [name(idx + 1), name(idx), name(idx - 1)];
}

/** A topic of a product by name (any letter case), or a new one to save. */
export function topicByName(topics: Topic[], productId: string, name: string, now = new Date()): { topic: Topic; isNew: boolean } {
  const n = normalize(name);
  const found = topics.find((t) => !t.deleted && t.productId === productId && normalize(t.name) === n);
  if (found) return { topic: found, isNew: false };
  const order = topics.filter((t) => !t.deleted && t.productId === productId).length;
  const iso = now.toISOString();
  return { topic: { id: newId(), createdAt: iso, updatedAt: iso, productId, name: name.trim().replace(/\s+/g, ' '), order }, isNew: true };
}

function csvCell(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** A spreadsheet of resources: one row each. */
export function resourcesCsv(list: Resource[], products: Map<string, Product>, topics: Map<string, Topic>, tags: Map<string, Tag> = new Map()): string {
  const head = ['Title', 'URL', 'Product', 'Also in', 'Topics', 'Tags', 'Status', 'Starred', 'Format', 'Source', 'Release', 'Summary', 'Notes', 'Added', 'Finished'];
  const rows = list
    .filter((r) => !r.deleted)
    .map((r) => [
      r.title,
      r.url,
      products.get(r.productId)?.name ?? '',
      (r.alsoProductIds ?? []).map((id) => products.get(id)?.name ?? '').filter(Boolean).join('; '),
      (r.topicIds ?? []).map((id) => topics.get(id)?.name ?? '').filter(Boolean).join('; '),
      [...(r.tagIds ?? []).map((id) => tags.get(id)?.name ?? ''), ...(r.tags ?? [])].filter(Boolean).join('; '),
      STATUS_LABEL[r.status],
      r.starred ? 'yes' : '',
      formatOf(r.url),
      sourceOf(r.url),
      r.release ?? '',
      r.summary ?? '',
      r.notes ?? '',
      r.createdAt.slice(0, 10),
      r.finishedOn ?? '',
    ]);
  return [head, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
