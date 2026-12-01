<script lang="ts">
  import Icon from '../components/Icon.svelte';
  import PageHead from '../components/PageHead.svelte';
  import { checkRepo } from '../lib/github';
  import { parseFile, toBackup } from '../lib/merge';
  import { resourcesCsv } from '../lib/resources';
  import { WORKFLOWS_VERSION, workflows } from '../lib/workflows.svelte';
  import { store } from '../lib/store.svelte';
  import { sync } from '../lib/sync.svelte';
  import { toasts } from '../lib/toast.svelte';
  import type { ThemeKey } from '../lib/types';
  import { downloadText, nowIso, plural, today } from '../lib/util';

  // Guess the GitHub user from the Pages address (<user>.github.io).
  const guessedOwner = location.hostname.endsWith('.github.io') ? location.hostname.split('.')[0] : '';

  let owner = $state(sync.config?.owner ?? guessedOwner);
  let repo = $state(sync.config?.repo ?? 'resources-data');
  let token = $state('');
  let connecting = $state(false);
  let connectError = $state('');

  async function connect(e: Event) {
    e.preventDefault();
    connectError = '';
    const cfg = { owner: (sync.config?.owner ?? owner).trim(), repo: (sync.config?.repo ?? repo).trim(), token: token.trim() };
    if (!cfg.owner || !cfg.repo || !cfg.token) return void (connectError = 'Fill in all three fields.');
    connecting = true;
    try {
      const info = await checkRepo(cfg);
      if (!info.private && !confirm(`${info.fullName} is PUBLIC: anyone could read your links and notes. Connect anyway? (Make the repo private first.)`)) return;
      await sync.configure(cfg);
      token = '';
      if (sync.state === 'error') connectError = sync.error ?? '';
      else toasts.show('Sync connected.');
    } catch (err) {
      connectError = err instanceof Error ? err.message : String(err);
    } finally {
      connecting = false;
    }
  }

  async function disconnect() {
    if (!confirm('Stop syncing on this device? Your data stays here and in the data repo.')) return;
    await sync.configure(null);
  }

  let setupError = $state('');
  async function setUp() {
    setupError = '';
    try {
      await workflows.install();
      toasts.show('Save a copy and the link check are set up.');
    } catch (e) {
      setupError = e instanceof Error ? e.message : String(e);
    }
  }
  const lastCheck = $derived([...store.checks.values()].map((c) => c.on).sort().pop());
  const brokenCount = $derived(store.resources.filter((r) => store.brokenFor(r)).length);

  const lastSynced = $derived(sync.lastSyncedAt ? new Date(sync.lastSyncedAt).toLocaleString() : 'never');

  const THEMES: { key: ThemeKey; label: string }[] = [
    { key: 'system', label: 'Like the device' },
    { key: 'light', label: 'Light' },
    { key: 'dark', label: 'Dark' },
  ];

  function download() {
    downloadText(`resource-log-${today()}.json`, toBackup(store.data, nowIso()), 'application/json');
  }

  function exportCsv() {
    downloadText(`resources-${today()}.csv`, resourcesCsv(store.resources, store.productsById, store.topicsById, store.tagsById), 'text/csv');
  }

  let fileInput: HTMLInputElement | undefined = $state();
  async function restore(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const n = await store.applyRemote(parseFile(await file.text()));
      toasts.show(n ? `Loaded ${plural(n, 'change')}.` : 'Nothing new in that file.');
      if (n) void sync.run();
    } catch (err) {
      toasts.show(err instanceof Error ? err.message : 'Could not read that file.', 'error');
    } finally {
      if (fileInput) fileInput.value = '';
    }
  }
</script>

<PageHead title="Settings" />

