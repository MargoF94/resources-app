<script lang="ts">
  import { displayTitle } from '../lib/links';
  import { noteTitle } from '../lib/notes';
  import { productShort } from '../lib/products';
  import { store } from '../lib/store.svelte';
  import type { Note } from '../lib/types';
  import { formatDate, plural } from '../lib/util';
  import Icon from './Icon.svelte';
  import Markdown from './Markdown.svelte';
  import TagChip from './TagChip.svelte';
  import { toasts } from '../lib/toast.svelte';

  // A note: its kind, title and formatted text (long ones folded), the resources it's on, its tags.
  // On a resource's page (`on` = that resource), the other resources are listed as "Also on".
  // Edit changes the title and text right here, as Markdown; Save shows it formatted again.
  let { note, on }: { note: Note; on?: string } = $props();

  const kind = $derived(store.noteKindsById.get(note.kindId));
  const linked = $derived(note.resourceIds.filter((id) => id !== on).map((id) => store.resourcesById.get(id)).filter((r) => !!r));
  const tags = $derived((note.tagIds ?? []).map((id) => store.tagsById.get(id)).filter((t) => !!t));
  let open = $state(false);
  let editing = $state(false);
  let draftTitle = $state('');
  let draft = $state('');

  function edit() {
    draftTitle = note.title;
    draft = note.body;
    editing = true;
  }

  async function save() {
    await store.saveNote({ ...note, title: draftTitle.trim(), body: draft });
    editing = false;
    toasts.show('Note saved.');
  }
  const long = $derived(note.body.length > 600 || note.body.split('\n').length > 12);
</script>

<article class="note">
  <header class="row between head">
    <div class="titles">
      <span class="kind">{kind?.name ?? 'Note'}</span>
      {#if note.title.trim() || !note.body.trim()}<a class="title" href="#/notes/{note.id}">{noteTitle(note)}</a>{/if}
    </div>
    {#if !editing}<button type="button" class="btn ghost small" onclick={edit} aria-label="Edit note"><Icon name="edit" size={16} />Edit</button>{/if}
  </header>

  {#if editing}
    <div class="editor stack">
      <input bind:value={draftTitle} placeholder="Title (optional)" aria-label="Title" />
      <!-- svelte-ignore a11y_autofocus -->
      <textarea bind:value={draft} rows={Math.min(24, Math.max(8, draft.split('\n').length + 2))} class="mono" aria-label="Note, in Markdown" autofocus></textarea>
      <span class="small muted">Markdown: <code>## heading</code>, <code>- list</code>, <code>**bold**</code>, <code>[link](address)</code>, <code>- [ ] to do</code></span>
      <div class="row">
        <button type="button" class="btn primary" onclick={save}>Save</button>
        <button type="button" class="btn" onclick={() => (editing = false)}>Cancel</button>
        <a class="btn ghost small" href="#/notes/{note.id}">Kind, resources and tags…</a>
      </div>
    </div>
  {:else if note.body.trim()}
    <div class="body" class:folded={long && !open}><Markdown text={note.body} /></div>
    {#if long}<button type="button" class="more" onclick={() => (open = !open)}>{open ? 'Show less' : 'Show all'}</button>{/if}
  {/if}

  {#if linked.length}
    <div class="linked">
      <span class="small muted">{on ? 'Also on' : `On ${plural(linked.length, 'resource')}`}</span>
      <ul>
        {#each linked as r (r.id)}
          {@const p = store.product(r.productId)}
          <li><a href="#/r/{r.id}">{#if p}<span class="prod">{productShort(p)}</span>{/if}{displayTitle(r)}</a></li>
        {/each}
      </ul>
    </div>
  {/if}

  <footer class="row between foot">
    <div class="chips">{#each tags as t (t.id)}<TagChip tag={t} small />{/each}</div>
    <span class="small muted">{formatDate(note.updatedAt)}</span>
  </footer>
</article>

<style>
  .note {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    padding: 0.9rem 1rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
  }

  .head {
    align-items: flex-start;
    flex-wrap: nowrap;
  }

  .titles {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .kind {
    align-self: flex-start;
    font-size: 0.7rem;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--accent);
  }

  .title {
    font-weight: 650;
    color: var(--text);
    text-decoration: none;
    overflow-wrap: anywhere;
  }

  .head .btn.small {
    color: var(--text-2);
    flex: none;
  }

  .body {
    font-size: 0.95rem;
  }

  .editor {
    gap: 0.5rem;
  }

  .mono {
    font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
    font-size: 0.9rem;
    line-height: 1.5;
  }

  code {
    background: var(--surface-2);
    padding: 0 0.3em;
    border-radius: 3px;
  }

  .folded {
    max-height: 15em;
    overflow: hidden;
    mask-image: linear-gradient(to bottom, #000 70%, transparent);
    -webkit-mask-image: linear-gradient(to bottom, #000 70%, transparent);
  }

  .more {
    align-self: flex-start;
    border: 0;
    background: none;
    padding: 0;
    color: var(--accent);
    font-weight: 600;
    font-size: 0.88rem;
  }

  .linked ul {
    list-style: none;
    margin: 0.25rem 0 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .linked a {
    display: flex;
    align-items: baseline;
    gap: 0.5em;
    font-size: 0.9rem;
    color: var(--text);
    text-decoration: none;
  }

  .prod {
    flex: none;
    padding: 0 0.4em;
    border-radius: 4px;
    background: var(--accent-soft);
    color: var(--accent);
    font-size: 0.68rem;
    font-weight: 700;
  }

  .foot {
    align-items: center;
  }
</style>
