// Adding a list of links to the library outside the app: used by scripts/add-links.ts, which
// Claude runs on a checkout of the data repo. The same rules as the app: duplicates are left
// out, products are found by name or guessed, topics are made when missing, and links that
// couldn't be opened or placed go to the Inbox.
import { cleanUrl, isWebUrl, urlKey } from './links';
import { mergeRecords } from './merge';
import { findProduct, guessProduct, SEED_PRODUCTS } from './products';
import { isStatus, keyIndex, makeResource, topicByName } from './resources';
import type { Collections, Resource, Status, Topic } from './types';

export interface LinkEntry {
  url: string;
  title?: string;
  /** The main product: its name, one of its other names, or its id. Guessed when left out. */
  product?: string;
  /** Other products it is about. */
  also?: string[];
  /** Topic names in the main product; new ones are made. */
  topics?: string[];
  tags?: string[];
  status?: Status;
  starred?: boolean;
  release?: string;
  summary?: string;
  notes?: string;
  /** Why the link couldn't be opened ("Needs Google sign-in"). */
  access?: string;
}

export interface AddReport {
  added: Resource[];
  skipped: { url: string; reason: string }[];
  madeTopics: Topic[];
  /** Product names that matched no product (those links went to the Inbox, unsorted). */
  unknownProducts: string[];
  /** Links whose product was guessed rather than given. */
  guessed: Resource[];
}

export function addLinks(c: Collections, entries: LinkEntry[], now = new Date()): { data: Collections; report: AddReport } {
  const products = mergeRecords(SEED_PRODUCTS, c.products);
  const topics = [...c.topics];
  const keys = keyIndex(c.resources);
  const report: AddReport = { added: [], skipped: [], madeTopics: [], unknownProducts: [], guessed: [] };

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
        tags: (entry.tags ?? []).map((t) => t.trim()).filter(Boolean),
        status: isStatus(entry.status) ? entry.status : undefined,
        starred: entry.starred,
        release: entry.release,
        summary: entry.summary,
        notes: entry.notes,
        access: entry.access,
        addedVia: 'claude',
      },
      now,
    );
    keys.set(urlKey(url), r);
    report.added.push(r);
    if (guessed) report.guessed.push(r);
  }

  return {
    data: { ...c, products, topics, resources: [...c.resources, ...report.added] },
    report,
  };
}