<div class="stack">
  <section class="card stack">
    <h2 class="m0">Sync</h2>
    {#if sync.config}
      <p class="m0">Connected to <strong>{sync.config.owner}/{sync.config.repo}</strong>.<br /><span class="small muted">Last synced: {lastSynced}</span></p>
      {#if sync.error}<p class="error" role="alert">{sync.error}</p>{/if}
      <div class="row">
        <button type="button" class="btn primary" disabled={sync.state === 'syncing'} onclick={() => sync.run()}>{sync.state === 'syncing' ? 'Syncing…' : 'Sync now'}</button>
        <button type="button" class="btn" onclick={disconnect}>Disconnect</button>
      </div>
      <details>
        <summary class="small">Replace the token</summary>
        <form class="stack" style="margin-top:0.75rem" onsubmit={connect}>
          <label class="field"><span>New token</span><input type="password" bind:value={token} autocomplete="off" /></label>
          {#if connectError}<p class="error" role="alert">{connectError}</p>{/if}
          <div><button class="btn" disabled={connecting}>Save token</button></div>
        </form>
      </details>
    {:else}
      <p class="m0 small">Keep your links in your private <code>resources-data</code> repo, so every device with the token sees the same library. Without sync, they live only in this browser.</p>
      <form class="stack" onsubmit={connect}>
        <div class="grid-2">
          <label class="field"><span>GitHub username</span><input bind:value={owner} autocapitalize="off" autocomplete="off" /></label>
          <label class="field"><span>Data repo</span><input bind:value={repo} autocapitalize="off" autocomplete="off" /></label>
        </div>
        <label class="field"><span>Access token</span><input type="password" bind:value={token} autocomplete="off" placeholder="github_pat_…" /></label>
        {#if connectError}<p class="error" role="alert">{connectError}</p>{/if}
        <div><button class="btn primary" disabled={connecting}>{connecting ? 'Connecting…' : 'Connect'}</button></div>
      </form>
      <details>
        <summary class="small">How to create the token</summary>
        <ol class="small help">
          <li>On GitHub: profile picture → <strong>Settings</strong> → <strong>Developer settings</strong> → <strong>Personal access tokens</strong> → <strong>Fine-grained tokens</strong> → <strong>Generate new token</strong>.</li>
          <li>Expiration: pick the longest you're comfortable with (you'll paste a new one when it runs out).</li>
          <li>Repository access: <strong>Only select repositories</strong> → <code>resources-data</code>.</li>
          <li>Permissions → Repository permissions → <strong>Contents: Read and write</strong>; for Save a copy and the link check, also <strong>Actions</strong> and <strong>Workflows: Read and write</strong>.</li>
          <li>Generate, copy, and paste it above. It is stored only on this device; do the same on each device.</li>
        </ol>
      </details>
    {/if}
  </section>

  <section class="card stack">
    <h2 class="m0">Save a copy and link check</h2>
    <p class="small m0">
      Two small workflows in your <code>resources-data</code> repo on GitHub: <strong>Save a copy</strong> opens a page in Chrome and keeps a copy of it,
      and the <strong>link check</strong> looks at every link each Monday and marks the ones that stopped working.
    </p>
    {#if !sync.config}
      <p class="small muted m0">Connect sync first.</p>
    {:else}
      {#if workflows.ready}
        <p class="small m0 ok">Set up.{#if lastCheck} Last link check: {lastCheck}, {brokenCount === 1 ? '1 link broken' : `${brokenCount} links broken`}.{/if}</p>
      {:else if (store.settings.workflows ?? 0) > 0}
        <p class="small m0">A newer version is ready (version {WORKFLOWS_VERSION}).</p>
      {/if}
      {#if setupError}<p class="error small" role="alert">{setupError}</p>{/if}
      <div class="row">
        {#if !workflows.ready}
          <button type="button" class="btn primary" disabled={workflows.installing} onclick={setUp}>{workflows.installing ? 'Setting up…' : (store.settings.workflows ?? 0) > 0 ? 'Update' : 'Set up'}</button>
        {:else}
          <button type="button" class="btn" disabled={workflows.check?.state === 'running'} onclick={() => workflows.checkLinks()}>{workflows.check?.state === 'running' ? 'Checking…' : 'Check links now'}</button>
          <button type="button" class="btn ghost" disabled={workflows.installing} onclick={setUp}>Set up again</button>
        {/if}
      </div>
      {#if workflows.check}
        <p class="small m0" role="status">{workflows.check.message}{#if workflows.check.url} <a href={workflows.check.url} target="_blank" rel="noopener noreferrer">See it on GitHub</a>{/if}</p>
      {/if}
      <p class="small muted m0">The token needs “Actions” and “Workflows: Read and write” on <code>resources-data</code>, besides “Contents”. GitHub gives private repos 2,000 free workflow minutes a month; a copy takes about one, the weekly check a few.</p>
    {/if}
  </section>

  <section class="card stack">
    <h2 class="m0">Organise</h2>
    <div class="row">
      <a class="btn" href="#/products"><Icon name="layers" size={18} />Products and topics</a>
      <a class="btn" href="#/tags"><Icon name="tag" size={18} />Tags</a>
      <a class="btn" href="#/notes"><Icon name="note" size={18} />Kinds of notes</a>
    </div>
  </section>

  <section class="card stack">
    <h2 class="m0">Appearance</h2>
    <div class="segs" role="group" aria-label="Theme">
      {#each THEMES as t (t.key)}
        <button type="button" class:on={store.settings.theme === t.key} aria-pressed={store.settings.theme === t.key} onclick={() => store.saveSettings({ theme: t.key })}>{t.label}</button>
      {/each}
    </div>
  </section>

  <section class="card stack">
    <h2 class="m0">Backup</h2>
    <p class="small muted m0">{plural(store.resources.length, 'resource')}, {plural(store.products.length, 'product')}, {plural(store.topics.length, 'topic')}. A backup file can be loaded on any device; it is merged with what's already there.</p>
    <div class="row">
      <button type="button" class="btn" onclick={download}><Icon name="download" size={18} />Download backup</button>
      <button type="button" class="btn" onclick={() => fileInput?.click()}><Icon name="upload" size={18} />Load a backup…</button>
      <input bind:this={fileInput} type="file" accept="application/json,.json" hidden onchange={restore} />
      <button type="button" class="btn" onclick={exportCsv}><Icon name="download" size={18} />Spreadsheet (CSV)</button>
    </div>
  </section>

  <p class="small muted center">Resource Log · your data stays on your devices and in your private repo.</p>
</div>

<style>
  .ok {
    color: var(--ok);
  }

  .help {
    padding-left: 1.2rem;
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }
</style>
