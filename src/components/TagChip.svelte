<script lang="ts">
  import type { Tag } from '../lib/types';

  // A tag: a coloured dot and its name; a link when `href` is given.
  let { tag, href, small = false }: { tag: Tag; href?: string; small?: boolean } = $props();
</script>

{#if href}
  <a class="tag" class:small {href} style:--tc="var(--tag-{tag.color})"><span class="dot" aria-hidden="true"></span>{tag.name}</a>
{:else}
  <span class="tag" class:small style:--tc="var(--tag-{tag.color})"><span class="dot" aria-hidden="true"></span>{tag.name}</span>
{/if}

<style>
  .tag {
    display: inline-flex;
    align-items: center;
    gap: 0.4em;
    padding: 0.15em 0.65em;
    border-radius: 999px;
    background: color-mix(in srgb, var(--tc) 13%, var(--surface));
    color: var(--text);
    font-size: 0.85rem;
    line-height: 1.6;
    text-decoration: none;
    white-space: nowrap;
  }

  .small {
    font-size: 0.75rem;
    padding: 0 0.55em;
  }

  .dot {
    width: 0.6em;
    height: 0.6em;
    border-radius: 50%;
    background: var(--tc);
    flex: none;
  }
</style>
