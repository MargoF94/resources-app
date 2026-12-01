<script lang="ts">
  import Icon from '../components/Icon.svelte';
  import PageHead from '../components/PageHead.svelte';
  import { groupTags } from '../lib/notes';
  import { store } from '../lib/store.svelte';
  import { toasts } from '../lib/toast.svelte';
  import { TAG_COLORS, type Tag, type TagColor, type TagGroup } from '../lib/types';
  import { newId, normalize, nowIso, plural } from '../lib/util';

  // Your tags in groups you name: rename, recolour, move between groups, merge, delete.
  const groups = $derived(groupTags(store.tags, store.tagGroups));
  const counts = $derived.by(() => {
    const out = new Map<string, number>();
    for (const r of store.resources) for (const id of r.tagIds ?? []) out.set(id, (out.get(id) ?? 0) + 1);
    for (const n of store.notes) for (const id of n.tagIds ?? []) out.set(id, (out.get(id) ?? 0) + 1);
    return out;
  });

  let editing = $state<string | null>(null);
  let newGroup = $state('');
  let newTag = $state<Record<string, string>>({});

  async function addGroup() {
    const n = newGroup.trim();
    if (!n) return;
    if (store.tagGroups.some((g) => normalize(g.name) === normalize(n))) return void toasts.show(`There is already a group called “${n}”.`, 'error');
    const now = nowIso();
    newGroup = '';
    await store.saveTagGroups([{ id: newId(), createdAt: now, updatedAt: now, name: n, order: store.tagGroups.length }]);
  }

  async function addTag(groupId: string) {
    const n = (newTag[groupId] ?? '').trim();
    if (!n) return;
    if (store.tags.some((t) => normalize(t.name) === normalize(n))) return void toasts.show(`There is already a tag called “${n}”.`, 'error');
    const now = nowIso();
    newTag = { ...newTag, [groupId]: '' };
    await store.saveTags([{ id: newId(), createdAt: now, updatedAt: now, name: n, color: 'grey', groupId, order: store.tags.length }]);
  }

  async function update(t: Tag, patch: Partial<Tag>) {
    if (patch.name !== undefined) {
      patch.name = patch.name.trim();
      if (!patch.name || patch.name === t.name) return;
      if (store.tags.some((x) => x.id !== t.id && normalize(x.name) === normalize(patch.name!))) return void toasts.show(`There is already a tag called “${patch.name}”. Use Merge to join them.`, 'error');
    }
    await store.saveTags([{ ...t, ...patch }]);
  }

  async function merge(t: Tag, intoId: string) {
    const into = store.tagsById.get(intoId);
    if (!into || !confirm(`Merge “${t.name}” into “${into.name}”? Everything tagged “${t.name}” gets “${into.name}” instead.`)) return;
    await store.mergeTag(t, into);
    editing = null;
  }

  async function remove(t: Tag) {
    const n = counts.get(t.id) ?? 0;
    if (!confirm(`Delete the tag “${t.name}”?${n ? ` It comes off ${plural(n, 'resource or note', 'resources and notes')}.` : ''}`)) return;
    await store.deleteTag(t);
  }

  async function renameGroup(g: TagGroup, name: string) {
    if (name.trim() && name.trim() !== g.name) await store.saveTagGroups([{ ...g, name: name.trim() }]);
  }

  async function removeGroup(g: TagGroup) {
    if (confirm(`Delete the group “${g.name}”? Its tags stay, under Other tags.`)) await store.deleteTagGroup(g);
  }
</script>

<PageHead title="Tags" sub="{plural(store.tags.length, 'tag')} in {plural(store.tagGroups.length, 'group')}" />

