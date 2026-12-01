<script lang="ts">
  import FormatMark from '../components/FormatMark.svelte';
  import Icon from '../components/Icon.svelte';
  import PageHead from '../components/PageHead.svelte';
  import ResourcePicker from '../components/ResourcePicker.svelte';
  import { displayTitle, parsePasted, urlKey } from '../lib/links';
  import { guessProduct } from '../lib/products';
  import { router } from '../lib/router.svelte';
  import { makeResource } from '../lib/resources';
  import { store } from '../lib/store.svelte';
  import { toasts } from '../lib/toast.svelte';
  import type { Resource, Status } from '../lib/types';
  import { plural } from '../lib/util';

  // Paste many links at once (from a chat, a doc, an email). Each line becomes a resource;
  // its product is guessed from its title and address, and you can change any of them.
  let text = $state('');
  /** "guess", "" (leave unsorted) or a product id for all of them. */
  let productMode = $state('guess');
  let status = $state<Status>('inbox');
  /** Put them all under this resource (optional). */
  let parentId = $state(router.route.query.get('parent') ?? '');
  const parent = $derived(parentId ? store.resourcesById.get(parentId) : undefined);
  /** Per-line choices, by the line's address key. */
  let overrides = $state<Record<string, string>>({});
  let skipped = $state<Record<string, boolean>>({});

  interface Row {
    key: string;
    url: string;
    title: string;
    product: string;
    /** Already in the library, or earlier in this list. */
    dupOf?: Resource;
    repeated?: boolean;
  }

  const rows = $derived.by<Row[]>(() => {
    const seen = new Set<string>();
    return parsePasted(text).map((l) => {
      const key = urlKey(l.url);
      const repeated = seen.has(key);
      seen.add(key);
      const auto = productMode === 'guess' ? (parent?.productId || guessProduct(store.products, l)) : productMode;
      return { key, url: l.url, title: l.title, product: overrides[key] ?? auto, dupOf: store.byKey.get(key), repeated };
    });
  });
  const toAdd = $derived(rows.filter((r) => !r.dupOf && !r.repeated && !skipped[r.key]));

  async function addAll() {
    if (!toAdd.length) return;
    const list = toAdd.map((r) => {
      const made = makeResource({ url: r.url, title: r.title, productId: r.product, status, addedVia: 'batch' });
      if (parent) made.parentId = parent.id;
      return made;
    });
    await store.saveResources(list);
    toasts.show(`Added ${plural(list.length, 'link')}.`);
    router.go(status === 'inbox' ? '/inbox' : '/library', true);
  }
</script>

<PageHead title="Paste a list of links" back="#/add" backLabel="Add one" />

<div class="stack">
  <section class="card stack">
    <label class="field">
      <span>Links</span>
      <textarea bind:value={text} rows="8" placeholder={'One or more per line, for example:\nhttps://help.salesforce.com/s/articleView?id=…\nIdentity resolution guide – https://…\n[Agentforce slides](https://docs.google.com/presentation/d/…)'}></textarea>
    </label>
    <p class="small muted m0">Words on the same line as a link become its title. Links already in your library are left out.</p>
    {#if parent}
      <div class="parent small">
        <Icon name="up" size={16} /><span>All related to <a href="#/r/{parent.id}">{displayTitle(parent)}</a></span>
        <button type="button" class="btn ghost small" onclick={() => (parentId = '')}>Remove</button>
      </div>
    {:else}
      <ResourcePicker label="Relate them all to a main resource (optional)" placeholder="Search for the main resource" onpick={(x) => (parentId = x.id)} />
    {/if}
    <div class="grid-2">
      <label class="field">
        <span>Product</span>
        <select bind:value={productMode} onchange={() => (overrides = {})}>
          <option value="guess">Guess for each link</option>
          <option value="">Leave them unsorted</option>
          {#each store.products as p (p.id)}<option value={p.id}>All: {p.name}</option>{/each}
        </select>
      </label>
      <label class="field">
        <span>Put them in</span>
        <select bind:value={status}>
          <option value="inbox">Inbox (check and sort later)</option>
          <option value="to-read">To read</option>
        </select>
      </label>
    </div>
  </section>

  {#if rows.length}
    <section>
      <div class="section-head"><h2>{plural(rows.length, 'link')} found</h2></div>
      <ul class="list card flush">
        {#each rows as r, i (i)}
          <li class="prow" class:off={!!r.dupOf || r.repeated || skipped[r.key]}>
            <label class="pick">
              <input type="checkbox" checked={!r.dupOf && !r.repeated && !skipped[r.key]} disabled={!!r.dupOf || r.repeated} onchange={(e) => (skipped = { ...skipped, [r.key]: !e.currentTarget.checked })} aria-label="Add this link" />
            </label>
            <FormatMark url={r.url} />
            <div class="info">
              <span class="t">{displayTitle(r)}</span>
              {#if r.title}<span class="u small muted">{r.url}</span>{/if}
              {#if r.dupOf}
                <span class="small note">Already in your library: <a href="#/r/{r.dupOf.id}">{displayTitle(r.dupOf)}</a></span>
              {:else if r.repeated}
                <span class="small note">Repeated: the same page is higher up this list.</span>
              {:else}
                <select class="psel" value={r.product} onchange={(e) => (overrides = { ...overrides, [r.key]: e.currentTarget.value })} aria-label="Product">
                  <option value="">Not sorted</option>
                  {#each store.products as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
                </select>
              {/if}
            </div>
          </li>
        {/each}
      </ul>
    </section>
    <div class="row">
      <button type="button" class="btn primary" disabled={!toAdd.length} onclick={addAll}><Icon name="plus" size={18} />Add {plural(toAdd.length, 'link')}</button>
    </div>
  {:else if text.trim()}
    <p class="muted">No web addresses found yet.</p>
  {/if}
</div>

<style>
  .parent {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem 0.7rem;
    border-radius: var(--radius-sm);
    background: var(--surface-2);
  }

  .parent span {
    flex: 1;
    min-width: 0;
  }

  .prow {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 10px 14px;
  }

  .prow.off {
    opacity: 0.65;
  }

  .pick {
    padding-top: 2px;
  }

  .info {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .t {
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .u {
    overflow-wrap: anywhere;
  }

  .note {
    color: var(--warn);
  }

  .psel {
    min-height: 36px;
    padding: 0.25em 0.5em;
    font-size: 0.9rem;
    max-width: 320px;
  }
</style>
