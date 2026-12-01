<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';

  // A page's heading: an optional way back, the title, and actions on the right.
  let { title, back, backLabel = 'Back', sub, actions }: { title: string; back?: string; backLabel?: string; sub?: string; actions?: Snippet } = $props();
</script>

<header class="head">
  {#if back}<a class="back" href={back}><Icon name="back" size={18} />{backLabel}</a>{/if}
  <div class="row between top">
    <div class="titles">
      <h1 class="m0">{title}</h1>
      {#if sub}<p class="small muted m0">{sub}</p>{/if}
    </div>
    {#if actions}<div class="row">{@render actions()}</div>{/if}
  </div>
</header>

<style>
  .head {
    margin-bottom: 1rem;
  }

  .back {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    min-height: 36px;
    margin-left: -4px;
    color: var(--accent);
    text-decoration: none;
    font-weight: 600;
    font-size: 0.92rem;
  }

  .top {
    align-items: flex-start;
    flex-wrap: nowrap;
  }

  .titles {
    min-width: 0;
  }

  h1 {
    overflow-wrap: anywhere;
  }
</style>
