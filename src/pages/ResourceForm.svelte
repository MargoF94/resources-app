<script lang="ts">
  import { untrack } from 'svelte';
  import FormatMark from '../components/FormatMark.svelte';
  import Icon from '../components/Icon.svelte';
  import PageHead from '../components/PageHead.svelte';
  import ResourcePicker from '../components/ResourcePicker.svelte';
  import TagPicker from '../components/TagPicker.svelte';
  import { canBeParent } from '../lib/tree';
  import { COPY_MAX_BYTES, extOf, formatSize, readSavedPage, typeFor } from '../lib/copies';
  import { isMhtml, mhtmlToHtml } from '../lib/mhtml';
  import { makeNote } from '../lib/notes';
  import { cleanUrl, displayTitle, FORMATS, formatOf, isWebUrl, sourceOf } from '../lib/links';
  import { guessProduct } from '../lib/products';
  import { router } from '../lib/router.svelte';
  import { makeResource, releaseSuggestions, releasesInUse, STATUSES, topicByName, withStatus } from '../lib/resources';
  import { store } from '../lib/store.svelte';
  import { toasts } from '../lib/toast.svelte';
  import type { Resource, Status, Topic } from '../lib/types';
  import { normalize } from '../lib/util';

  // Adding a resource, or changing one (id given). New ones can arrive with
  // ?url=…&title=…&product=… already filled in.
  let { id }: { id?: string } = $props();

  // The page is rebuilt for another id, so its starting values are read once.
  const existing = untrack(() => (id ? store.resourcesById.get(id) : undefined));
  const query = router.route.query;

  let url = $state(existing?.url ?? query.get('url') ?? '');
  let title = $state(existing?.title ?? query.get('title') ?? '');
  let productId = $state(existing?.productId ?? query.get('product') ?? '');
  /** Until you choose a product yourself, a new resource takes the one guessed from its title and address. */
  let productTouched = $state(!!existing || !!query.get('product'));
  /** The resource this one is part of. */
  let parentId = $state(existing?.parentId ?? query.get('parent') ?? '');
  const parent = $derived(parentId ? store.resourcesById.get(parentId) : undefined);
  let alsoIds = $state<string[]>(existing?.alsoProductIds ?? []);
  let topicIds = $state<string[]>(existing?.topicIds ?? []);
  let newTopics = $state<string[]>([]);
  let topicInput = $state('');
  let tagIds = $state<string[]>(existing?.tagIds ?? []);
  let status = $state<Status>(existing?.status ?? 'to-read');
  let statusTouched = $state(!!existing);
  let starred = $state(existing?.starred ?? false);
  let release = $state(existing?.release ?? '');
  let summary = $state(existing?.summary ?? '');
  /** A new resource's first note ("My notes"). Existing resources have their notes on their page. */
  let notes = $state('');
  /** A saved page chosen with "From a saved page": kept as the new resource's first copy. */
  let savedFile = $state<File | null>(null);
  let savedMeta = $state<{ savedAt?: string; pageUrl?: string }>({});
  let fileInput: HTMLInputElement | undefined = $state();
  let access = $state(existing?.access ?? '');
  let allowDuplicate = $state(false);
  let error = $state('');

  const cleaned = $derived(cleanUrl(url));
  const valid = $derived(isWebUrl(cleaned));
  const guess = $derived(guessProduct(store.products, { url: cleaned, title }));
  // A new child takes its parent's product, unless you choose another.
  const chosenProduct = $derived(productTouched ? productId : parent?.productId || guess);
  const chosenStatus = $derived<Status>(statusTouched ? status : chosenProduct ? 'to-read' : 'inbox');
  const topics = $derived(chosenProduct ? store.topicsOf(chosenProduct) : []);
  const duplicate = $derived(valid ? store.duplicateOf(cleaned, id) : undefined);

  const releases = $derived([...new Set([...releaseSuggestions(), ...releasesInUse(store.resources)])]);

  function chooseProduct(value: string) {
    productId = value;
    productTouched = true;
    alsoIds = alsoIds.filter((x) => x !== value);
  }

  function toggle(list: string[], value: string): string[] {
    return list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
  }

  function addTopic() {
    const name = topicInput.trim().replace(/\s+/g, ' ');
    if (!name) return;
    const found = topics.find((t) => normalize(t.name) === normalize(name));
    if (found) {
      if (!topicIds.includes(found.id)) topicIds = [...topicIds, found.id];
    } else if (!newTopics.some((n) => normalize(n) === normalize(name))) {
      newTopics = [...newTopics, name];
    }
    topicInput = '';
  }

  /** A page saved with SingleFile knows its address and title: fill them in, and keep the file. */
  async function fromSavedPage(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (fileInput) fileInput.value = '';
    if (!file) return;
    if (file.size > COPY_MAX_BYTES) return void (error = 'That file is over 25 MB, too big to keep here.');
    let page: { url?: string; title?: string; savedAt?: string } = {};
    try {
      if (isMhtml(file.name, file.type)) page = mhtmlToHtml(new Uint8Array(await file.arrayBuffer()));
      else if (typeFor(file.name, file.type) === 'text/html') page = readSavedPage(await file.text());
    } catch (err) {
      return void (error = err instanceof Error ? err.message : 'This file can’t be read.');
    }
    if (page.url) url = page.url;
    if (page.title && !title.trim()) title = page.title;
    savedFile = file;
    savedMeta = { savedAt: page.savedAt, pageUrl: page.url };
    if (!page.url) error = 'This file doesn’t say which page it was saved from: enter the address above.';
  }

  /** The record to save, and any topics it needs that don't exist yet. */
  function build(): { record: Resource; made: Topic[] } {
    const product = chosenProduct;
    const made: Topic[] = [];
    const ids = topicIds.filter((tid) => store.topicsById.get(tid)?.productId === product);
    if (product) {
      const pending = [...store.topics];
      for (const name of newTopics) {
        const { topic, isNew } = topicByName(pending, product, name);
        if (isNew) {
          made.push(topic);
          pending.push(topic);
        }
        if (!ids.includes(topic.id)) ids.push(topic.id);
      }
    }
    const fields = {
      url: cleaned,
      title: title.trim(),
      productId: product,
      alsoProductIds: alsoIds.filter((x) => x && x !== product),
      topicIds: ids,
      tagIds,
      starred,
      release: release.trim(),
      summary: summary.trim(),
      access: access.trim(),
    };
    if (!existing) {
      const record = makeResource({ ...fields, status: chosenStatus, addedVia: 'app' });
      if (parent) record.parentId = parent.id;
      return { record, made };
    }
    const record: Resource = { ...withStatus(existing, chosenStatus), url: fields.url, title: fields.title, productId: product };
    const optional = { alsoProductIds: fields.alsoProductIds, topicIds: fields.topicIds, tagIds: fields.tagIds, release: fields.release, summary: fields.summary, access: fields.access };
    for (const [key, value] of Object.entries(optional)) {
      const empty = Array.isArray(value) ? value.length === 0 : !value;
      if (empty) delete (record as unknown as Record<string, unknown>)[key];
      else (record as unknown as Record<string, unknown>)[key] = value;
    }
    if (starred) record.starred = true;
    else delete record.starred;
    if (parent) record.parentId = parent.id;
    else delete record.parentId;
    return { record, made };
  }

  async function save(e: Event, another = false) {
    e.preventDefault();
    error = '';
    if (!valid) return void (error = 'Enter the address of a web page or file (https://…).');
    if (duplicate && !allowDuplicate) return void (error = 'This page is already in your library. Tick “Add it again” to keep both.');
    const { record, made } = build();
    await store.saveResources([record], made);
    if (!existing && notes.trim()) await store.saveNote(makeNote({ kindId: 'my-notes', body: notes, resourceIds: [record.id] }));
    if (!existing && savedFile) {
      await store.addCopy(record.id, savedFile, { name: savedFile.name, type: typeFor(savedFile.name, savedFile.type), ext: extOf(savedFile.name), ...savedMeta });
      savedFile = null;
    }
    if (another) {
      toasts.show(`Added “${displayTitle(record)}”.`);
      url = title = summary = notes = access = '';
      tagIds = [];
      newTopics = [];
      topicIds = [];
      starred = false;
      allowDuplicate = false;
      statusTouched = false;
      return;
    }
    toasts.show(existing ? 'Saved.' : 'Added.');
    router.go(`/r/${record.id}`, true);
  }
