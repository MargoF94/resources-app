<script lang="ts">
  import FormatMark from '../components/FormatMark.svelte';
  import Icon from '../components/Icon.svelte';
  import PageHead from '../components/PageHead.svelte';
  import { displayTitle, sourceOf } from '../lib/links';
  import { guessProduct } from '../lib/products';
  import { sortResources, STATUS_LABEL, withStatus } from '../lib/resources';
  import { store } from '../lib/store.svelte';
  import { toasts } from '../lib/toast.svelte';
  import type { Resource, Status } from '../lib/types';
  import { formatDate, plural } from '../lib/util';

  // Links waiting to be sorted: choose a product, then where they go next.
  const items = $derived(sortResources(store.resources.filter((r) => r.status === 'inbox'), 'added'));
  /** Products chosen here before a status button is pressed, by resource id. */
  let chosen = $state<Record<string, string>>({});

  const productFor = (r: Resource) => chosen[r.id] ?? (r.productId || guessProduct(store.products, { url: r.url, title: r.title, text: r.summary }));

  const NEXT: Status[] = ['to-read', 'reading', 'read', 'reference', 'dropped'];

  async function file(r: Resource, status: Status) {
    const productId = productFor(r);
    const keepTopics = productId === r.productId;
    const next: Resource = { ...withStatus(r, status), productId };
    if (!keepTopics) delete next.topicIds;
    if (next.alsoProductIds) next.alsoProductIds = next.alsoProductIds.filter((id) => id !== productId);
    await store.saveResource(next);
    toasts.show(`${displayTitle(r).slice(0, 40)} → ${STATUS_LABEL[status]}${productId ? `, ${store.product(productId)?.name}` : ''}`);
  }
</script>

<PageHead title="Inbox" sub={items.length ? `${plural(items.length, 'link')} to sort` : 'Nothing to sort'}>
  {#snippet actions()}
    <a class="btn small" href="#/add/batch"><Icon name="clipboard" size={16} />Paste a list</a>
  {/snippet}
</PageHead>

<div class="stack">
  {#each items as r (r.id)}
    <article class="card stack item">
      <div class="top">
        <FormatMark url={r.url} />
        <div class="info">
          <a class="t" href="#/r/{r.id}">{displayTitle(r)}</a>
          <span class="small muted">{sourceOf(r.url)} · added {formatDate(r.createdAt)}{r.addedVia === 'claude' ? ' by Claude' : ''}</span>
          {#if r.summary}<span class="small">{r.summary}</span>{/if}
          {#if r.access}<span class="small warn"><Icon name="lock" size={13} />Couldn't open: {r.access}</span>{/if}
        </div>
        <a class="btn ghost icon" href={r.url} target="_blank" rel="noopener noreferrer" aria-label="Open the link" title="Open the link"><Icon name="external" size={18} /></a>
      </div>
      <div class="controls">
        <select value={productFor(r)} onchange={(e) => (chosen = { ...chosen, [r.id]: e.currentTarget.value })} aria-label="Product">
          <option value="">Not sorted</option>
          {#each store.products as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
        </select>
        <div class="row next">
          {#each NEXT as s (s)}
            <button type="button" class="btn small" class:primary={s === 'to-read'} onclick={() => file(r, s)}>{STATUS_LABEL[s]}</button>
          {/each}
        </div>
      </div>
    </article>
  {:else}
    <div class="card empty stack">
      <p class="m0"><strong>All sorted.</strong></p>
      <p class="m0 small">Links you paste as a list, and links Claude couldn't open or place, wait here until you choose a product and a status.</p>
    </div>
  {/each}
</div>

<style>
  .item {
    gap: 0.75rem;
  }

  .top {
    display: flex;
    align-items: flex-start;
    gap: 10px;
  }

  .info {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .t {
    font-weight: 650;
    color: var(--text);
    text-decoration: none;
    overflow-wrap: anywhere;
  }

  .warn {
    display: inline-flex;
    align-items: center;
    gap: 0.3em;
    color: var(--warn);
  }

  .controls {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .next {
    gap: 0.4rem;
  }

  @media (min-width: 640px) {
    .controls {
      flex-direction: row;
      align-items: center;
    }

    .controls select {
      max-width: 260px;
    }
  }
</style>
