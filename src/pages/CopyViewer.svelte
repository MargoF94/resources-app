<script lang="ts">
  import { onDestroy } from 'svelte';
  import Icon from '../components/Icon.svelte';
  import { copyLabel, formatSize } from '../lib/copies';
  import { getBlob } from '../lib/db';
  import { displayTitle, hostOf } from '../lib/links';
  import { router } from '../lib/router.svelte';
  import { store } from '../lib/store.svelte';
  import { formatDate } from '../lib/util';

  // A saved copy, shown inside the app. Saved pages run no scripts here (they show as they
  // were saved), and their links open in a new tab.
  let { id }: { id: string } = $props();

  const copy = $derived(store.copiesById.get(id));
  const r = $derived(copy ? store.resourcesById.get(copy.resourceId) : undefined);
  let url = $state('');
  let missing = $state(false);

  $effect(() => {
    const c = copy;
    if (!c) return;
    let made = '';
    void getBlob(c.id).then((blob) => {
      if (!blob) return void (missing = true);
      made = URL.createObjectURL(c.type === 'text/html' ? new Blob([blob], { type: 'text/html' }) : blob);
      url = made;
    });
    return () => made && URL.revokeObjectURL(made);
  });
  onDestroy(() => url && URL.revokeObjectURL(url));

  const shows = $derived(copy ? copy.type === 'text/html' || copy.type === 'application/pdf' || copy.type.startsWith('image/') : false);
</script>

{#if !copy}
  <div class="card empty">This copy was deleted. <a href="#/library">Go to the library</a></div>
{:else}
  <div class="viewer">
    <header class="bar">
      <a class="back" href="#/r/{copy.resourceId}" onclick={(e) => (e.preventDefault(), router.back(`/r/${copy.resourceId}`))}><Icon name="back" size={18} />Back</a>
      <div class="what">
        <strong>{r ? displayTitle(r) : copy.name}</strong>
        <span class="small muted">
          Saved copy · {formatDate(copy.savedAt ?? copy.createdAt)}{copy.pageUrl ? ` · from ${hostOf(copy.pageUrl)}` : ''} · {copyLabel(copy.type, copy.name)}, {formatSize(copy.size)}
        </span>
      </div>
      <div class="row acts">
        {#if r}<a class="btn small" href={r.url} target="_blank" rel="noopener noreferrer"><Icon name="external" size={16} />Original</a>{/if}
        {#if url}<a class="btn small" href={url} download={copy.name}><Icon name="download" size={16} />Download</a>{/if}
      </div>
    </header>
    {#if missing}
      <div class="card empty">This copy hasn't reached this device yet. It downloads after the next sync.</div>
    {:else if url && shows}
      <iframe title="Saved copy" src={url} sandbox="allow-popups allow-popups-to-escape-sandbox"></iframe>
    {:else if url}
      <div class="card empty stack">
        <p class="m0">{copy.name} can't be shown here.</p>
        <p class="m0"><a class="btn primary" href={url} download={copy.name}><Icon name="download" size={18} />Download it</a></p>
      </div>
    {/if}
  </div>
{/if}

<style>
  .viewer {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    height: calc(100dvh - var(--nav-h) - 7rem - env(safe-area-inset-bottom));
    min-height: 420px;
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 0.8rem;
    padding: 0.6rem 0.8rem;
    border-radius: var(--radius);
    background: var(--ok-soft);
    border: 1px solid var(--border);
  }

  .back {
    display: inline-flex;
    align-items: center;
    color: var(--accent);
    font-weight: 600;
    text-decoration: none;
  }

  .what {
    flex: 1;
    min-width: 12rem;
    display: flex;
    flex-direction: column;
    line-height: 1.3;
  }

  .what strong {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  @media (max-width: 600px) {
    .bar {
      padding: 0.45rem 0.6rem;
    }

    .what {
      min-width: 0;
      flex-basis: calc(100% - 5rem);
    }

    .what .small {
      font-size: 0.75rem;
    }
  }

  .acts {
    gap: 0.4rem;
  }

  iframe {
    flex: 1;
    width: 100%;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: #fff;
  }

  @media (min-width: 900px) {
    .viewer {
      height: calc(100dvh - 5rem);
    }
  }
</style>
