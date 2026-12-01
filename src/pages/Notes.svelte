<script lang="ts">
  import Icon from '../components/Icon.svelte';
  import NoteCard from '../components/NoteCard.svelte';
  import PageHead from '../components/PageHead.svelte';
  import { noteTitle } from '../lib/notes';
  import { router } from '../lib/router.svelte';
  import { productIdsOf } from '../lib/resources';
  import { store } from '../lib/store.svelte';
  import type { NoteKind } from '../lib/types';
  import { newId, normalize, nowIso, plural } from '../lib/util';

  // Every note, newest change first: search, and narrow by kind, product or tag.
  const query = $derived(router.route.query);
  const kind = $derived(query.get('kind') ?? '');
  const product = $derived(query.get('product') ?? '');
  const tag = $derived(query.get('tag') ?? '');
  let q = $state('');

  const results = $derived.by(() => {
    const words = normalize(q).split(' ').filter(Boolean);
    return store.notes.filter((n) => {
      if (kind && n.kindId !== kind) return false;
      if (tag && !n.tagIds?.includes(tag)) return false;
      if (product && !n.resourceIds.some((id) => { const r = store.resourcesById.get(id); return r && productIdsOf(r).includes(product); })) return false;
      if (!words.length) return true;
      const text = normalize([noteTitle(n), n.body, ...n.resourceIds.map((id) => store.resourcesById.get(id)?.title ?? '')].join(' '));
      return words.every((w) => text.includes(w));
    });
  });

  const counts = $derived.by(() => {
    const out = new Map<string, number>();
    for (const n of store.notes) out.set(n.kindId, (out.get(n.kindId) ?? 0) + 1);
    return out;
  });

  // Kinds: rename, add, delete (their notes become "My notes").
  let newKind = $state('');
  async function addKind() {
    const n = newKind.trim();
    if (!n || store.noteKinds.some((k) => normalize(k.name) === normalize(n))) return;
    const now = nowIso();
    newKind = '';
    await store.saveNoteKinds([{ id: newId(), createdAt: now, updatedAt: now, name: n, order: store.noteKinds.length }]);
  }
  async function renameKind(k: NoteKind, name: string) {
    if (name.trim() && name.trim() !== k.name) await store.saveNoteKinds([{ ...k, name: name.trim() }]);
  }
  async function deleteKind(k: NoteKind) {
    const n = counts.get(k.id) ?? 0;
    if (confirm(`Delete the kind “${k.name}”?${n ? ` Its ${plural(n, 'note')} become “My notes”.` : ''}`)) await store.deleteNoteKind(k);
  }
</script>

<PageHead title="Notes" sub={plural(results.length, 'note')}>
  {#snippet actions()}
    <a class="btn small primary" href="#/notes/new"><Icon name="plus" size={16} />New note</a>
  {/snippet}
</PageHead>

<div class="stack">
  <div class="card stack filters">
    <label class="field"><span>Search</span><input type="search" bind:value={q} placeholder="Words in notes and their resources" /></label>
    <div class="chips" role="group" aria-label="Kind">
      <button type="button" class="chip" class:accent={!kind} onclick={() => router.setQuery({ kind: undefined })}>All {store.notes.length}</button>
      {#each store.noteKinds as k (k.id)}
        <button type="button" class="chip" class:accent={kind === k.id} onclick={() => router.setQuery({ kind: k.id })}>{k.name} {counts.get(k.id) ?? 0}</button>
      {/each}
    </div>
    <div class="grid-2">
      <label class="field">
        <span>Product</span>
        <select value={product} onchange={(e) => router.setQuery({ product: e.currentTarget.value || undefined })}>
          <option value="">All products</option>
          {#each store.products as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
        </select>
      </label>
      <label class="field">
        <span>Tag</span>
        <select value={tag} onchange={(e) => router.setQuery({ tag: e.currentTarget.value || undefined })}>
          <option value="">Any tag</option>
          {#each store.tags as t (t.id)}<option value={t.id}>{t.name}</option>{/each}
        </select>
      </label>
    </div>
    <details>
      <summary class="small">Kinds of notes</summary>
      <ul class="list kinds">
        {#each store.noteKinds as k (k.id)}
          <li class="row">
            <input value={k.name} aria-label="Kind name" onchange={(e) => renameKind(k, e.currentTarget.value)} />
            <span class="small muted">{plural(counts.get(k.id) ?? 0, 'note')}</span>
            {#if k.id !== 'my-notes'}<button type="button" class="btn ghost icon" aria-label="Delete {k.name}" onclick={() => deleteKind(k)}><Icon name="trash" size={16} /></button>{/if}
          </li>
        {/each}
      </ul>
      <div class="row add">
        <input bind:value={newKind} placeholder="New kind, e.g. Questions" aria-label="New kind" />
        <button type="button" class="btn" disabled={!newKind.trim()} onclick={addKind}>Add kind</button>
      </div>
    </details>
  </div>

  {#each results as n (n.id)}
    <NoteCard note={n} />
  {:else}
    <div class="card empty stack">
      <p class="m0"><strong>{store.notes.length ? 'No notes match.' : 'No notes yet.'}</strong></p>
      <p class="m0 small">Write a note on any resource (an AI summary, your own notes, key points), or start one here and link it to several resources.</p>
    </div>
  {/each}
</div>

<style>
  .filters {
    gap: 0.75rem;
  }

  .chips button {
    border: 0;
    cursor: pointer;
    font: inherit;
    font-size: 0.85rem;
  }

  .kinds {
    margin: 0.6rem 0;
  }

  .kinds li {
    flex-wrap: nowrap;
    padding: 4px 0;
  }

  .kinds input {
    min-height: 38px;
  }

  .kinds .small {
    white-space: nowrap;
  }

  .add {
    flex-wrap: nowrap;
  }

  .btn.icon {
    width: 34px;
    min-height: 34px;
  }
</style>
