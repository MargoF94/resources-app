<script lang="ts">
  import { copyLabel, COPY_MAX_BYTES, extOf, formatSize, readSavedPage, typeFor } from '../lib/copies';
  import { hostOf, urlKey } from '../lib/links';
  import { isMhtml, mhtmlToHtml } from '../lib/mhtml';
  import { workflows } from '../lib/workflows.svelte';
  import { store } from '../lib/store.svelte';
  import { toasts } from '../lib/toast.svelte';
  import type { Copy, Resource } from '../lib/types';
  import { formatDate } from '../lib/util';
  import Icon from './Icon.svelte';

  // A resource's saved copies: open, download or delete each; add one by uploading a file
  // (a page saved with SingleFile, a PDF, any file) or by asking GitHub to save the page.
  let { r }: { r: Resource } = $props();

  const copies = $derived(store.copiesFor(r.id));
  const job = $derived(workflows.copies[r.id]);
  let input: HTMLInputElement | undefined = $state();

  function when(c: Copy): string {
    const d = new Date(c.savedAt ?? c.createdAt);
    return `${formatDate(c.savedAt ?? c.createdAt)}, ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
  }

  async function upload(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (input) input.value = '';
    if (!file) return;
    if (file.size > COPY_MAX_BYTES) return void toasts.show('That file is over 25 MB, too big to keep here.', 'error');
    const type = typeFor(file.name, file.type);
    const meta: Parameters<typeof store.addCopy>[2] = { name: file.name, type, ext: extOf(file.name) };
    let page: { url?: string; savedAt?: string } = {};
    try {
      if (type === 'text/html') page = readSavedPage(await file.text());
      else if (isMhtml(file.name, type)) page = mhtmlToHtml(new Uint8Array(await file.arrayBuffer()));
    } catch (err) {
      return void toasts.show(err instanceof Error ? err.message : 'This file can’t be read.', 'error');
    }
    if (page.savedAt) meta.savedAt = page.savedAt;
    if (page.url) {
      meta.pageUrl = page.url;
      if (urlKey(page.url) !== urlKey(r.url) && !confirm(`This page was saved from ${hostOf(page.url)}, not from this resource's address. Keep it here anyway?`)) return;
    }
    await store.addCopy(r.id, file, meta);
    toasts.show('Copy saved.');
  }

  async function remove(c: Copy) {
    if (!confirm(`Delete the copy saved ${when(c)}? It is removed from every device.`)) return;
    await store.deleteCopy(c);
  }
</script>

<section class="card stack">
  <div class="row between">
    <h2 class="m0">Saved copies</h2>
    <span class="small muted">In case the page changes or disappears</span>
  </div>

  {#if copies.length}
    <ul class="list">
      {#each copies as c (c.id)}
        <li class="crow">
          <span class="ico"><Icon name="archive" size={18} /></span>
          <a class="info" href="#/copy/{c.id}">
            <span class="t">{copyLabel(c.type, c.name)} · {formatSize(c.size)}</span>
            <span class="small muted">Saved {when(c)}{c.via === 'save-a-copy' ? ' by GitHub' : ''}</span>
          </a>
          <a class="btn small" href="#/copy/{c.id}">Open</a>
          <button type="button" class="btn ghost icon" aria-label="Delete this copy" onclick={() => remove(c)}><Icon name="trash" size={16} /></button>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="small muted m0">No copy yet. Keep one, so you can still read it if the page changes or is taken down.</p>
  {/if}

  <div class="row">
    <button type="button" class="btn" onclick={() => input?.click()}><Icon name="upload" size={18} />Upload a saved page</button>
    <button type="button" class="btn" disabled={job?.state === 'running'} onclick={() => workflows.saveCopy(r)}><Icon name="archive" size={18} />{job?.state === 'running' ? 'Saving…' : 'Save a copy'}</button>
    <input bind:this={input} type="file" accept=".html,.htm,.mhtml,.mht,.pdf,text/html,application/pdf,*/*" hidden onchange={upload} />
  </div>
  {#if job}
    <p class="small m0 job {job.state}" role="status">{job.message}{#if job.url} <a href={job.url} target="_blank" rel="noopener noreferrer">See it on GitHub</a>{/if}</p>
  {/if}
  <p class="small muted m0">
    <strong>Upload</strong>: a page saved with the SingleFile browser extension (works behind logins), Chrome's web archive (.mhtml), a PDF, or any file up to 25 MB.
    <strong>Save a copy</strong>: GitHub saves this page for you in about a minute (public pages only).
  </p>
</section>

<style>
  .crow {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 0;
  }

  .ico {
    width: 36px;
    height: 36px;
    flex: none;
    border-radius: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--ok-soft);
    color: var(--ok);
  }

  .info {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    color: var(--text);
    text-decoration: none;
  }

  .t {
    font-weight: 600;
  }

  .job.failed {
    color: var(--danger);
  }

  .job.done {
    color: var(--ok);
  }

  .btn.icon {
    width: 34px;
    min-height: 34px;
    color: var(--text-2);
  }
</style>
