<script lang="ts">
  import { untrack } from 'svelte';
  import Icon from '../components/Icon.svelte';
  import Markdown from '../components/Markdown.svelte';
  import PageHead from '../components/PageHead.svelte';
  import TagPicker from '../components/TagPicker.svelte';
  import { displayTitle } from '../lib/links';
  import { makeNote } from '../lib/notes';
  import { productShort } from '../lib/products';
  import { router } from '../lib/router.svelte';
  import { store } from '../lib/store.svelte';
  import { toasts } from '../lib/toast.svelte';
  import { normalize, plural } from '../lib/util';

  // Writing a note: its kind, title and Markdown text; the resources it's on; its tags.
  // New notes can arrive with ?resource=… (started from a resource) and ?kind=….
  let { id }: { id?: string } = $props();

  const existing = untrack(() => (id ? store.notesById.get(id) : undefined));
  const query = router.route.query;
  let kindId = $state(existing?.kindId ?? query.get('kind') ?? 'my-notes');
  let title = $state(existing?.title ?? '');
  let body = $state(existing?.body ?? '');
  let resourceIds = $state<string[]>(existing?.resourceIds ?? (query.get('resource') ? [query.get('resource')!] : []));
  let tagIds = $state<string[]>(existing?.tagIds ?? []);
  let preview = $state(false);
  let find = $state('');

  const linked = $derived(resourceIds.map((rid) => store.resourcesById.get(rid)).filter((r) => !!r));
  const found = $derived.by(() => {
    const words = normalize(find).split(' ').filter(Boolean);
    if (!words.length) return [];
    return store.resources
      .filter((r) => !resourceIds.includes(r.id))
      .filter((r) => {
        const text = normalize(`${r.title} ${r.url} ${store.product(r.productId)?.name ?? ''} ${productShort(store.product(r.productId) ?? { name: '' })}`);
        return words.every((w) => text.includes(w));
      })
      .slice(0, 8);
  });

  async function save(e: Event) {
    e.preventDefault();
    if (!body.trim() && !title.trim()) return void toasts.show('Write something first.', 'error');
    const fields = { kindId, title: title.trim(), body, resourceIds, ...(tagIds.length ? { tagIds } : {}) };
    const note = existing ? { ...existing, ...fields } : makeNote(fields);
    if (existing && !tagIds.length) delete note.tagIds;
    await store.saveNote(note);
    toasts.show(existing ? 'Note saved.' : 'Note added.');
    router.back(resourceIds.length === 1 ? `/r/${resourceIds[0]}` : '/notes');
  }

  async function remove() {
    if (!existing || !confirm('Delete this note? It is removed from every resource it is on.')) return;
    await store.deleteNote(existing);
    router.back('/notes');
  }
</script>

<PageHead title={existing ? 'Edit note' : 'New note'} back="#/notes" backLabel="Notes" />

{#if id && !existing}
  <div class="card empty">This note was deleted. <a href="#/notes">Go to notes</a></div>
{:else}
  <form class="stack" onsubmit={save}>
    <section class="card stack">
      <div class="field">
        <span>Kind</span>
        <div class="segs" role="group" aria-label="Kind">
          {#each store.noteKinds as k (k.id)}
            <button type="button" class:on={kindId === k.id} aria-pressed={kindId === k.id} onclick={() => (kindId = k.id)}>{k.name}</button>
          {/each}
        </div>
      </div>
      <label class="field"><span>Title (optional)</span><input bind:value={title} placeholder="Leave empty to use the first line" /></label>
      <div class="field">
        <div class="row between">
          <span class="label">Text</span>
          <div class="segs mini" role="group" aria-label="Show">
            <button type="button" class:on={!preview} onclick={() => (preview = false)}>Write</button>
            <button type="button" class:on={preview} onclick={() => (preview = true)}>Preview</button>
          </div>
        </div>
        {#if preview}
          <div class="preview">{#if body.trim()}<Markdown text={body} />{:else}<span class="muted">Nothing to show yet.</span>{/if}</div>
        {:else}
          <textarea bind:value={body} rows="12" class="mono" placeholder={'Markdown works here:\n## Heading\n- a list item\n**bold**, *italic*, `code`, [a link](https://…)'}></textarea>
        {/if}
        <span class="small muted">Markdown: <code>## heading</code>, <code>- list</code>, <code>**bold**</code>, <code>[link](address)</code>, tables and code blocks.</span>
      </div>
    </section>

    <section class="card stack">
      <h2 class="m0">On {plural(linked.length, 'resource')}</h2>
      {#if linked.length}
        <ul class="list">
          {#each linked as r (r.id)}
            {@const p = store.product(r.productId)}
            <li class="lrow">
              {#if p}<span class="prod">{productShort(p)}</span>{/if}
              <a href="#/r/{r.id}">{displayTitle(r)}</a>
              <button type="button" class="btn ghost icon" aria-label="Take the note off {displayTitle(r)}" onclick={() => (resourceIds = resourceIds.filter((x) => x !== r.id))}><Icon name="close" size={16} /></button>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="small muted m0">Not on any resource yet: it's kept on the Notes page.</p>
      {/if}
      <label class="field">
        <span>Add a resource</span>
        <input type="search" bind:value={find} placeholder="Search titles, addresses, products" />
      </label>
      {#if found.length}
        <ul class="list found">
          {#each found as r (r.id)}
            {@const p = store.product(r.productId)}
            <li>
              <button type="button" class="pickr" onclick={() => ((resourceIds = [...resourceIds, r.id]), (find = ''))}>
                <Icon name="plus" size={16} />{#if p}<span class="prod">{productShort(p)}</span>{/if}<span>{displayTitle(r)}</span>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    </section>

    <section class="card stack">
      <h2 class="m0">Tags</h2>
      <TagPicker bind:selected={tagIds} />
    </section>

    <div class="row">
      <button class="btn primary">{existing ? 'Save note' : 'Add note'}</button>
      <button type="button" class="btn ghost" onclick={() => router.back('/notes')}>Cancel</button>
      {#if existing}<button type="button" class="btn danger" onclick={remove}><Icon name="trash" size={18} />Delete</button>{/if}
    </div>
  </form>
{/if}

<style>
  .mono {
    font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
    font-size: 0.9rem;
    line-height: 1.5;
  }

  .preview {
    min-height: 12em;
    padding: 0.7em 0.9em;
    border: 1px dashed var(--border);
    border-radius: var(--radius-sm);
  }

  .segs.mini {
    padding: 3px;
  }

  .segs.mini button {
    min-height: 30px;
    font-size: 0.82rem;
  }

  .lrow {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 0;
  }

  .lrow a {
    flex: 1;
    min-width: 0;
    color: var(--text);
    text-decoration: none;
    overflow-wrap: anywhere;
  }

  .prod {
    flex: none;
    padding: 0.05em 0.45em;
    border-radius: 4px;
    background: var(--accent-soft);
    color: var(--accent);
    font-size: 0.7rem;
    font-weight: 700;
  }

  .pickr {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 4px;
    border: 0;
    background: none;
    color: var(--text);
    text-align: left;
    font: inherit;
  }

  .pickr:hover {
    background: var(--surface-2);
  }

  .btn.icon {
    width: 34px;
    min-height: 34px;
    color: var(--text-2);
  }
</style>
