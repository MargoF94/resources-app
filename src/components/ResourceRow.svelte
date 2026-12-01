<script lang="ts">
  import { displayTitle, sourceOf } from '../lib/links';
  import { productShort } from '../lib/products';
  import { store } from '../lib/store.svelte';
  import type { Resource } from '../lib/types';
  import FormatMark from './FormatMark.svelte';
  import Icon from './Icon.svelte';
  import StatusChip from './StatusChip.svelte';

  // One resource in a list: the title, then its type, status, topics and source under it;
  // its product's short name on the right, with a star and a way to open it.
  let { r, showStatus = true }: { r: Resource; showStatus?: boolean } = $props();

  const product = $derived(store.product(r.productId));
  const topicNames = $derived((r.topicIds ?? []).map((id) => store.topicsById.get(id)?.name).filter(Boolean) as string[]);
  const meta = $derived([...topicNames, sourceOf(r.url)].filter(Boolean).join(' · '));
  const noteCount = $derived(store.notesFor(r.id).length);
  const copyCount = $derived(store.copiesFor(r.id).length);
  const broken = $derived(store.brokenFor(r));
</script>

<div class="rrow">
  <a class="main" href="#/r/{r.id}">
    <span class="title">{displayTitle(r)}</span>
    <span class="meta">
      <FormatMark url={r.url} />
      {#if showStatus}<StatusChip status={r.status} />{/if}
      {#if broken}<span class="ind bad" title="Link broken"><Icon name="broken" size={14} /></span>{/if}
      {#if noteCount}<span class="ind" title="{noteCount} note{noteCount === 1 ? '' : 's'}"><Icon name="note" size={14} />{noteCount}</span>{/if}
      {#if copyCount}<span class="ind" title="Saved copy"><Icon name="archive" size={14} /></span>{/if}
      <span class="where">{meta}</span>
    </span>
    {#if r.access}<span class="warn"><Icon name="lock" size={13} />Couldn't open: {r.access}</span>{/if}
  </a>
  {#if product}<span class="prod" title={product.name}>{productShort(product)}</span>{/if}
  <button type="button" class="btn ghost icon star" class:on={r.starred} aria-pressed={!!r.starred} aria-label={r.starred ? 'Remove star' : 'Star'} title={r.starred ? 'Starred' : 'Star'} onclick={() => store.toggleStar(r)}>
    <Icon name="star" size={18} filled={!!r.starred} />
  </button>
  <a class="btn ghost icon" href={r.url} target="_blank" rel="noopener noreferrer" aria-label="Open the link" title="Open the link"><Icon name="external" size={18} /></a>
</div>

<style>
  .rrow {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 6px 10px 14px;
  }

  .main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
    color: var(--text);
    text-decoration: none;
  }

  .title {
    font-weight: 600;
    line-height: 1.3;
    overflow-wrap: anywhere;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .meta {
    display: flex;
    align-items: center;
    gap: 0.6em;
    min-width: 0;
  }

  .where {
    font-size: 0.8rem;
    color: var(--text-2);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ind {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    font-size: 0.78rem;
    color: var(--text-2);
    flex: none;
  }

  .ind.bad {
    color: var(--danger);
  }

  .warn {
    display: inline-flex;
    align-items: center;
    gap: 0.3em;
    font-size: 0.78rem;
    color: var(--warn);
  }

  .prod {
    flex: none;
    min-width: 3.4em;
    padding: 0.25em 0.5em;
    border-radius: 5px;
    background: var(--accent-soft);
    color: var(--accent);
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.03em;
    text-align: center;
    white-space: nowrap;
  }

  .btn.icon {
    width: 36px;
    min-height: 36px;
    color: var(--text-2);
  }

  .star.on {
    color: var(--warn);
  }
</style>
