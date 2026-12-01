// In-memory data backed by IndexedDB. Components read `store.*`;
// all writes go through the methods here so they persist and trigger sync.
import * as db from './db';
import { urlKey } from './links';
import { emptyCollections, mergeCollections } from './merge';
import { carryOver, SEED_NOTE_KINDS } from './notes';
import { SEED_PRODUCTS } from './products';
import { keyIndex, withStatus } from './resources';
import { childrenByParent } from './tree';
import { COLLECTION_NAMES } from './types';
import type { BaseRecord, CollectionName, Collections, Copy, LinkCheck, Note, NoteKind, Product, Resource, Settings, Status, Tag, TagGroup, Topic } from './types';
import { collator, newId, nowIso } from './util';

type Listener = () => void;

const live = <T extends BaseRecord>(list: T[]) => list.filter((r) => !r.deleted);
const byId = <T extends BaseRecord>(list: T[]) => new Map(live(list).map((r) => [r.id, r]));

function groupBy<T>(list: T[], key: (x: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const x of list) {
    const k = key(x);
    const g = out.get(k);
    if (g) g.push(x);
    else out.set(k, [x]);
  }
  return out;
}

const DEFAULT_SETTINGS: Settings = { id: 'settings', createdAt: '1970-01-01T00:00:00.000Z', updatedAt: '1970-01-01T00:00:00.000Z', theme: 'system' };

class Store {
  data = $state.raw<Collections>(emptyCollections());
  loaded = $state(false);

