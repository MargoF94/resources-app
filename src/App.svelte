<script lang="ts">
  import { onMount } from 'svelte';
  import Icon from './components/Icon.svelte';
  import SyncBadge from './components/SyncBadge.svelte';
  import { router } from './lib/router.svelte';
  import { store } from './lib/store.svelte';
  import { sync } from './lib/sync.svelte';
  import { toasts } from './lib/toast.svelte';
  import { savePref } from './lib/util';
  import BatchAdd from './pages/BatchAdd.svelte';
  import CopyViewer from './pages/CopyViewer.svelte';
  import NoteForm from './pages/NoteForm.svelte';
  import Notes from './pages/Notes.svelte';
  import Tags from './pages/Tags.svelte';
  import Home from './pages/Home.svelte';
  import Inbox from './pages/Inbox.svelte';
  import Library from './pages/Library.svelte';
  import ProductForm from './pages/ProductForm.svelte';
  import Products from './pages/Products.svelte';
  import ResourceForm from './pages/ResourceForm.svelte';
  import ResourcePage from './pages/ResourcePage.svelte';
  import Settings from './pages/Settings.svelte';

  let loadError = $state('');

  onMount(async () => {
    try {
      await store.load();
      await sync.init();
    } catch (e) {
      loadError = e instanceof Error ? e.message : String(e);
    }
  });

  // Light, dark or the system's (Settings → Appearance); remembered on this device for the next start.
  $effect(() => {
    if (!store.loaded) return;
    const theme = store.settings.theme;
    if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
    else delete document.documentElement.dataset.theme;
    savePref('theme', theme === 'system' ? null : theme);
  });

  const seg = $derived(router.route.segments);

  const NAV = [
    { href: '#/', icon: 'home', label: 'Home', match: (s: string[]) => s.length === 0 },
    { href: '#/library', icon: 'library', label: 'Library', match: (s: string[]) => s[0] === 'library' || s[0] === 'r' },
    { href: '#/add', icon: 'plus', label: 'Add', match: (s: string[]) => s[0] === 'add' },
    { href: '#/inbox', icon: 'inbox', label: 'Inbox', match: (s: string[]) => s[0] === 'inbox' },
    { href: '#/notes', icon: 'note', label: 'Notes', match: (s: string[]) => s[0] === 'notes' },
  ];
  // Phones reach these from Settings (and from the pages that use them); the sidebar lists them.
  const MORE = [
    { href: '#/products', icon: 'layers', label: 'Products', match: (s: string[]) => s[0] === 'products' },
    { href: '#/tags', icon: 'tag', label: 'Tags', match: (s: string[]) => s[0] === 'tags' },
  ];
  const SETTINGS = { href: '#/settings', icon: 'settings', label: 'Settings', match: (s: string[]) => s[0] === 'settings' };
</script>

