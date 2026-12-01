<script lang="ts">
  import { untrack } from 'svelte';
  import FormatMark from '../components/FormatMark.svelte';
  import Icon from '../components/Icon.svelte';
  import StatusPicker from '../components/StatusPicker.svelte';
  import { displayTitle, FORMATS, formatOf, sourceOf } from '../lib/links';
  import { router } from '../lib/router.svelte';
  import { STATUS_LABEL } from '../lib/resources';
  import { store } from '../lib/store.svelte';
  import { toasts } from '../lib/toast.svelte';
  import type { Status } from '../lib/types';
  import { debounce, formatDate } from '../lib/util';

  let { id }: { id: string } = $props();

  const r = $derived(store.resourcesById.get(id));
  const product = $derived(r ? store.product(r.productId) : undefined);
  const also = $derived((r?.alsoProductIds ?? []).map((pid) => store.product(pid)).filter((p) => !!p));
  const topics = $derived((r?.topicIds ?? []).map((tid) => store.topicsById.get(tid)).filter((t) => !!t));
  const duplicate = $derived(r ? store.duplicateOf(r.url, r.id) : undefined);

  const VIA: Record<string, string> = { app: 'in the app', batch: 'from a pasted list', claude: 'by Claude' };

  // Notes save as you type (and when you leave the box), like the other apps.
  let notes = $state(untrack(() => store.resourcesById.get(id)?.notes ?? ''));
  let editingNotes = false;
  const saveNotes = debounce(() => void flushNotes(), 800);
  async function flushNotes() {
    const cur = store.resourcesById.get(id);
    if (!cur || (cur.notes ?? '') === notes) return;
    const { notes: _old, ...rest } = cur;
    await store.saveResource(notes.trim() ? { ...rest, notes } : rest);
  }
  // Notes changed on another device while this page is open.
  $effect(() => {
    const synced = r?.notes ?? '';
    if (!editingNotes) notes = synced;
  });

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
    if (!r || !confirm(`Delete “${displayTitle(r)}”? It is removed from every device.`)) return;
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
        {#if r.tags?.length}
          <dt>Tags</dt>
          <dd class="chips">{#each r.tags as t (t)}<a class="chip" href="#/library?tag={encodeURIComponent(t)}"><Icon name="tag" size={13} />{t}</a>{/each}</dd>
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

    <section class="card stack">
      <label class="field">
        <span>Notes</span>
        <textarea
          bind:value={notes}
          rows="5"
          placeholder="What you learned, what to try, questions…"
          onfocus={() => (editingNotes = true)}
          oninput={saveNotes}
          onblur={() => ((editingNotes = false), void flushNotes())}
        ></textarea>
      </label>
    </section>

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

  .summary {
    white-space: pre-wrap;
    color: var(--text);
  }
</style>
