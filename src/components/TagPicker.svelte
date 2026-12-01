<script lang="ts">
  import { groupTags } from '../lib/notes';
  import { store } from '../lib/store.svelte';
  import type { Tag } from '../lib/types';
  import { newId, normalize, nowIso } from '../lib/util';

  // Tags by group, tap to put on or take off; a new one can be made here.
  let { selected = $bindable([]) }: { selected: string[] } = $props();

  const groups = $derived(groupTags(store.tags, store.tagGroups));
  let name = $state('');
  let groupId = $state('');

  function toggle(id: string) {
    selected = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
  }

  async function add() {
    const n = name.trim().replace(/\s+/g, ' ');
    if (!n) return;
    // Cleared first: anything typed while the tag is being saved stays in the box.
    name = '';
    const found = store.tags.find((t) => normalize(t.name) === normalize(n));
    if (found) {
      if (!selected.includes(found.id)) selected = [...selected, found.id];
    } else {
      const now = nowIso();
      const t: Tag = { id: newId(), createdAt: now, updatedAt: now, name: n, color: 'grey', groupId, order: store.tags.length };
      await store.saveTags([t]);
      selected = [...selected, t.id];
    }
  }
</script>

<div class="picker">
  {#each groups as g (g.group?.id ?? '')}
    <div class="grp">
      <span class="gname">{g.group?.name ?? 'Other tags'}</span>
      <div class="chips">
        {#each g.tags as t (t.id)}
          <button type="button" class="pick" class:on={selected.includes(t.id)} aria-pressed={selected.includes(t.id)} style:--tc="var(--tag-{t.color})" onclick={() => toggle(t.id)}>
            <span class="dot" aria-hidden="true"></span>{t.name}
          </button>
        {/each}
      </div>
    </div>
  {/each}
  <div class="row new">
    <input bind:value={name} placeholder="New tag" aria-label="New tag" onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), add())} />
    <select bind:value={groupId} aria-label="Group">
      <option value="">No group</option>
      {#each store.tagGroups as g (g.id)}<option value={g.id}>{g.name}</option>{/each}
    </select>
    <button type="button" class="btn" disabled={!name.trim()} onclick={add}>Add tag</button>
  </div>
</div>

<style>
  .picker {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }

  .gname {
    display: block;
    font-size: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--text-2);
    margin-bottom: 0.25rem;
  }

  .pick {
    display: inline-flex;
    align-items: center;
    gap: 0.4em;
    padding: 0.2em 0.75em;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text-2);
    font: inherit;
    font-size: 0.85rem;
    cursor: pointer;
  }

  .pick.on {
    border-color: var(--tc);
    background: color-mix(in srgb, var(--tc) 15%, var(--surface));
    color: var(--text);
    font-weight: 600;
  }

  .dot {
    width: 0.6em;
    height: 0.6em;
    border-radius: 50%;
    background: var(--tc);
  }

  .new input {
    flex: 1 1 12rem;
  }

  .new select {
    flex: 1 1 8rem;
    width: auto;
  }
</style>
