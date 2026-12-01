<script lang="ts">
  import { folds } from '../lib/folds.svelte';
  import type { TreeRow } from '../lib/tree';
  import ResourceRow from './ResourceRow.svelte';
  import ResourceTree from './ResourceTree.svelte';

  // Resources with their children folded under them; tap the arrow to unfold.
  // `under`: the resource whose page this list is on (its children don't say what they're part of).
  // `full`: titles shown in full (related resources often start with the same words).
  let { rows, depth = 0, showStatus = true, under, full = false }: { rows: TreeRow[]; depth?: number; showStatus?: boolean; under?: string; full?: boolean } = $props();
  // Room for the arrow only where something here can unfold.
  const folding = $derived(rows.some((t) => t.children.length));
</script>

<ul class="list" class:nested={depth > 0}>
  {#each rows as t (t.r.id)}
    {@const open = !!folds.open[t.r.id]}
    <li>
      <ResourceRow r={t.r} {depth} {showStatus} {full} shownKids={t.children.length} {open} ontoggle={folding || depth > 0 ? () => folds.toggle(t.r.id) : undefined} showParent={t.r.parentId !== under} />
      {#if open && t.children.length}
        <div class="kids"><ResourceTree rows={t.children} depth={depth + 1} {showStatus} {under} {full} /></div>
      {/if}
    </li>
  {/each}
</ul>

<style>
  .kids {
    border-top: 1px solid var(--border);
    background: color-mix(in srgb, var(--surface-2) 45%, var(--surface));
  }

  .nested > li + li {
    border-top: 1px solid var(--border);
  }
</style>
