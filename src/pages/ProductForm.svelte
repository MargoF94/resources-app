<script lang="ts">
  import { untrack } from 'svelte';
  import Icon from '../components/Icon.svelte';
  import PageHead from '../components/PageHead.svelte';
  import { router } from '../lib/router.svelte';
  import { topicByName } from '../lib/resources';
  import { store } from '../lib/store.svelte';
  import { toasts } from '../lib/toast.svelte';
  import type { Product, Topic } from '../lib/types';
  import { productShort } from '../lib/products';
  import { collator, newId, normalize, nowIso, plural, splitList } from '../lib/util';

  // A product's name, other names and keywords; and its topics.
  let { id }: { id?: string } = $props();

  // The page is rebuilt for another id, so its starting values are read once.
  const existing = untrack(() => (id ? store.product(id) : undefined));
  let name = $state(existing?.name ?? '');
  let short = $state(existing?.short ?? '');
  let aliasesText = $state((existing?.aliases ?? []).join(', '));
  let keywordsText = $state((existing?.keywords ?? []).join(', '));
  let error = $state('');

  const topics = $derived(existing ? store.topicsOf(existing.id) : []);
  const used = $derived(existing ? store.resources.filter((r) => r.productId === existing.id).length : 0);
  let topicName = $state('');
  let renaming = $state<string | null>(null);
  let renameText = $state('');

  async function save(e: Event) {
    e.preventDefault();
    error = '';
    const n = name.trim().replace(/\s+/g, ' ');
    if (!n) return void (error = 'Give the product a name.');
    const clash = store.products.find((p) => p.id !== existing?.id && normalize(p.name) === normalize(n));
    if (clash) return void (error = `There is already a product called “${clash.name}”.`);
    const aliases = splitList(aliasesText);
    // Renamed: the old name stays findable as another name.
    if (existing && normalize(existing.name) !== normalize(n) && !aliases.some((a) => normalize(a) === normalize(existing.name))) aliases.push(existing.name);
    const now = nowIso();
    const p: Product = existing
      ? { ...existing, name: n, aliases, keywords: splitList(keywordsText) }
      : { id: newId(), createdAt: now, updatedAt: now, name: n, aliases, keywords: splitList(keywordsText), order: store.products.length };
    const s = short.trim().replace(/\s+/g, '');
    if (s) p.short = s;
    else delete p.short;
    await store.saveProduct(p);
    aliasesText = aliases.join(', ');
    toasts.show(existing ? 'Saved.' : 'Product added.');
    if (!existing) router.go(`/products/${p.id}`, true);
  }

  async function addTopic(e: Event) {
    e.preventDefault();
    if (!existing || !topicName.trim()) return;
    const { topic, isNew } = topicByName(store.topics, existing.id, topicName);
    if (!isNew) return void toasts.show(`“${topic.name}” is already a topic.`);
    topicName = '';
    await store.saveTopics([topic]);
  }

  async function rename(t: Topic) {
    const n = renameText.trim().replace(/\s+/g, ' ');
    renaming = null;
    if (!n || n === t.name) return;
    if (topics.some((x) => x.id !== t.id && normalize(x.name) === normalize(n))) return void toasts.show(`“${n}” is already a topic.`, 'error');
    await store.saveTopics([{ ...t, name: n }]);
  }

  async function moveTopic(t: Topic, by: -1 | 1) {
    const list = [...topics];
    const i = list.findIndex((x) => x.id === t.id);
    const j = i + by;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    await store.saveTopics(list.map((x, order) => ({ ...x, order })));
  }

  async function sortTopics() {
    await store.saveTopics([...topics].sort((a, b) => collator.compare(a.name, b.name)).map((x, order) => ({ ...x, order })));
  }

  async function deleteTopic(t: Topic) {
    const n = store.resources.filter((r) => r.topicIds?.includes(t.id)).length;
    if (!confirm(`Delete the topic “${t.name}”?${n ? ` Its ${plural(n, 'resource')} stay in ${existing?.name}.` : ''}`)) return;
    await store.deleteTopic(t);
  }

  async function remove() {
    if (!existing) return;
    if (!confirm(`Delete “${existing.name}” and its topics?${used ? ` Its ${plural(used, 'resource')} stay, back in the Inbox to sort.` : ''}`)) return;
    await store.deleteProduct(existing);
    toasts.show('Product deleted.');
    router.go('/products', true);
  }
</script>

