<script lang="ts">
  import CopyList from '../components/CopyList.svelte';
  import FormatMark from '../components/FormatMark.svelte';
  import Icon from '../components/Icon.svelte';
  import NoteCard from '../components/NoteCard.svelte';
  import ResourcePicker from '../components/ResourcePicker.svelte';
  import ResourceTree from '../components/ResourceTree.svelte';
  import { ancestorsOf, buildTree, canBeParent, descendantsOf, progressOf } from '../lib/tree';
  import StatusPicker from '../components/StatusPicker.svelte';
  import TagChip from '../components/TagChip.svelte';
  import { noteTitle } from '../lib/notes';
  import { displayTitle, FORMATS, formatOf, sourceOf } from '../lib/links';
  import { router } from '../lib/router.svelte';
  import { STATUS_LABEL } from '../lib/resources';
  import { store } from '../lib/store.svelte';
  import { toasts } from '../lib/toast.svelte';
  import type { Resource, Status } from '../lib/types';
  import { formatDate, normalize } from '../lib/util';

  let { id }: { id: string } = $props();

  const r = $derived(store.resourcesById.get(id));
  const product = $derived(r ? store.product(r.productId) : undefined);
  const also = $derived((r?.alsoProductIds ?? []).map((pid) => store.product(pid)).filter((p) => !!p));
  const topics = $derived((r?.topicIds ?? []).map((tid) => store.topicsById.get(tid)).filter((t) => !!t));
  const duplicate = $derived(r ? store.duplicateOf(r.url, r.id) : undefined);

  const VIA: Record<string, string> = { app: 'in the app', batch: 'from a pasted list', claude: 'by Claude' };

  const tags = $derived((r?.tagIds ?? []).map((tid) => store.tagsById.get(tid)).filter((t) => !!t));
  const notes = $derived(store.notesFor(id));
  const copies = $derived(store.copiesFor(id));
  const broken = $derived(r ? store.brokenFor(r) : undefined);

  // Parent and children.
  const parents = $derived(r ? ancestorsOf(r, store.resourcesById).reverse() : []);
  const childTree = $derived(buildTree(r ? [...descendantsOf(r.id, store.children)].sort((a, b) => a.createdAt.localeCompare(b.createdAt)) : []));
  const progress = $derived(r ? progressOf(r.id, store.children) : { done: 0, all: 0 });
  let adding = $state(false);
  async function adopt(child: Resource) {
    if (!r) return;
    await store.setParent([child], r.id);
    toasts.show(`“${displayTitle(child).slice(0, 40)}” is now related to this one.`);
  }

  // Linking a note that's already written (on other resources) to this one too.
  let linking = $state(false);
  let find = $state('');
  const found = $derived.by(() => {
    const words = normalize(find).split(' ').filter(Boolean);
    return store.notes
      .filter((n) => !n.resourceIds.includes(id))
      .filter((n) => {
        const text = normalize(`${noteTitle(n)} ${n.body}`);
        return words.every((w) => text.includes(w));
      })
      .slice(0, 8);
  });
  async function link(noteId: string) {
    const n = store.notesById.get(noteId);
    if (!n) return;
    await store.saveNote({ ...n, resourceIds: [...n.resourceIds, id] });
    linking = false;
    find = '';
    toasts.show('Note linked.');
  }

  async function pick(s: Status) {
    if (!r) return;
    await store.setStatus(r, s);
    toasts.show(`Marked ${STATUS_LABEL[s]}.`);
  }

  async function copyLink() {
    if (!r) return;
    try {
      await navigator.clipboard.writeText(r.url);
      toasts.show('Link copied.');
    } catch {
      toasts.show('Couldn’t copy here. Press and hold the link instead.', 'error');
    }
  }

  async function remove() {
    const kids = r ? store.childrenOf(r.id).length : 0;
    if (!r || !confirm(`Delete “${displayTitle(r)}”? It is removed from every device.${kids ? ` Its ${kids === 1 ? 'related resource stays' : `${kids} related resources stay`}, on ${kids === 1 ? 'its' : 'their'} own.` : ''}`)) return;
    await store.deleteResource(r);
    toasts.show('Deleted.');
    router.back('/library');
  }
</script>

