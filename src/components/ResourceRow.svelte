<script lang="ts">
  import { displayTitle, sourceOf } from '../lib/links';
  import { productShort } from '../lib/products';
  import { store } from '../lib/store.svelte';
  import { progressOf } from '../lib/tree';
  import type { Resource } from '../lib/types';
  import FormatMark from './FormatMark.svelte';
  import Icon from './Icon.svelte';
  import StatusChip from './StatusChip.svelte';

  // One resource in a list: the title, then its type, status, topics and source under it;
  // its product's short name on the right, with a star and a way to open it. In a list that
  // folds children under their parent (ontoggle given), a parent has an arrow to unfold them,
  // and a child whose parent isn't in the list says what it's part of.
  let {
    r,
    showStatus = true,
    depth = 0,
    shownKids = 0,
    open = false,
    ontoggle,
    showParent = true,
    full = false,
  }: { r: Resource; showStatus?: boolean; depth?: number; shownKids?: number; open?: boolean; ontoggle?: () => void; showParent?: boolean; full?: boolean } = $props();

  const kids = $derived(store.childrenOf(r.id).length);
  const progress = $derived(kids ? progressOf(r.id, store.children) : null);
  const parent = $derived(showParent && depth === 0 && r.parentId ? store.resourcesById.get(r.parentId) : undefined);

  const product = $derived(store.product(r.productId));
  const topicNames = $derived((r.topicIds ?? []).map((id) => store.topicsById.get(id)?.name).filter(Boolean) as string[]);
  const meta = $derived([...topicNames, sourceOf(r.url)].filter(Boolean).join(' · '));
  const noteCount = $derived(store.notesFor(r.id).length);
  const copyCount = $derived(store.copiesFor(r.id).length);
  const broken = $derived(store.brokenFor(r));
</script>

<div class="rrow" style:--depth={depth}>
  {#if ontoggle}
    {#if shownKids}
      <button type="button" class="fold" class:open aria-expanded={open} aria-label="{open ? 'Fold' : 'Unfold'} its {shownKids} related" onclick={ontoggle}>
        <Icon name="next" size={18} />
      </button>
    {:else}
      <span class="fold-space" aria-hidden="true"></span>
    {/if}
  {/if}
  <a class="main" href="#/r/{r.id}">
    {#if parent}<span class="parent"><Icon name="up" size={12} />Related to {displayTitle(parent)}</span>{/if}
    <span class="title" class:full>{displayTitle(r)}</span>
    <span class="meta">
      <FormatMark url={r.url} />
      {#if showStatus}<StatusChip status={r.status} />{/if}
      {#if broken}<span class="ind bad" title="Link broken"><Icon name="broken" size={14} /></span>{/if}
      {#if noteCount}<span class="ind" title="{noteCount} note{noteCount === 1 ? '' : 's'}"><Icon name="note" size={14} />{noteCount}</span>{/if}
      {#if copyCount}<span class="ind" title="Saved copy"><Icon name="archive" size={14} /></span>{/if}
      {#if progress}<span class="ind kidsn" title="{progress.done} of its {progress.all} related resources done"><Icon name="list" size={14} />{progress.done}/{progress.all}</span>{/if}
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
    /* Children sit further in, under their parent. */
    padding: 10px 6px 10px calc(14px + var(--depth, 0) * 22px);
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

  /* Phones: children sit in a little less, and their titles get a third line. */
  @media (max-width: 600px) {
    .rrow {
      padding-left: calc(14px + var(--depth, 0) * 12px);
    }
  }

  .title.full {
    display: block;
    -webkit-line-clamp: unset;
    line-clamp: unset;
    overflow: visible;
  }

  .rrow[style*='--depth: 1'] .title,
  .rrow[style*='--depth: 2'] .title {
    -webkit-line-clamp: 3;
    line-clamp: 3;
  }

  .fold,
  .fold-space {
    flex: none;
    width: 28px;
    height: 28px;
    margin-left: -8px;
    margin-right: -4px;
  }

  .fold {
    display: flex;
    align-items: center;
    justify-content: center;
    border: 0;
    border-radius: 6px;
    background: none;
    color: var(--text-2);
    padding: 0;
  }

  .fold:hover {
    background: var(--surface-2);
  }

  .fold :global(svg) {
    transition: rotate 0.15s;
  }

  .fold.open :global(svg) {
    rotate: 90deg;
  }

  .parent {
    display: inline-flex;
    align-items: center;
    gap: 0.25em;
    font-size: 0.75rem;
    color: var(--text-2);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ind.kidsn {
    color: var(--accent);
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
