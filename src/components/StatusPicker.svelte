<script lang="ts">
  import { STATUSES } from '../lib/resources';
  import type { Status } from '../lib/types';

  // Every status as a button; the current one is on.
  let { value, onpick }: { value: Status; onpick: (s: Status) => void } = $props();
</script>

<div class="segs" role="group" aria-label="Status">
  {#each STATUSES as s (s.key)}
    <button type="button" class:on={value === s.key} aria-pressed={value === s.key} title={s.hint} style:--c="var(--st-{s.key})" onclick={() => onpick(s.key)}>
      <span class="dot" aria-hidden="true"></span>{s.label}
    </button>
  {/each}
</div>

<style>
  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.4em;
  }

  .dot {
    width: 0.55em;
    height: 0.55em;
    border-radius: 50%;
    background: var(--c);
    opacity: 0.55;
  }

  .on .dot {
    opacity: 1;
  }
</style>