<div class="shell">
  <nav class="side" aria-label="Main">
    <a class="brand" href="#/"><Icon name="library" size={22} /> Resource Log</a>
    {#each [...NAV, ...MORE, SETTINGS] as n (n.href)}
      <a href={n.href} class:active={n.match(seg)} aria-current={n.match(seg) ? 'page' : undefined}>
        <Icon name={n.icon} />
        {n.label}
        {#if n.icon === 'inbox' && store.inboxCount}<span class="count">{store.inboxCount}</span>{/if}
      </a>
    {/each}
    <div class="side-sync"><SyncBadge /></div>
  </nav>

  <main>
    <div class="topbar">
      <a class="brand-sm" href="#/"><Icon name="library" size={20} /> Resource Log</a>
      <SyncBadge />
      <a class="gear" href="#/settings" class:active={SETTINGS.match(seg)} aria-label="Settings" aria-current={SETTINGS.match(seg) ? 'page' : undefined}
        ><Icon name="settings" size={22} /></a
      >
    </div>
    {#if loadError}
      <div class="card stack">
        <h1 class="m0">Couldn't open your library</h1>
        <p class="m0">{loadError}</p>
        <p class="small muted m0">Private browsing modes sometimes block storage. Try a normal window.</p>
      </div>
    {:else if !store.loaded}
      <p class="muted">Loading…</p>
    {:else if seg.length === 0}
      <Home />
    {:else if seg[0] === 'library'}
      <Library />
    {:else if seg[0] === 'inbox'}
      <Inbox />
    {:else if seg[0] === 'add' && seg[1] === 'batch'}
      <BatchAdd />
    {:else if seg[0] === 'add'}
      {#key router.route.query.toString()}<ResourceForm />{/key}
    {:else if seg[0] === 'r' && seg[1] && seg[2] === 'edit'}
      {#key seg[1]}<ResourceForm id={seg[1]} />{/key}
    {:else if seg[0] === 'r' && seg[1]}
      {#key seg[1]}<ResourcePage id={seg[1]} />{/key}
    {:else if seg[0] === 'notes' && seg[1]}
      {#key seg[1] + router.route.query.toString()}<NoteForm id={seg[1] === 'new' ? undefined : seg[1]} />{/key}
    {:else if seg[0] === 'notes'}
      <Notes />
    {:else if seg[0] === 'tags'}
      <Tags />
    {:else if seg[0] === 'copy' && seg[1]}
      {#key seg[1]}<CopyViewer id={seg[1]} />{/key}
    {:else if seg[0] === 'products' && seg[1]}
      {#key seg[1]}<ProductForm id={seg[1] === 'new' ? undefined : seg[1]} />{/key}
    {:else if seg[0] === 'products'}
      <Products />
    {:else if seg[0] === 'settings'}
      <Settings />
    {:else}
      <div class="card empty"><h1>Not found</h1><a href="#/">Go home</a></div>
    {/if}
  </main>

  <nav class="tabs" aria-label="Main">
    {#each NAV as n (n.href)}
      <a href={n.href} class:active={n.match(seg)} aria-current={n.match(seg) ? 'page' : undefined}>
        <span class="tab-icon">
          <Icon name={n.icon} size={22} />
          {#if n.icon === 'inbox' && store.inboxCount}<span class="badge">{store.inboxCount > 99 ? '99+' : store.inboxCount}</span>{/if}
        </span>
        <span>{n.label}</span>
      </a>
    {/each}
  </nav>
</div>

<div class="toasts" aria-live="polite">
  {#each toasts.list as t (t.id)}
    <div class="toast {t.kind}">{t.text}</div>
  {/each}
</div>

<style>
  .shell {
    min-height: 100dvh;
  }

  main {
    max-width: var(--page-max);
    margin: 0 auto;
    padding: calc(0.5rem + env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) calc(var(--nav-h) + 1.5rem + env(safe-area-inset-bottom))
      max(16px, env(safe-area-inset-left));
  }

  .topbar {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    min-height: 44px;
    margin-bottom: 0.5rem;
  }

  .brand-sm {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 6px;
    font-family: var(--font-serif);
    font-weight: 700;
    font-size: 1.1rem;
    color: var(--accent);
    text-decoration: none;
  }

  .gear {
    display: inline-flex;
    padding: 0.4rem;
    border-radius: var(--radius-sm);
    color: var(--text-2);
  }

  .gear.active {
    color: var(--accent);
  }

  .side {
    display: none;
  }

  .tabs {
    position: fixed;
    z-index: 20;
    left: 0;
    right: 0;
    bottom: 0;
    display: flex;
    background: var(--surface);
    border-top: 1px solid var(--border);
    padding-bottom: env(safe-area-inset-bottom);
  }

  .tabs a {
    flex: 1;
    height: var(--nav-h);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    font-size: 0.72rem;
    color: var(--text-2);
    text-decoration: none;
  }

  .tabs a.active {
    color: var(--accent);
    font-weight: 600;
  }

  .tab-icon {
    position: relative;
    display: inline-flex;
  }

  .badge {
    position: absolute;
    top: -5px;
    left: 14px;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: 9px;
    background: var(--warn);
    color: var(--surface);
    font-size: 0.66rem;
    font-weight: 700;
    line-height: 18px;
    text-align: center;
  }

  .count {
    margin-left: auto;
    font-size: 0.78rem;
    font-weight: 700;
    color: var(--warn);
  }

  @media (min-width: 900px) {
    .shell {
      display: grid;
      grid-template-columns: 220px 1fr;
    }

    .tabs,
    .topbar {
      display: none;
    }

    main {
      width: 100%;
      padding: 2rem 2rem 3rem;
    }

    .side {
      display: flex;
      flex-direction: column;
      gap: 0.2rem;
      position: sticky;
      top: 0;
      height: 100dvh;
      padding: 1.25rem 0.75rem;
      border-right: 1px solid var(--border);
      background: var(--surface);
    }

    .side a {
      display: flex;
      align-items: center;
      gap: 0.7rem;
      min-height: 42px;
      padding: 0 0.75rem;
      border-radius: var(--radius-sm);
      color: var(--text-2);
      text-decoration: none;
      font-weight: 500;
    }

    .side a:hover {
      background: var(--surface-2);
    }

    .side a.active {
      background: var(--accent-soft);
      color: var(--accent);
      font-weight: 650;
    }

    .side .brand {
      font-family: var(--font-serif);
      font-size: 1.15rem;
      font-weight: 700;
      color: var(--accent);
      margin-bottom: 0.75rem;
    }

    .side .brand:hover {
      background: transparent;
    }

    .side-sync {
      margin-top: auto;
    }
  }

  .toasts {
    position: fixed;
    z-index: 100;
    left: 50%;
    translate: -50% 0;
    bottom: calc(var(--nav-h) + 1rem + env(safe-area-inset-bottom));
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    width: min(420px, calc(100% - 2rem));
    pointer-events: none;
  }

  .toast {
    background: var(--text);
    color: var(--bg);
    padding: 0.7rem 1rem;
    border-radius: var(--radius-sm);
    box-shadow: var(--shadow);
    font-size: 0.9rem;
  }

  .toast.error {
    background: var(--danger);
    color: #fff;
  }
</style>