</script>

<PageHead title={existing ? 'Edit resource' : 'Add a resource'} back={existing ? `#/r/${existing.id}` : undefined} backLabel="Cancel">
  {#snippet actions()}
    {#if !existing}<a class="btn small" href="#/add/batch"><Icon name="clipboard" size={16} />Paste a list</a>{/if}
  {/snippet}
</PageHead>

{#if id && !existing}
  <div class="card empty">This resource was deleted. <a href="#/library">Go to the library</a></div>
{:else}
  <form class="stack" onsubmit={(e) => save(e)}>
    {#if !existing}
      <section class="card saved">
        {#if savedFile}
          <span class="ico"><Icon name="archive" size={18} /></span>
          <p class="m0 small grow"><strong>{savedFile.name}</strong> ({formatSize(savedFile.size)}) will be kept as the saved copy.</p>
          <button type="button" class="btn small ghost" onclick={() => (savedFile = null)}>Remove</button>
        {:else}
          <p class="m0 small grow">Saved the page with SingleFile (or as a web archive in Chrome)? Start from the file: its address and title are filled in and the file is kept as a copy.</p>
          <button type="button" class="btn small" onclick={() => fileInput?.click()}><Icon name="upload" size={16} />From a saved page</button>
        {/if}
        <input bind:this={fileInput} type="file" accept=".html,.htm,.mhtml,.mht,text/html" hidden onchange={fromSavedPage} />
      </section>
    {/if}
    <section class="card stack">
      <label class="field">
        <span>Address</span>
        <input type="url" inputmode="url" bind:value={url} onblur={() => (url = url.trim() ? cleaned : '')} placeholder="https://… or docs.google.com/…" autocapitalize="off" autocomplete="off" required />
      </label>
      {#if valid}
        <p class="row small muted m0"><FormatMark url={cleaned} />{FORMATS[formatOf(cleaned)].label} · {sourceOf(cleaned)}</p>
      {/if}
      {#if duplicate}
        <div class="dup small">
          <p class="m0">Already in your library: <a href="#/r/{duplicate.id}">{displayTitle(duplicate)}</a></p>
          <label class="check"><input type="checkbox" bind:checked={allowDuplicate} />Add it again</label>
        </div>
      {/if}
      <label class="field">
        <span>Title</span>
        <input bind:value={title} placeholder="Leave empty to show the address" />
      </label>
    </section>

    <section class="card stack">
      {#if parent}
        <div class="field">
          <span>Main resource</span>
          <div class="parent">
            <Icon name="up" size={16} />
            <a href="#/r/{parent.id}">{displayTitle(parent)}</a>
            <button type="button" class="btn ghost small" onclick={() => (parentId = '')}>Remove</button>
          </div>
        </div>
      {:else}
        <ResourcePicker
          label="Main resource (optional): the one this resource is related to"
          placeholder="Search for the main resource"
          allow={(x) => (existing ? canBeParent(existing, x, store.resourcesById) : true)}
          onpick={(x) => (parentId = x.id)}
        />
      {/if}
      <label class="field">
        <span>Product</span>
        <select value={chosenProduct} onchange={(e) => chooseProduct(e.currentTarget.value)}>
          <option value="">Not sorted</option>
          {#each store.products as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
        </select>
      </label>
      {#if !productTouched && guess}<p class="small muted m0">Guessed from the title and address. Change it if it's wrong.</p>{/if}

      {#if chosenProduct}
        <div class="field">
          <span>Topics</span>
          <div class="chips">
            {#each topics as t (t.id)}
              <button type="button" class="chip" class:accent={topicIds.includes(t.id)} aria-pressed={topicIds.includes(t.id)} onclick={() => (topicIds = toggle(topicIds, t.id))}>{t.name}</button>
            {/each}
            {#each newTopics as n (n)}
              <button type="button" class="chip accent" title="New topic: tap to remove" onclick={() => (newTopics = newTopics.filter((x) => x !== n))}>{n} (new) <Icon name="close" size={12} /></button>
            {/each}
          </div>
          <div class="row add-topic">
            <input bind:value={topicInput} placeholder="New topic" onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), addTopic())} />
            <button type="button" class="btn" onclick={addTopic} disabled={!topicInput.trim()}>Add topic</button>
          </div>
        </div>
      {/if}

      <div class="field">
        <span>Also about</span>
        <div class="chips">
          {#each store.products.filter((p) => p.id !== chosenProduct) as p (p.id)}
            <button type="button" class="chip" class:accent={alsoIds.includes(p.id)} aria-pressed={alsoIds.includes(p.id)} onclick={() => (alsoIds = toggle(alsoIds, p.id))}>{p.name}</button>
          {/each}
        </div>
      </div>
    </section>

    <section class="card stack">
      <div class="grid-2">
        <label class="field">
          <span>Status</span>
          <select value={chosenStatus} onchange={(e) => ((status = e.currentTarget.value as Status), (statusTouched = true))}>
            {#each STATUSES as s (s.key)}<option value={s.key}>{s.label}</option>{/each}
          </select>
        </label>
        <label class="field">
          <span>Release (optional)</span>
          <input bind:value={release} list="releases" placeholder="e.g. Winter '27" />
          <datalist id="releases">{#each releases as rel (rel)}<option value={rel}></option>{/each}</datalist>
        </label>
      </div>
      <label class="check"><input type="checkbox" bind:checked={starred} />Star it (important)</label>
    </section>

    <section class="card stack">
      <h2 class="m0">Tags</h2>
      <TagPicker bind:selected={tagIds} />
    </section>

    <section class="card stack">
      <label class="field">
        <span>Summary (optional)</span>
        <textarea bind:value={summary} rows="3" placeholder="What it covers, in a sentence or two"></textarea>
      </label>
      {#if !existing}
        <label class="field">
          <span>A first note (optional, Markdown)</span>
          <textarea bind:value={notes} rows="3" placeholder="Saved as “My notes”; add more notes on the resource's page"></textarea>
        </label>
      {/if}
      {#if access}
        <label class="field">
          <span>Couldn't be opened because</span>
          <input bind:value={access} />
          <span class="small muted">Clear this once you've checked the link opens.</span>
        </label>
      {/if}
    </section>

    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <div class="row">
      <button class="btn primary">{existing ? 'Save' : 'Add resource'}</button>
      {#if !existing}<button type="button" class="btn" onclick={(e) => save(e, true)}>Add and add another</button>{/if}
      <button type="button" class="btn ghost" onclick={() => router.back(existing ? `/r/${existing.id}` : '/')}>Cancel</button>
    </div>
  </form>
{/if}

<style>
  .chips button {
    border: 0;
    cursor: pointer;
    font: inherit;
    font-size: 0.85rem;
  }

  .add-topic {
    flex-wrap: nowrap;
  }

  .saved {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
  }

  .grow {
    flex: 1;
    min-width: 12rem;
    overflow-wrap: anywhere;
  }

  .ico {
    width: 34px;
    height: 34px;
    border-radius: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--ok-soft);
    color: var(--ok);
  }

  .parent {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem 0.7rem;
    border-radius: var(--radius-sm);
    background: var(--surface-2);
  }

  .parent a {
    flex: 1;
    min-width: 0;
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .dup {
    padding: 0.6rem 0.75rem;
    border-radius: var(--radius-sm);
    background: var(--surface-2);
    border-left: 3px solid var(--warn);
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
</style>
