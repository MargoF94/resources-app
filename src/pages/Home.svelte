<script lang="ts">
  import Icon from '../components/Icon.svelte';
  import ResourceRow from '../components/ResourceRow.svelte';
  import { router } from '../lib/router.svelte';
  import { productIdsOf, sortResources } from '../lib/resources';
  import { store } from '../lib/store.svelte';
  import { plural } from '../lib/util';

  let q = $state('');

  function search(e: Event) {
    e.preventDefault();
    router.go(`/library?q=${encodeURIComponent(q.trim())}`);
  }

  const reading = $derived(sortResources(store.resources.filter((r) => r.status === 'reading'), 'updated'));
  const starred = $derived(sortResources(store.resources.filter((r) => r.starred && r.status === 'to-read'), 'added').slice(0, 6));
  const recent = $derived(sortResources(store.resources, 'added').slice(0, 8));

  /** Per product: how many to read, reading and done (read or reference), main or "also". */
  const perProduct = $derived.by(() => {
    const out = new Map<string, { open: number; reading: number; done: number; all: number }>();
    for (const r of store.resources) {
      for (const id of productIdsOf(r)) {
        let c = out.get(id);
        if (!c) out.set(id, (c = { open: 0, reading: 0, done: 0, all: 0 }));
        c.all++;
        if (r.status === 'to-read' || r.status === 'inbox') c.open++;
        else if (r.status === 'reading') c.reading++;
        else if (r.status === 'read' || r.status === 'reference') c.done++;
      }
    }
    return out;
  });
  const unsorted = $derived(store.resources.filter((r) => !r.productId && r.status !== 'inbox').length);
</script>

<form class="search" role="search" onsubmit={search}>
  <Icon name="search" size={18} />
  <input type="search" bind:value={q} placeholder="Search titles, notes, tags, products…" aria-label="Search" />
</form>

<div class="stack">
  {#if store.inboxCount}
    <a class="card inbox" href="#/inbox">
      <span class="ico"><Icon name="inbox" /></span>
      <span class="grow"><strong>{plural(store.inboxCount, 'link')} to sort</strong><br /><span class="small muted">Choose a product and a status for each.</span></span>
      <Icon name="next" />
    </a>
  {/if}

  {#if !store.resources.length}
    <div class="card stack">
      <h1 class="m0">Your resources</h1>
      <p class="m0">Nothing here yet. Add a web page, a Google Drive file or a PDF link, or paste a whole list at once.</p>
      <p class="m0 small muted">You can also send Claude your links: it sorts them by product and adds them to your private data repo, and they appear here after the next sync.</p>
      <div class="row">
        <a class="btn primary" href="#/add"><Icon name="plus" size={18} />Add a link</a>
        <a class="btn" href="#/add/batch"><Icon name="clipboard" size={18} />Paste a list</a>
      </div>
    </div>
  {/if}

  {#if reading.length}
    <section>
      <div class="section-head"><h2>Reading now</h2><a href="#/library?status=reading">All</a></div>
      <ul class="list card flush">
        {#each reading.slice(0, 6) as r (r.id)}<li><ResourceRow {r} showStatus={false} /></li>{/each}
      </ul>
    </section>
  {/if}

  {#if starred.length}
    <section>
      <div class="section-head"><h2>Starred, to read</h2><a href="#/library?starred=1&status=to-read">All</a></div>
      <ul class="list card flush">
        {#each starred as r (r.id)}<li><ResourceRow {r} showStatus={false} /></li>{/each}
      </ul>
    </section>
  {/if}

  <section>
    <div class="section-head"><h2>Products</h2><a href="#/products">Edit</a></div>
    <div class="products">
      {#each store.products as p (p.id)}
        {@const c = perProduct.get(p.id)}
        <a class="card product" href="#/library?product={p.id}">
          <span class="name">{p.name}</span>
          {#if c}
            <span class="small muted">{c.open} to read · {c.reading} reading · {c.done} done</span>
            <span class="bar" aria-hidden="true"><span style:width="{Math.round((c.done / c.all) * 100)}%"></span></span>
          {:else}
            <span class="small muted">Nothing yet</span>
          {/if}
        </a>
      {/each}
      {#if unsorted}
        <a class="card product" href="#/library?product=none">
          <span class="name">Not sorted</span>
          <span class="small muted">{plural(unsorted, 'resource')} without a product</span>
        </a>
      {/if}
    </div>
  </section>

  {#if recent.length}
    <section>
      <div class="section-head"><h2>Recently added</h2><a href="#/library">Library</a></div>
      <ul class="list card flush">
        {#each recent as r (r.id)}<li><ResourceRow {r} /></li>{/each}
      </ul>
    </section>
  {/if}
</div>

<style>
  .search {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0 0.75rem;
    margin-bottom: 1rem;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    color: var(--text-2);
  }

  .search input {
    border: 0;
    background: transparent;
    padding-left: 0;
  }

  .search input:focus {
    outline: none;
  }

  .search:focus-within {
    outline: 2px solid var(--accent);
    outline-offset: -1px;
  }

  .inbox {
    display: flex;
    align-items: center;
    gap: 12px;
    color: var(--text);
    text-decoration: none;
    border-color: var(--warn);
  }

  .ico {
    width: 40px;
    height: 40px;
    flex: none;
    border-radius: 10px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--surface-2);
    color: var(--warn);
  }

  .grow {
    flex: 1;
    min-width: 0;
  }

  .products {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(155px, 1fr));
    gap: 10px;
  }

  .product {
    display: flex;
    flex-direction: column;
    gap: 4px;
    color: var(--text);
    text-decoration: none;
  }

  .product:hover {
    border-color: var(--accent);
  }

  .name {
    font-weight: 650;
  }

  .bar {
    display: block;
    height: 5px;
    border-radius: 3px;
    background: var(--surface-2);
    overflow: hidden;
    margin-top: 4px;
  }

  .bar span {
    display: block;
    height: 100%;
    background: var(--ok);
  }
</style>