  products = $derived(live(this.data.products).sort((a, b) => a.order - b.order || collator.compare(a.name, b.name)));
  productsById = $derived(byId(this.data.products));
  topics = $derived(live(this.data.topics).sort((a, b) => a.order - b.order || collator.compare(a.name, b.name)));
  topicsById = $derived(byId(this.data.topics));
  topicsByProduct = $derived(groupBy(this.topics, (t) => t.productId));
  resources = $derived(live(this.data.resources));
  resourcesById = $derived(byId(this.data.resources));
  /** Each parent's children. */
  children = $derived(childrenByParent(this.resources));
  /** Resources by the key of their address, to spot duplicates. */
  byKey = $derived(keyIndex(this.data.resources));
  settings = $derived<Settings>(this.data.settings.find((s) => s.id === 'settings' && !s.deleted) ?? DEFAULT_SETTINGS);
  inboxCount = $derived(this.resources.filter((r) => r.status === 'inbox').length);
  notes = $derived(live(this.data.notes).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
  notesById = $derived(byId(this.data.notes));
  /** Each resource's notes, newest change first. */
  notesByResource = $derived.by(() => {
    const out = new Map<string, Note[]>();
    for (const n of this.notes) for (const id of n.resourceIds) (out.get(id) ?? out.set(id, []).get(id)!).push(n);
    return out;
  });
  noteKinds = $derived(live(this.data.noteKinds).sort((a, b) => a.order - b.order || collator.compare(a.name, b.name)));
  noteKindsById = $derived(byId(this.data.noteKinds));
  tags = $derived(live(this.data.tags).sort((a, b) => a.order - b.order || collator.compare(a.name, b.name)));
  tagsById = $derived(byId(this.data.tags));
  tagGroups = $derived(live(this.data.tagGroups).sort((a, b) => a.order - b.order || collator.compare(a.name, b.name)));
  copiesByResource = $derived(groupBy(live(this.data.copies).sort((a, b) => (b.savedAt ?? b.createdAt).localeCompare(a.savedAt ?? a.createdAt)), (c) => c.resourceId));
  copiesById = $derived(byId(this.data.copies));
  checks = $derived(byId(this.data.checks));

  #listeners = new Set<Listener>();

  // Other open tabs share their changes here, so every tab's copy stays current.
  #channel: BroadcastChannel | null = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('resource-log-data') : null;

  constructor() {
    this.#channel?.addEventListener('message', (e: MessageEvent) => {
      const { name, records, local } = e.data as { name: CollectionName; records: BaseRecord[]; local: boolean };
      if (!this.loaded || !COLLECTION_NAMES.includes(name)) return;
      this.data = mergeCollections(this.data, { [name]: records });
      if (local) this.#emit();
    });
  }

  #broadcast(name: CollectionName, records: BaseRecord[], local: boolean) {
    try {
      this.#channel?.postMessage({ name, records, local });
    } catch {
      /* another tab catches up when it next loads */
    }
  }

  async load(): Promise<void> {
    this.data = await db.loadAll();
    // The starting products and note kinds, unless they're already here (or were changed or deleted).
    await this.applyRemote({ products: SEED_PRODUCTS, noteKinds: SEED_NOTE_KINDS });
    this.loaded = true;
    await this.carryOver();
  }

  /** Tags typed as words and the old notes box become tags and "My notes" notes (once, on any device). */
  async carryOver(): Promise<void> {
    const out = carryOver(this.data);
    await this.put('tags', out.tags);
    await this.put('notes', out.notes);
    await this.put('resources', out.resources);
  }

  /** Called after every local change (used to schedule sync). */
  onChange(fn: Listener): () => void {
    this.#listeners.add(fn);
    return () => this.#listeners.delete(fn);
  }

  #emit() {
    for (const fn of this.#listeners) fn();
  }

  /** Inserts or updates records, stamping updatedAt. */
  async put<K extends CollectionName>(name: K, records: Collections[K][number][]): Promise<void> {
    if (records.length === 0) return;
    const now = nowIso();
    // Snapshot: records may contain reactive proxies, which IndexedDB cannot store.
    const stamped = records.map((r) => ({ ...$state.snapshot(r), createdAt: r.createdAt || now, updatedAt: now }));
    const ids = new Set(stamped.map((r) => r.id));
    const next = [...(this.data[name] as BaseRecord[]).filter((r) => !ids.has(r.id)), ...stamped];
    this.data = { ...this.data, [name]: next };
    await db.saveRecords(name, stamped);
    this.#broadcast(name, stamped, true);
    this.#emit();
  }

  /** Soft-deletes records so the deletion syncs to other devices. */
  async remove<K extends CollectionName>(name: K, records: BaseRecord[]): Promise<void> {
    await this.put(name, records.map((r) => ({ ...r, deleted: true })) as Collections[K][number][]);
  }

  /**
   * Merges records from another copy (sync or backup). Only records newer than the local
   * ones are written. Does not trigger sync. Returns the number of changed records.
   */
  async applyRemote(remote: Partial<Collections>): Promise<number> {
    let count = 0;
    const changed: [CollectionName, BaseRecord[]][] = [];
    for (const name of COLLECTION_NAMES) {
      const incoming = (remote[name] ?? []) as BaseRecord[];
      if (!incoming.length) continue;
      const local = new Map((this.data[name] as BaseRecord[]).map((r) => [r.id, r]));
      const newer = incoming.filter((r) => {
        const mine = local.get(r.id);
        return !mine || r.updatedAt > mine.updatedAt;
      });
      if (newer.length) {
        changed.push([name, newer]);
        count += newer.length;
      }
    }
    if (count === 0) return 0;
    this.data = mergeCollections(this.data, remote);
    for (const [name, records] of changed) {
      await db.saveRecords(name, records);
      this.#broadcast(name, records, false);
    }
    if (this.loaded && (remote.resources ?? []).some((r) => r.tags?.length || r.notes?.trim())) await this.carryOver();
    return count;
  }

  // ---- queries -------------------------------------------------------

  product(id: string): Product | undefined {
    return this.productsById.get(id);
  }

  topicsOf(productId: string): Topic[] {
    return this.topicsByProduct.get(productId) ?? [];
  }

  /** A resource already in the library with the same address (another one than `exceptId`). */
  duplicateOf(url: string, exceptId?: string): Resource | undefined {
    const key = urlKey(url);
    const first = this.byKey.get(key);
    if (!first || first.id !== exceptId) return first;
    // The index keeps one resource per key; look for another.
    return this.resources.find((r) => r.id !== exceptId && urlKey(r.url) === key);
  }

  // ---- writes --------------------------------------------------------

  async saveResource(r: Resource): Promise<void> {
    await this.put('resources', [r]);
  }

  async saveResources(list: Resource[], topics: Topic[] = []): Promise<void> {
    await this.put('topics', topics);
    await this.put('resources', list);
  }

  async setStatus(r: Resource, status: Status): Promise<void> {
    await this.put('resources', [withStatus(r, status)]);
  }

  async toggleStar(r: Resource): Promise<void> {
    const { starred: _was, ...rest } = r;
    await this.put('resources', [r.starred ? rest : { ...rest, starred: true }]);
  }

  /** Deletes a resource; its children stay, on their own (or under its own parent). */
  async deleteResource(r: Resource): Promise<void> {
    const kids = this.childrenOf(r.id).map((c) => {
      const { parentId: _old, ...rest } = c;
      return r.parentId ? { ...rest, parentId: r.parentId } : rest;
    });
    await this.put('resources', kids);
    await this.remove('resources', [r]);
  }

  childrenOf(id: string): Resource[] {
    return this.children.get(id) ?? [];
  }

  /** Puts resources under a parent, or (parentId '') on their own. */
  async setParent(list: Resource[], parentId: string): Promise<void> {
    await this.put(
      'resources',
      list.map((r) => {
        const { parentId: _old, ...rest } = r;
        return parentId ? { ...rest, parentId } : rest;
      }),
    );
  }

  async saveProduct(p: Product): Promise<void> {
    await this.put('products', [p]);
  }

  async saveProducts(list: Product[]): Promise<void> {
    await this.put('products', list);
  }

  /**
   * Deletes a product with its topics. Its resources stay: those whose main product it was
   * go back to Inbox, unsorted.
   */
  async deleteProduct(p: Product): Promise<void> {
    const topicIds = new Set(this.topicsOf(p.id).map((t) => t.id));
    const touched: Resource[] = [];
    for (const r of this.resources) {
      if (r.productId !== p.id && !r.alsoProductIds?.includes(p.id)) continue;
      const also = (r.alsoProductIds ?? []).filter((id) => id !== p.id);
      const next: Resource = { ...r, alsoProductIds: also.length ? also : undefined };
      if (r.productId === p.id) {
        next.productId = '';
        next.topicIds = undefined;
        Object.assign(next, withStatus(next, 'inbox'));
      } else if (r.topicIds?.some((id) => topicIds.has(id))) {
        const left = r.topicIds.filter((id) => !topicIds.has(id));
        next.topicIds = left.length ? left : undefined;
      }
      touched.push(next);
    }
    await this.put('resources', touched);
    await this.remove('topics', this.topicsOf(p.id));
    await this.remove('products', [p]);
  }

  async saveTopics(list: Topic[]): Promise<void> {
    await this.put('topics', list);
  }

  /** Deletes a topic; its resources stay in the product. */
  async deleteTopic(t: Topic): Promise<void> {
    const touched = this.resources
      .filter((r) => r.topicIds?.includes(t.id))
      .map((r) => {
        const left = r.topicIds!.filter((id) => id !== t.id);
        return { ...r, topicIds: left.length ? left : undefined };
      });
    await this.put('resources', touched);
    await this.remove('topics', [t]);
  }

  // ---- notes -----------------------------------------------------------

  notesFor(resourceId: string): Note[] {
    return this.notesByResource.get(resourceId) ?? [];
  }

  async saveNote(n: Note): Promise<void> {
    await this.put('notes', [n]);
  }

  async deleteNote(n: Note): Promise<void> {
    await this.remove('notes', [n]);
  }

  async saveNoteKinds(list: NoteKind[]): Promise<void> {
    await this.put('noteKinds', list);
  }

  /** Deletes a kind; its notes become "My notes". */
  async deleteNoteKind(k: NoteKind): Promise<void> {
    await this.put('notes', this.notes.filter((n) => n.kindId === k.id).map((n) => ({ ...n, kindId: 'my-notes' })));
    await this.remove('noteKinds', [k]);
  }

  // ---- tags ------------------------------------------------------------

  async saveTags(list: Tag[]): Promise<void> {
    await this.put('tags', list);
  }

  /** Takes a tag off every resource and note that has it, or puts `into` there instead (merging). */
  async #retag(from: Tag, into?: Tag): Promise<void> {
    const swap = (ids: string[] | undefined) => {
      const left = (ids ?? []).filter((id) => id !== from.id);
      if (into && !left.includes(into.id)) left.push(into.id);
      return left.length ? left : undefined;
    };
    await this.put('resources', this.resources.filter((r) => r.tagIds?.includes(from.id)).map((r) => ({ ...r, tagIds: swap(r.tagIds) })));
    await this.put('notes', this.notes.filter((n) => n.tagIds?.includes(from.id)).map((n) => ({ ...n, tagIds: swap(n.tagIds) })));
  }

  async deleteTag(t: Tag): Promise<void> {
    await this.#retag(t);
    await this.remove('tags', [t]);
  }

  async mergeTag(from: Tag, into: Tag): Promise<void> {
    await this.#retag(from, into);
    await this.remove('tags', [from]);
  }

  async saveTagGroups(list: TagGroup[]): Promise<void> {
    await this.put('tagGroups', list);
  }

  /** Deletes a group; its tags stay, in no group. */
  async deleteTagGroup(g: TagGroup): Promise<void> {
    await this.put('tags', this.tags.filter((t) => t.groupId === g.id).map((t) => ({ ...t, groupId: '' })));
    await this.remove('tagGroups', [g]);
  }

  /** The link check's answer when the resource's link no longer works (for its current address). */
  brokenFor(r: Resource): LinkCheck | undefined {
    const c = this.checks.get(r.id);
    return c && !c.ok && c.url === r.url ? c : undefined;
  }

  // ---- saved copies ------------------------------------------------------

  copiesFor(resourceId: string): Copy[] {
    return this.copiesByResource.get(resourceId) ?? [];
  }

  /** Keeps a saved copy on this device; sync takes it to the data repo. */
  async addCopy(resourceId: string, file: Blob, meta: Pick<Copy, 'name' | 'type' | 'ext'> & Partial<Pick<Copy, 'savedAt' | 'pageUrl'>>): Promise<Copy> {
    const now = nowIso();
    const copy: Copy = { id: newId(), createdAt: now, updatedAt: now, resourceId, size: file.size, via: 'upload', ...meta };
    await db.putBlob(copy.id, file);
    await this.put('copies', [copy]);
    return copy;
  }

  async deleteCopy(c: Copy): Promise<void> {
    await this.remove('copies', [c]);
    await db.deleteBlob(c.id);
  }

  async saveSettings(patch: Partial<Settings>): Promise<void> {
    await this.put('settings', [{ ...this.settings, ...patch, id: 'settings' }]);
  }
}

export const store = new Store();
