// Adding a list of links to the library outside the app: used by scripts/add-links.ts, which
// Claude runs on a checkout of the data repo. The same rules as the app: duplicates are left
// out, products are found by name or guessed, topics are made when missing, and links that
// couldn't be opened or placed go to the Inbox.
import { cleanUrl, isWebUrl, urlKey } from './links';
import { mergeRecords } from './merge';
import { makeNote, SEED_NOTE_KINDS, tagIdFor } from './notes';
import { findProduct, guessProduct, SEED_PRODUCTS } from './products';
import { isStatus, keyIndex, makeResource, topicByName } from './resources';
import type { Collections, Note, Resource, Status, Tag, Topic } from './types';
import { normalize } from './util';

export interface LinkEntry {
  url: string;
  title?: string;
  /** The main product: its name, one of its other names, or its id. Guessed when left out. */
  product?: string;
  /** Other products it is about. */
  also?: string[];
  /** Topic names in the main product; new ones are made. */
  topics?: string[];
  /** Tag names; new ones are made (grey, in no group). */
  tags?: string[];
  status?: Status;
  starred?: boolean;
  release?: string;
  summary?: string;
  /** Markdown: becomes a "My notes" note. */
  notes?: string;
  /** Markdown: becomes an "AI summary" note. */
  aiSummary?: string;
  /** Why the link couldn't be opened ("Needs Google sign-in"). */
  access?: string;
  /** The main resource this one is related to: its address (in the library or earlier in the list), its title, or its id. */
  main?: string;
  /** The same as `main`. */
  parent?: string;
}

export interface AddReport {
  added: Resource[];
  skipped: { url: string; reason: string }[];
  madeTopics: Topic[];
  madeTags: Tag[];
  notes: Note[];
  /** Product names that matched no product (those links went to the Inbox, unsorted). */
  unknownProducts: string[];
  /** Parents that matched no resource (those links were added on their own). */
  unknownParents: string[];
  /** Links whose product was guessed rather than given. */
  guessed: Resource[];
}

export function addLinks(c: Collections, entries: LinkEntry[], now = new Date()): { data: Collections; report: AddReport } {
  const products = mergeRecords(SEED_PRODUCTS, c.products);
  const topics = [...c.topics];
  const keys = keyIndex(c.resources);
  const tags = [...c.tags];
  const report: AddReport = { added: [], skipped: [], madeTopics: [], madeTags: [], notes: [], unknownProducts: [], unknownParents: [], guessed: [] };
  const findParent = (ref: string): Resource | undefined => {
    const live = [...c.resources.filter((r) => !r.deleted), ...report.added];
    const url = cleanUrl(ref);
    return (
      live.find((r) => r.id === ref) ??
      (isWebUrl(url) ? keys.get(urlKey(url)) : undefined) ??
      live.find((r) => r.title && normalize(r.title) === normalize(ref))
    );
  };
  const tagFor = (name: string): string => {
    const found = tags.find((t) => !t.deleted && normalize(t.name) === normalize(name));
    if (found) return found.id;
    const iso = now.toISOString();
    const t: Tag = { id: tagIdFor(name), createdAt: iso, updatedAt: iso, name: name.trim(), color: 'grey', groupId: '', order: tags.length };
    tags.push(t);
    report.madeTags.push(t);
    return t.id;
  };

  for (const entry of entries) {
    const url = cleanUrl(entry.url ?? '');
    if (!isWebUrl(url)) {
      report.skipped.push({ url: entry.url, reason: 'not a web address' });
      continue;
    }
    const dup = keys.get(urlKey(url));
    if (dup) {
      report.skipped.push({ url, reason: `already in the library as “${dup.title || dup.url}”` });
      continue;
    }

    let productId = '';
    let guessed = false;
    if (entry.product?.trim()) {
      const p = findProduct(products, entry.product);
      if (p) productId = p.id;
      else if (!report.unknownProducts.includes(entry.product)) report.unknownProducts.push(entry.product);
    } else {
      productId = guessProduct(products, { url, title: entry.title, text: entry.summary });
      guessed = !!productId;
    }

    const topicIds: string[] = [];
    if (productId) {
      for (const name of entry.topics ?? []) {
        if (!name.trim()) continue;
        const { topic, isNew } = topicByName(topics, productId, name, now);
        if (isNew) {
          topics.push(topic);
          report.madeTopics.push(topic);
        }
        if (!topicIds.includes(topic.id)) topicIds.push(topic.id);
      }
    }
    const also = (entry.also ?? []).map((n) => findProduct(products, n)?.id).filter((id): id is string => !!id && id !== productId);

    const r = makeResource(
      {
        url,
        title: entry.title,
        productId,
        alsoProductIds: also,
        topicIds,
        tagIds: [...new Set((entry.tags ?? []).map((t) => t.trim()).filter(Boolean).map(tagFor))],
        status: isStatus(entry.status) ? entry.status : undefined,
        starred: entry.starred,
        release: entry.release,
        summary: entry.summary,
        access: entry.access,
        addedVia: 'claude',
      },
      now,
    );
    const mainRef = (entry.main ?? entry.parent)?.trim();
    if (mainRef) {
      const p = findParent(mainRef);
      if (p) r.parentId = p.id;
      else if (!report.unknownParents.includes(mainRef)) report.unknownParents.push(mainRef);
    }
    keys.set(urlKey(url), r);
    report.added.push(r);
    if (entry.aiSummary?.trim()) report.notes.push(makeNote({ kindId: 'ai-summary', body: entry.aiSummary.trim(), resourceIds: [r.id] }, now));
    if (entry.notes?.trim()) report.notes.push(makeNote({ kindId: 'my-notes', body: entry.notes.trim(), resourceIds: [r.id] }, now));
    if (guessed) report.guessed.push(r);
  }

  return {
    data: { ...c, products, noteKinds: mergeRecords(SEED_NOTE_KINDS, c.noteKinds), topics, tags, notes: [...c.notes, ...report.notes], resources: [...c.resources, ...report.added] },
    report,
  };
}