<div class="stack">
  {#each groups as g (g.group?.id ?? '')}
    {@const gid = g.group?.id ?? ''}
    <section class="card stack">
      <div class="row between ghead">
        {#if g.group}
          <input class="gname" value={g.group.name} aria-label="Group name" onchange={(e) => renameGroup(g.group!, e.currentTarget.value)} />
          <button type="button" class="btn ghost icon" aria-label="Delete the group {g.group.name}" onclick={() => removeGroup(g.group!)}><Icon name="trash" size={16} /></button>
        {:else}
          <h2 class="m0">Other tags</h2>
        {/if}
      </div>

      <ul class="list">
        {#each g.tags as t (t.id)}
          <li class="trow">
            <div class="row line">
              <span class="dot" style:--tc="var(--tag-{t.color})" aria-hidden="true"></span>
              <input class="tname" value={t.name} aria-label="Tag name" onchange={(e) => update(t, { name: e.currentTarget.value })} />
              <a class="small count" href="#/library?tags={t.id}">{counts.get(t.id) ?? 0}</a>
              <button type="button" class="btn ghost icon" aria-expanded={editing === t.id} aria-label="More for {t.name}" onclick={() => (editing = editing === t.id ? null : t.id)}><Icon name={editing === t.id ? 'up' : 'down'} size={16} /></button>
            </div>
            {#if editing === t.id}
              <div class="more stack">
                <div class="colors" role="group" aria-label="Colour">
                  {#each TAG_COLORS as c (c)}
                    <button type="button" class="swatch" class:on={t.color === c} style:--tc="var(--tag-{c})" aria-label={c} aria-pressed={t.color === c} onclick={() => update(t, { color: c as TagColor })}></button>
                  {/each}
                </div>
                <div class="grid-2">
                  <label class="field">
                    <span>Group</span>
                    <select value={t.groupId} onchange={(e) => update(t, { groupId: e.currentTarget.value })}>
                      <option value="">No group</option>
                      {#each store.tagGroups as gr (gr.id)}<option value={gr.id}>{gr.name}</option>{/each}
                    </select>
                  </label>
                  <label class="field">
                    <span>Merge into</span>
                    <select value="" onchange={(e) => merge(t, e.currentTarget.value)}>
                      <option value="">Choose a tag…</option>
                      {#each store.tags.filter((x) => x.id !== t.id) as x (x.id)}<option value={x.id}>{x.name}</option>{/each}
                    </select>
                  </label>
                </div>
                <div><button type="button" class="btn small danger" onclick={() => remove(t)}><Icon name="trash" size={16} />Delete tag</button></div>
              </div>
            {/if}
          </li>
        {/each}
      </ul>

      <div class="row add">
        <input value={newTag[gid] ?? ''} oninput={(e) => (newTag = { ...newTag, [gid]: e.currentTarget.value })} placeholder="New tag" aria-label="New tag" onkeydown={(e) => e.key === 'Enter' && addTag(gid)} />
        <button type="button" class="btn" disabled={!(newTag[gid] ?? '').trim()} onclick={() => addTag(gid)}>Add tag</button>
      </div>
    </section>
  {/each}

  <section class="card stack">
    <h2 class="m0">New group</h2>
    <div class="row add">
      <input bind:value={newGroup} placeholder="e.g. Certification, Client, Level" aria-label="New group" onkeydown={(e) => e.key === 'Enter' && addGroup()} />
      <button type="button" class="btn" disabled={!newGroup.trim()} onclick={addGroup}>Add group</button>
    </div>
  </section>
</div>

<style>
  .ghead {
    flex-wrap: nowrap;
  }

  .gname {
    font-weight: 700;
    font-size: 1.05rem;
    border-color: transparent;
    background: transparent;
    padding-left: 0;
  }

  .gname:hover,
  .gname:focus {
    border-color: var(--border);
    padding-left: 0.7em;
  }

  .trow {
    padding: 4px 0;
  }

  .line {
    flex-wrap: nowrap;
    gap: 0.6rem;
  }

  .dot {
    width: 0.8em;
    height: 0.8em;
    border-radius: 50%;
    background: var(--tc);
    flex: none;
  }

  .tname {
    min-height: 38px;
    border-color: transparent;
    background: transparent;
  }

  .tname:hover,
  .tname:focus {
    border-color: var(--border);
  }

  .count {
    min-width: 2em;
    text-align: right;
  }

  .more {
    padding: 0.6rem 0 0.4rem 1.4rem;
    gap: 0.75rem;
  }

  .colors {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .swatch {
    width: 30px;
    height: 30px;
    border-radius: 50%;
    border: 2px solid transparent;
    background: var(--tc);
    box-shadow: inset 0 0 0 2px var(--surface);
  }

  .swatch.on {
    border-color: var(--text);
  }

  .add {
    flex-wrap: nowrap;
  }

  .btn.icon {
    width: 34px;
    min-height: 34px;
    color: var(--text-2);
  }
</style>
