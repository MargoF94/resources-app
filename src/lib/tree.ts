// Parents and children: a resource can be part of another one (the TRE video and its decks,
// recording and summaries). Lists show children folded under their parent.
import type { Resource } from './types';

/** Each parent's children (resources not deleted), in the order given. */
export function childrenByParent(resources: Resource[]): Map<string, Resource[]> {
  const out = new Map<string, Resource[]>();
  for (const r of resources) {
    if (r.deleted || !r.parentId) continue;
    const list = out.get(r.parentId);
    if (list) list.push(r);
    else out.set(r.parentId, [r]);
  }
  return out;
}

/** The resource's parent, its parent's parent…, nearest first (stopping at a loop). */
export function ancestorsOf(r: Resource, byId: Map<string, Resource>): Resource[] {
  const out: Resource[] = [];
  const seen = new Set([r.id]);
  let p = r.parentId ? byId.get(r.parentId) : undefined;
  while (p && !seen.has(p.id)) {
    out.push(p);
    seen.add(p.id);
    p = p.parentId ? byId.get(p.parentId) : undefined;
  }
  return out;
}

/** Whether `parent` can hold `child`: not itself, and not one of its own children or theirs. */
export function canBeParent(child: Resource, parent: Resource, byId: Map<string, Resource>): boolean {
  if (child.id === parent.id || parent.deleted) return false;
  return !ancestorsOf(parent, byId).some((a) => a.id === child.id);
}

/** Every resource under this one, at any depth. */
export function descendantsOf(id: string, children: Map<string, Resource[]>): Resource[] {
  const out: Resource[] = [];
  const seen = new Set([id]);
  const walk = (pid: string) => {
    for (const c of children.get(pid) ?? []) {
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      out.push(c);
      walk(c.id);
    }
  };
  walk(id);
  return out;
}

export interface TreeRow {
  r: Resource;
  /** Children in the list, folded under this row. */
  children: TreeRow[];
}

/**
 * A list (already filtered and sorted) as parents with their children under them: a resource
 * whose parent is also in the list goes under it; any other is a row of its own.
 */
export function buildTree(list: Resource[]): TreeRow[] {
  const inList = new Map(list.map((r) => [r.id, r]));
  const rows = new Map(list.map((r) => [r.id, { r, children: [] as TreeRow[] }]));
  const top: TreeRow[] = [];
  for (const r of list) {
    const row = rows.get(r.id)!;
    // Under its nearest ancestor that's in the list; never in a loop.
    const parent = r.parentId && inList.has(r.parentId) && !ancestorsOf(inList.get(r.parentId)!, inList).some((a) => a.id === r.id) ? rows.get(r.parentId) : undefined;
    if (parent) parent.children.push(row);
    else top.push(row);
  }
  return top;
}

/** How many of a parent's children (at any depth) are read or kept as reference, out of all. */
export function progressOf(id: string, children: Map<string, Resource[]>): { done: number; all: number } {
  const all = descendantsOf(id, children);
  return { done: all.filter((r) => r.status === 'read' || r.status === 'reference').length, all: all.length };
}
