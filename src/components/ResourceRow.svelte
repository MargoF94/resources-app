<script lang="ts">
  import { displayTitle, sourceOf } from '../lib/links';
  import { store } from '../lib/store.svelte';
  import type { Resource } from '../lib/types';
  import FormatMark from './FormatMark.svelte';
  import Icon from './Icon.svelte';
  import StatusChip from './StatusChip.svelte';

  // One resource in a list: what it is, where it's from, its status; a star and a way to open it.
  let { r, showProduct = true, showStatus = true }: { r: Resource; showProduct?: boolean; showStatus?: boolean } = $props();

  const product = $derived(store.product(r.productId));
  const topicNames = $derived((r.topicIds ?? []).map((id) => store.topicsById.get(id)?.name).filter(Boolean) as string[]);
  const meta = $derived(
    [showProduct ? (product?.name ?? (r.productId ? '' : 'Not sorted')) : '', ...topicNames, sourceOf(r.url)].filter(Boolean).join(' · '),
  );
</script>

<div class="rrow">
  <FormatMark url={r.url} />
  <a class="main" href="#/r/{r.id}">
    <span class="title">{displayTitle(r)}</span>
    <span class="meta">
      {#if showStatus}<StatusChip status={r.status} />{/if}
      <span class="where">{meta}</span>
    </span>
    {#if r.access}<span class="warn"><Icon name="lock" size={13} />Couldn't open: {r.access}</span>{/if}
  </a>
  <button type="button" class="btn ghost icon star" class:on={r.starred} aria-pressed={!!r.starred} aria-label={r.starred ? 'Remove star' : 'Star'} title={r.starred ? 'Starred' : 'Star'} onclick={() => store.toggleStar(r)}>
    <Icon name="star" size={18} filled={!!r.starred} />
  </button>
  <a class="btn ghost icon" href={r.url} target="_blank" rel="noopener noreferrer" aria-label="Open the link" title="Open the link"><Icon name="external" size={18} /></a>
</div>

<style>
  .rrow {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 6px 10px 14px;
  }

  .main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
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

  .warn {
    display: inline-flex;
    align-items: center;
    gap: 0.3em;
    font-size: 0.78rem;
    color: var(--warn);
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
