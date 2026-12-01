// Markdown notes and their kinds; tags and tag groups; and carrying over what stage 1 kept as
// plain words (tags) and a plain notes box. Nothing here touches the browser.
import { SEED_TIME } from './products';
import type { Collections, Note, NoteKind, Resource, Tag, TagGroup } from './types';
import { collator, newId, normalize } from './util';

const kind = (order: number, id: string, name: string): NoteKind => ({ id, createdAt: SEED_TIME, updatedAt: SEED_TIME, name, order });

/** The kinds you start with; fixed ids, so every device adds the same ones. */
export const SEED_NOTE_KINDS: NoteKind[] = [kind(0, 'ai-summary', 'AI summary'), kind(1, 'my-notes', 'My notes'), kind(2, 'key-points', 'Key points')];

/** The note's title, or its first line without Markdown marks. */
export function noteTitle(n: Pick<Note, 'title' | 'body'>): string {
  if (n.title.trim()) return n.title.trim();
  const line = n.body.split('\n').find((l) => l.trim()) ?? '';
  const plain = line
    .replace(/^\s*(#{1,6}\s+|[-*+]\s+|>\s*|\d+[.)]\s+)/, '')
    .replace(/[*_`~]/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .trim();
  return plain.length > 90 ? plain.slice(0, 87) + '…' : plain || 'Untitled note';
}

export function makeNote(input: { kindId: string; title?: string; body?: string; resourceIds?: string[]; tagIds?: string[] }, now = new Date()): Note {
  const iso = now.toISOString();
  const n: Note = { id: newId(), createdAt: iso, updatedAt: iso, kindId: input.kindId, title: (input.title ?? '').trim(), body: input.body ?? '', resourceIds: [...new Set(input.resourceIds ?? [])] };
  if (input.tagIds?.length) n.tagIds = [...new Set(input.tagIds)];
  return n;
}

/** A tag's id made from its name, so two devices carrying over the same word make one tag. */
export function tagIdFor(name: string): string {
  return 'tag-' + (normalize(name).replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'x');
}

/** Tags by group, in the groups' order, then the tags in no group ("Other tags"). */
export function groupTags(tags: Tag[], groups: TagGroup[]): { group: TagGroup | null; tags: Tag[] }[] {
  const live = tags.filter((t) => !t.deleted);
  const byOrder = (a: Tag, b: Tag) => a.order - b.order || collator.compare(a.name, b.name);
  const ids = new Set(groups.filter((g) => !g.deleted).map((g) => g.id));
  const out = groups
    .filter((g) => !g.deleted)
    .sort((a, b) => a.order - b.order || collator.compare(a.name, b.name))
    .map((group) => ({ group: group as TagGroup | null, tags: live.filter((t) => t.groupId === group.id).sort(byOrder) }));
  const loose = live.filter((t) => !t.groupId || !ids.has(t.groupId)).sort(byOrder);
  if (loose.length) out.push({ group: null, tags: loose });
  return out;
}

/** Whether a resource has the chosen tags: all of them, or any one. */
export function hasTags(tagIds: string[] | undefined, wanted: string[], mode: 'all' | 'any'): boolean {
  if (!wanted.length) return true;
  const mine = new Set(tagIds ?? []);
  return mode === 'all' ? wanted.every((t) => mine.has(t)) : wanted.some((t) => mine.has(t));
}

/**
 * What stage 1 kept as words becomes records: each tag word a Tag (one per name, any letter
 * case), each notes box a "My notes" note. Returns only what must be written.
 */
export function carryOver(c: Pick<Collections, 'resources' | 'tags' | 'notes'>, now = new Date()): { resources: Resource[]; tags: Tag[]; notes: Note[] } {
  const iso = now.toISOString();
  const tags = new Map(c.tags.map((t) => [t.id, t]));
  const newTags: Tag[] = [];
  const notes = new Set(c.notes.map((n) => n.id));
  const out = { resources: [] as Resource[], tags: newTags, notes: [] as Note[] };
  for (const r of c.resources) {
    if (r.deleted || (!r.tags?.length && !r.notes?.trim())) continue;
    const next: Resource = { ...r };
    if (r.tags?.length) {
      const ids = [...(r.tagIds ?? [])];
      for (const word of r.tags) {
        const id = tagIdFor(word);
        let t = tags.get(id);
        if (!t) {
          t = { id, createdAt: iso, updatedAt: iso, name: word.trim(), color: 'grey', groupId: '', order: tags.size };
          tags.set(id, t);
          newTags.push(t);
        }
        if (!ids.includes(id)) ids.push(id);
      }
      next.tagIds = ids;
    }
    delete next.tags;
    if (r.notes?.trim()) {
      const id = `note-${r.id}`;
      if (!notes.has(id)) out.notes.push({ id, createdAt: iso, updatedAt: iso, kindId: 'my-notes', title: '', body: r.notes, resourceIds: [r.id] });
    }
    delete next.notes;
    out.resources.push(next);
  }
  return out;
}
