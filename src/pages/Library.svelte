<script lang="ts">
  import Icon from '../components/Icon.svelte';
  import PageHead from '../components/PageHead.svelte';
  import ResourceTree from '../components/ResourceTree.svelte';
  import { buildTree } from '../lib/tree';
  import TagChip from '../components/TagChip.svelte';
  import { groupTags } from '../lib/notes';
  import { FORMATS, formatOf, sourceOf, type Format } from '../lib/links';
  import { router } from '../lib/router.svelte';
  import { isStatus, matches, resourcesCsv, SORTS, sortResources, statusCounts, STATUSES, type Filter, type SortKey } from '../lib/resources';
  import { store } from '../lib/store.svelte';
  import { collator, debounce, downloadText, plural, today } from '../lib/util';

  // Every resource, narrowed by product, topic, status, format, source, tag, star and words.
  // The filters live in the address (#/library?product=…), so Back and links keep them.
  const query = $derived(router.route.query);
  const filter = $derived.by<Filter>(() => {
    const status = query.get('status') ?? '';
    const format = query.get('format') ?? '';
    return {
      product: query.get('product') || undefined,
      topic: query.get('topic') || undefined,
      status: status === 'open' || isStatus(status) ? status : undefined,
      format: format in FORMATS ? (format as Format) : undefined,
      source: query.get('source') || undefined,
      tags: (query.get('tags') ?? '').split(',').filter(Boolean),
      tagMode: query.get('tagmode') === 'any' ? 'any' : 'all',
      starred: query.get('starred') === '1',
      q: query.get('q') || undefined,
    };
  });
  const sort = $derived<SortKey>(SORTS.some((s) => s.key === query.get('sort')) ? (query.get('sort') as SortKey) : 'added');

  let q = $state(router.route.query.get('q') ?? '');
  let searchBox: HTMLInputElement | undefined = $state();
  const setQ = debounce((v: string) => router.setQuery({ q: v.trim() || undefined }), 300);
  // Opening the Library again (or Back) can change the words; not while you're typing them.
  $effect(() => {
    const v = query.get('q') ?? '';
    if (document.activeElement !== searchBox) q = v;
  });

  const product = $derived(filter.product && filter.product !== 'none' ? store.product(filter.product) : undefined);
  const topics = $derived(product ? store.topicsOf(product.id) : []);

  /** Matching everything but the status, so each status button can show its count. */
  const extra = { tags: store.tagsById, notesFor: (id: string) => store.notesFor(id) };
  const beforeStatus = $derived(store.resources.filter((r) => matches(r, { ...filter, status: undefined }, store.productsById, store.topicsById, extra)));
  const counts = $derived(statusCounts(beforeStatus));
  const openCount = $derived(counts.inbox + counts['to-read'] + counts.reading);
  const results = $derived(
    sortResources(
      beforeStatus.filter((r) => matches(r, { status: filter.status }, store.productsById, store.topicsById)),
      sort,
    ),
  );

  let shown = $state(200);

  const formats = $derived([...new Set(store.resources.map((r) => formatOf(r.url)))].sort((a, b) => collator.compare(FORMATS[a].label, FORMATS[b].label)));
  const sources = $derived([...new Set(store.resources.map((r) => sourceOf(r.url)))].sort(collator.compare));
  const tagGroups = $derived(groupTags(store.tags, store.tagGroups));
  const chosenTags = $derived((filter.tags ?? []).map((id) => store.tagsById.get(id)).filter((t) => !!t));
  const setTags = (ids: string[]) => router.setQuery({ tags: ids.length ? ids.join(',') : undefined, tagmode: ids.length > 1 ? query.get('tagmode') ?? undefined : undefined });
  const moreOn = $derived(!!(filter.format || filter.source || filter.starred));

  const title = $derived(filter.product === 'none' ? 'Not sorted' : (product?.name ?? 'Library'));

  function exportCsv() {
    downloadText(`resources-${today()}.csv`, resourcesCsv(results, store.productsById, store.topicsById, store.tagsById), 'text/csv');
  }
</script>