{#if !r}
  <div class="card empty stack">
    <h1 class="m0">Not found</h1>
    <p class="m0">This resource was deleted, or hasn't arrived on this device yet.</p>
    <a href="#/library">Go to the library</a>
  </div>
{:else}
  <a class="back" href="#/library{product ? `?product=${product.id}` : ''}" onclick={(e) => (e.preventDefault(), router.back('/library'))}
    ><Icon name="back" size={18} />Back</a
  >

  <div class="stack">
    <header class="stack head">
      {#if parents.length}
        <nav class="crumbs small" aria-label="Main resource">
          <Icon name="up" size={14} />Related to
          {#each parents as p, i (p.id)}{#if i}<span class="muted"> › </span>{/if}<a href="#/r/{p.id}">{displayTitle(p)}</a>{/each}
        </nav>
      {/if}
      <div class="row">
        <FormatMark url={r.url} />
        <span class="small muted">{FORMATS[formatOf(r.url)].label} · {sourceOf(r.url)}</span>
      </div>
      <h1 class="m0">{displayTitle(r)}</h1>
      <a class="url small" href={r.url} target="_blank" rel="noopener noreferrer">{r.url}</a>
      <div class="row">
        <a class="btn primary" href={r.url} target="_blank" rel="noopener noreferrer"><Icon name="external" size={18} />Open</a>
        <button type="button" class="btn" onclick={copyLink}><Icon name="copy" size={18} />Copy link</button>
        <button type="button" class="btn star" class:on={r.starred} aria-pressed={!!r.starred} onclick={() => store.toggleStar(r)}>
          <Icon name="star" size={18} filled={!!r.starred} />{r.starred ? 'Starred' : 'Star'}
        </button>
        <a class="btn" href="#/r/{r.id}/edit"><Icon name="edit" size={18} />Edit</a>
      </div>
    </header>

    {#if r.access}
      <div class="card notice">
        <Icon name="lock" size={18} />
        <p class="m0 small"><strong>Couldn't be opened when it was added:</strong> {r.access}. The link is kept as it is; open it yourself to check it.</p>
      </div>
    {/if}
    {#if broken}
      <div class="card notice">
        <Icon name="broken" size={18} />
        <p class="m0 small">
          <strong>Link broken</strong>: on {formatDate(broken.on)} {broken.status ? `the site answered ${broken.status}` : 'the site no longer existed'}.
          {#if copies.length}<a href="#/copy/{copies[0].id}">Open the saved copy</a>.{:else}No saved copy was kept.{/if}
        </p>
      </div>
    {/if}
    {#if duplicate}
      <div class="card notice">
        <Icon name="copy" size={18} />
        <p class="m0 small">The same page is in your library twice: <a href="#/r/{duplicate.id}">{displayTitle(duplicate)}</a>.</p>
      </div>
    {/if}

    <section class="card stack">
      <h2 class="m0">Status</h2>
      <StatusPicker value={r.status} onpick={pick} />
    </section>

    <section class="card stack">
      <dl class="facts">
        <dt>Product</dt>
        <dd>
          {#if product}<a href="#/library?product={product.id}">{product.name}</a>{:else}<span class="muted">Not sorted</span>{/if}
          {#each also as p (p.id)}<span class="muted"> · </span><a href="#/library?product={p.id}">{p.name}</a>{/each}
        </dd>
        {#if topics.length}
          <dt>Topics</dt>
          <dd class="chips">{#each topics as t (t.id)}<a class="chip" href="#/library?product={t.productId}&topic={t.id}">{t.name}</a>{/each}</dd>
        {/if}
        {#if tags.length}
          <dt>Tags</dt>
          <dd class="chips">{#each tags as t (t.id)}<TagChip tag={t} href="#/library?tags={t.id}" />{/each}</dd>
        {/if}
        {#if r.release}
          <dt>Release</dt>
          <dd>{r.release}</dd>
        {/if}
        <dt>Added</dt>
        <dd>{formatDate(r.createdAt)}{r.addedVia ? ` ${VIA[r.addedVia] ?? ''}` : ''}</dd>
        {#if r.startedOn}
          <dt>Started</dt>
          <dd>{formatDate(r.startedOn)}</dd>
        {/if}
        {#if r.finishedOn}
          <dt>Finished</dt>
          <dd>{formatDate(r.finishedOn)}</dd>
        {/if}
      </dl>
      {#if r.summary}<p class="m0 summary">{r.summary}</p>{/if}
    </section>

    <section class="stack">
      <div class="section-head kids-head">
        <h2>Related{#if progress.all}<span class="small muted count">{progress.done} of {progress.all} done</span>{/if}</h2>
        <div class="row">
          <button type="button" class="btn small" onclick={() => (adding = !adding)}><Icon name="link" size={16} />Add existing</button>
          <a class="btn small" href="#/add/batch?parent={r.id}"><Icon name="clipboard" size={16} />Paste a list</a>
          <a class="btn small" href="#/add?parent={r.id}{r.productId ? `&product=${r.productId}` : ''}"><Icon name="plus" size={16} />New related</a>
        </div>
      </div>
      {#if adding}
        <div class="card stack">
          <ResourcePicker label="Find a resource to relate to this one" allow={(x) => x.parentId !== r!.id && canBeParent(x, r!, store.resourcesById)} onpick={adopt} />
        </div>
      {/if}
      {#if childTree.length}
        <div class="card flush"><ResourceTree rows={childTree} under={r.id} full /></div>
      {:else}
        <p class="small muted m0">None yet. Relate the resources that belong with this one: a video's deck and recording, a course's lessons.</p>
      {/if}
    </section>

    <section class="stack">
      <div class="section-head">
        <h2>Notes</h2>
        <div class="row">
          <button type="button" class="btn small" onclick={() => (linking = !linking)}><Icon name="link" size={16} />Link a note</button>
          <a class="btn small primary" href="#/notes/new?resource={r.id}"><Icon name="plus" size={16} />New note</a>
        </div>
      </div>
      {#if linking}
        <div class="card stack">
          <label class="field"><span>Find a note to put on this resource too</span><input type="search" bind:value={find} placeholder="Words in the note" /></label>
          {#each found as n (n.id)}
            <button type="button" class="pickn" onclick={() => link(n.id)}>
              <Icon name="plus" size={16} /><span><strong>{noteTitle(n)}</strong> <span class="small muted">· {store.noteKindsById.get(n.kindId)?.name ?? 'Note'} · on {n.resourceIds.length}</span></span>
            </button>
          {:else}
            <p class="small muted m0">{store.notes.length ? 'No other notes match.' : 'No notes yet.'}</p>
          {/each}
        </div>
      {/if}
      {#each notes as n (n.id)}
        <NoteCard note={n} on={r.id} />
      {:else}
        <p class="small muted m0">No notes yet: add an AI summary, your own notes or key points.</p>
      {/each}
    </section>

    <CopyList {r} />

    <div><button type="button" class="btn danger" onclick={remove}><Icon name="trash" size={18} />Delete</button></div>
  </div>
{/if}

<style>
  .back {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    min-height: 36px;
    margin: 0 0 0.25rem -4px;
    color: var(--accent);
    text-decoration: none;
    font-weight: 600;
    font-size: 0.92rem;
  }

  .head {
    gap: 0.6rem;
  }

  h1 {
    overflow-wrap: anywhere;
  }

  .url {
    color: var(--text-2);
    overflow-wrap: anywhere;
  }

  .star.on {
    color: var(--warn);
    border-color: var(--warn);
  }

  .notice {
    display: flex;
    gap: 0.6rem;
    align-items: flex-start;
    border-color: var(--warn);
    color: var(--text);
  }

  .notice :global(svg) {
    color: var(--warn);
    margin-top: 2px;
  }

  .facts {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 0.5rem 1rem;
    margin: 0;
  }

  dt {
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--text-2);
  }

  dd {
    margin: 0;
    min-width: 0;
  }

  .kids-head {
    flex-wrap: wrap;
    align-items: center;
  }

  .kids-head .count {
    margin-left: 0.5em;
    font-weight: 400;
  }

  .crumbs {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.3em;
    color: var(--text-2);
  }

  .crumbs a {
    font-weight: 600;
  }

  .pickn {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 4px;
    border: 0;
    background: none;
    text-align: left;
    color: var(--text);
    font: inherit;
  }

  .pickn:hover {
    background: var(--surface-2);
  }

  .section-head .row {
    gap: 0.4rem;
  }

  .summary {
    white-space: pre-wrap;
    color: var(--text);
  }
</style>