<PageHead title={existing ? existing.name : 'New product'} back="#/products" backLabel="Products">
  {#snippet actions()}
    {#if existing}<a class="btn small" href="#/library?product={existing.id}"><Icon name="list" size={16} />Resources</a>{/if}
  {/snippet}
</PageHead>

{#if id && !existing}
  <div class="card empty">This product was deleted. <a href="#/products">Go to products</a></div>
{:else}
  <div class="stack">
    <form class="card stack" onsubmit={save}>
      <div class="grid-name">
        <label class="field"><span>Name</span><input bind:value={name} placeholder="e.g. Data 360" /></label>
        <label class="field">
          <span>Short name</span>
          <input bind:value={short} maxlength="6" placeholder={productShort({ name: name || '?' })} autocapitalize="characters" />
        </label>
      </div>
      <span class="small muted hint">The short name is shown next to each resource in lists. Left empty, the name's initials are used.</span>
      <label class="field">
        <span>Other names (separated by commas)</span>
        <input bind:value={aliasesText} placeholder="e.g. Data Cloud, Salesforce CDP" />
        <span class="small muted">Old and new names. Search finds them, and links that mention them are sorted here.</span>
      </label>
      <label class="field">
        <span>Keywords (separated by commas)</span>
        <input bind:value={keywordsText} placeholder="e.g. identity resolution, calculated insights" />
        <span class="small muted">Features and terms that only this product uses, to help sort links.</span>
      </label>
      {#if error}<p class="error" role="alert">{error}</p>{/if}
      <div><button class="btn primary">{existing ? 'Save' : 'Add product'}</button></div>
    </form>

    {#if existing}
      <section class="card stack">
        <div class="row between">
          <h2 class="m0">Topics</h2>
          {#if topics.length > 1}<button type="button" class="btn small ghost" onclick={sortTopics}>Sort A–Z</button>{/if}
        </div>
        {#if topics.length}
          <ul class="list">
            {#each topics as t, i (t.id)}
              <li class="trow">
                {#if renaming === t.id}
                  <form class="row grow" onsubmit={(e) => (e.preventDefault(), rename(t))}>
                    <!-- svelte-ignore a11y_autofocus -->
                    <input bind:value={renameText} autofocus onblur={() => rename(t)} aria-label="Topic name" />
                  </form>
                {:else}
                  <button type="button" class="tname" title="Rename" onclick={() => ((renaming = t.id), (renameText = t.name))}>{t.name}</button>
                  <a class="small" href="#/library?product={existing.id}&topic={t.id}">{store.resources.filter((r) => r.topicIds?.includes(t.id)).length}</a>
                {/if}
                <button type="button" class="btn ghost icon" disabled={i === 0} aria-label="Move {t.name} up" onclick={() => moveTopic(t, -1)}><Icon name="up" size={16} /></button>
                <button type="button" class="btn ghost icon" disabled={i === topics.length - 1} aria-label="Move {t.name} down" onclick={() => moveTopic(t, 1)}><Icon name="down" size={16} /></button>
                <button type="button" class="btn ghost icon" aria-label="Delete {t.name}" onclick={() => deleteTopic(t)}><Icon name="trash" size={16} /></button>
              </li>
            {/each}
          </ul>
        {:else}
          <p class="small muted m0">No topics yet. Add them here, or while adding a resource.</p>
        {/if}
        <form class="row add" onsubmit={addTopic}>
          <input bind:value={topicName} placeholder="New topic, e.g. Identity Resolution" aria-label="New topic" />
          <button class="btn" disabled={!topicName.trim()}>Add topic</button>
        </form>
      </section>

      <div><button type="button" class="btn danger" onclick={remove}><Icon name="trash" size={18} />Delete product</button></div>
    {/if}
  </div>
{/if}

<style>
  .trow {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px 0;
  }

  .tname {
    flex: 1;
    min-width: 0;
    text-align: left;
    border: 0;
    background: none;
    color: var(--text);
    padding: 6px 0;
    font-weight: 500;
  }

  .trow a {
    min-width: 2em;
    text-align: right;
    margin-right: 6px;
  }

  .grow {
    flex: 1;
  }

  .btn.icon {
    width: 34px;
    min-height: 34px;
  }

  .add {
    flex-wrap: nowrap;
  }

  .grid-name {
    display: grid;
    grid-template-columns: 1fr 7.5rem;
    gap: 0.75rem;
  }

  .hint {
    margin-top: -0.5rem;
  }
</style>
