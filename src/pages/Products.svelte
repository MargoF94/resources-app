<script lang="ts">
  import Icon from '../components/Icon.svelte';
  import PageHead from '../components/PageHead.svelte';
  import { productShort } from '../lib/products';
  import { productIdsOf } from '../lib/resources';
  import { store } from '../lib/store.svelte';
  import type { Product } from '../lib/types';
  import { plural } from '../lib/util';

  // Your products in the order they're shown everywhere; move them, open one to change it.
  const counts = $derived.by(() => {
    const out = new Map<string, number>();
    for (const r of store.resources) for (const id of productIdsOf(r)) out.set(id, (out.get(id) ?? 0) + 1);
    return out;
  });

  async function move(p: Product, by: -1 | 1) {
    const list = [...store.products];
    const i = list.findIndex((x) => x.id === p.id);
    const j = i + by;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    // Only the products whose place changed are saved.
    await store.saveProducts(list.map((x, order) => ({ ...x, order })).filter((x) => store.product(x.id)?.order !== x.order));
  }
</script>

<PageHead title="Products" sub="The large categories, each with its own topics">
  {#snippet actions()}
    <a class="btn small primary" href="#/products/new"><Icon name="plus" size={16} />New</a>
  {/snippet}
</PageHead>

<ul class="list card flush">
  {#each store.products as p, i (p.id)}
    {@const topics = store.topicsOf(p.id)}
    <li class="prow">
      <span class="prod" title="Short name">{productShort(p)}</span>
      <a class="main" href="#/products/{p.id}">
        <span class="name">{p.name}</span>
        <span class="small muted">
          {plural(counts.get(p.id) ?? 0, 'resource')} · {plural(topics.length, 'topic')}{p.aliases.length ? ` · also “${p.aliases.join('”, “')}”` : ''}
        </span>
      </a>
      <button type="button" class="btn ghost icon" disabled={i === 0} aria-label="Move {p.name} up" onclick={() => move(p, -1)}><Icon name="up" size={18} /></button>
      <button type="button" class="btn ghost icon" disabled={i === store.products.length - 1} aria-label="Move {p.name} down" onclick={() => move(p, 1)}><Icon name="down" size={18} /></button>
    </li>
  {/each}
</ul>

<p class="small muted">Other names and keywords help sort links: a link whose title or address mentions “Data Cloud” goes to Data 360. Renaming a product keeps its old name findable when you add it as another name.</p>

<style>
  .prow {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 6px 8px 6px 16px;
  }

  .main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    padding: 6px 0;
    color: var(--text);
    text-decoration: none;
  }

  .name {
    font-weight: 650;
  }

  .prod {
    flex: none;
    min-width: 3.4em;
    margin-right: 10px;
    padding: 0.25em 0.5em;
    border-radius: 5px;
    background: var(--accent-soft);
    color: var(--accent);
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.03em;
    text-align: center;
  }

  .btn.icon {
    width: 38px;
    min-height: 38px;
  }
</style>
