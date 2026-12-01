<script lang="ts">
  import { displayTitle } from '../lib/links';
  import { productShort } from '../lib/products';
  import { store } from '../lib/store.svelte';
  import type { Resource } from '../lib/types';
  import { normalize } from '../lib/util';
  import Icon from './Icon.svelte';

  // Search the library by title, address or product, and pick a resource.
  let { label, placeholder = 'Search titles, addresses, products', allow = () => true, onpick }: { label: string; placeholder?: string; allow?: (r: Resource) => boolean; onpick: (r: Resource) => void } = $props();

  let find = $state('');
  const found = $derived.by(() => {
    const words = normalize(find).split(' ').filter(Boolean);
    if (!words.length) return [];
    return store.resources
      .filter((r) => allow(r))
      .filter((r) => {
        const p = store.product(r.productId);
        const text = normalize(`${r.title} ${r.url} ${p?.name ?? ''} ${p ? productShort(p) : ''}`);
        return words.every((w) => text.includes(w));
      })
      .slice(0, 8);
  });
</script>

<label class="field">
  <span>{label}</span>
  <input type="search" bind:value={find} {placeholder} />
</label>
{#if found.length}
  <ul class="list found">
    {#each found as r (r.id)}
      {@const p = store.product(r.productId)}
      <li>
        <button type="button" class="pick" onclick={() => (onpick(r), (find = ''))}>
          <Icon name="plus" size={16} />{#if p}<span class="prod">{productShort(p)}</span>{/if}<span>{displayTitle(r)}</span>
        </button>
      </li>
    {/each}
  </ul>
{:else if find.trim()}
  <p class="small muted m0">Nothing matches.</p>
{/if}

<style>
  .pick {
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

  .pick:hover {
    background: var(--surface-2);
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
</style>