<PageHead {title} sub={plural(results.length, 'resource')}>
  {#snippet actions()}
    {#if product}<a class="btn small" href="#/products/{product.id}"><Icon name="edit" size={16} />Edit</a>{/if}
    <a class="btn small primary" href="#/add{product ? `?product=${product.id}` : ''}"><Icon name="plus" size={16} />Add</a>
  {/snippet}
</PageHead>

<div class="stack">
  <div class="filters card stack">
    <div class="grid-2">
      <label class="field">
        <span>Search</span>
        <input type="search" bind:this={searchBox} bind:value={q} oninput={() => setQ(q)} placeholder="Words in titles, notes, tags…" />
      </label>
      <label class="field">
        <span>Product</span>
        <select value={filter.product ?? ''} onchange={(e) => router.setQuery({ product: e.currentTarget.value || undefined, topic: undefined })}>
          <option value="">All products</option>
          {#each store.products as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
          <option value="none">Not sorted</option>
        </select>
      </label>
    </div>

    {#if topics.length}
      <div class="chips" role="group" aria-label="Topic">
        <button type="button" class="chip" class:accent={!filter.topic} onclick={() => router.setQuery({ topic: undefined })}>All topics</button>
        {#each topics as t (t.id)}
          <button type="button" class="chip" class:accent={filter.topic === t.id} onclick={() => router.setQuery({ topic: filter.topic === t.id ? undefined : t.id })}>{t.name}</button>
        {/each}
      </div>
    {/if}

    <div class="chips" role="group" aria-label="Status">
      <button type="button" class="chip" class:accent={!filter.status} onclick={() => router.setQuery({ status: undefined })}>All {beforeStatus.length}</button>
      <button type="button" class="chip" class:accent={filter.status === 'open'} onclick={() => router.setQuery({ status: 'open' })}>Not done {openCount}</button>
      {#each STATUSES as s (s.key)}
        {#if counts[s.key] || filter.status === s.key}
          <button type="button" class="chip" class:accent={filter.status === s.key} title={s.hint} onclick={() => router.setQuery({ status: s.key })}>{s.label} {counts[s.key]}</button>
        {/if}
      {/each}
    </div>

    <div class="tagrow">
      <select class="addtag" value="" onchange={(e) => e.currentTarget.value && setTags([...(filter.tags ?? []), e.currentTarget.value])} aria-label="Filter by tag">
        <option value="">{chosenTags.length ? 'Add a tag…' : 'Filter by tags…'}</option>
        {#each tagGroups as g (g.group?.id ?? '')}
          <optgroup label={g.group?.name ?? 'Other tags'}>
            {#each g.tags.filter((t) => !filter.tags?.includes(t.id)) as t (t.id)}<option value={t.id}>{t.name}</option>{/each}
          </optgroup>
        {/each}
      </select>
      {#each chosenTags as t (t.id)}
        <button type="button" class="tagoff" aria-label="Remove the tag filter {t.name}" onclick={() => setTags((filter.tags ?? []).filter((x) => x !== t.id))}><TagChip tag={t} /><Icon name="close" size={14} /></button>
      {/each}
      {#if chosenTags.length > 1}
        <div class="segs mini" role="group" aria-label="Match">
          <button type="button" class:on={filter.tagMode !== 'any'} onclick={() => router.setQuery({ tagmode: undefined })}>All of them</button>
          <button type="button" class:on={filter.tagMode === 'any'} onclick={() => router.setQuery({ tagmode: 'any' })}>Any of them</button>
        </div>
      {/if}
      <a class="small manage" href="#/tags">Manage tags</a>
    </div>

    <details open={moreOn}>
      <summary class="small">More filters{moreOn ? ' (on)' : ''}</summary>
      <div class="grid-2 more">
        <label class="field">
          <span>Format</span>
          <select value={filter.format ?? ''} onchange={(e) => router.setQuery({ format: e.currentTarget.value || undefined })}>
            <option value="">Any format</option>
            {#each formats as f (f)}<option value={f}>{FORMATS[f].label}</option>{/each}
          </select>
        </label>
        <label class="field">
          <span>Source</span>
          <select value={filter.source ?? ''} onchange={(e) => router.setQuery({ source: e.currentTarget.value || undefined })}>
            <option value="">Any source</option>
            {#each sources as s (s)}<option value={s}>{s}</option>{/each}
          </select>
        </label>
        <label class="field">
          <span>Sort</span>
          <select value={sort} onchange={(e) => router.setQuery({ sort: e.currentTarget.value === 'added' ? undefined : e.currentTarget.value })}>
            {#each SORTS as s (s.key)}<option value={s.key}>{s.label}</option>{/each}
          </select>
        </label>
        <label class="check"><input type="checkbox" checked={filter.starred} onchange={(e) => router.setQuery({ starred: e.currentTarget.checked ? '1' : undefined })} />Starred only</label>
      </div>
    </details>
  </div>

  {#if results.length}
    <div class="card flush"><ResourceTree rows={buildTree(results.slice(0, shown))} /></div>
    {#if results.length > shown}
      <button type="button" class="btn" onclick={() => (shown += 200)}>Show {Math.min(200, results.length - shown)} more</button>
    {/if}
    <div><button type="button" class="btn small ghost" onclick={exportCsv}><Icon name="download" size={16} />Download these as a spreadsheet (CSV)</button></div>
  {:else}
    <div class="card empty">
      {#if store.resources.length}
        <p class="m0">Nothing matches these filters.</p>
        <p class="m0"><a href="#/library">Show everything</a></p>
      {:else}
        <p class="m0">Your library is empty. <a href="#/add">Add a link</a> or <a href="#/add/batch">paste a list</a>.</p>
      {/if}
    </div>
  {/if}
</div>

<style>
  .filters {
    gap: 0.75rem;
  }

  .chips button {
    border: 0;
    cursor: pointer;
    font: inherit;
    font-size: 0.85rem;
  }

  .more {
    margin-top: 0.75rem;
    align-items: end;
  }

  .check {
    min-height: 42px;
    align-items: center;
  }

  .tagrow {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem;
  }

  .addtag {
    width: auto;
    min-height: 36px;
    padding: 0.2em 0.6em;
    font-size: 0.9rem;
  }

  .tagoff {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    border: 0;
    background: none;
    padding: 0;
    color: var(--text-2);
  }

  .segs.mini {
    padding: 3px;
  }

  .segs.mini button {
    min-height: 30px;
    font-size: 0.8rem;
  }

  .manage {
    margin-left: auto;
    text-decoration: none;
    font-weight: 600;
  }
</style>
