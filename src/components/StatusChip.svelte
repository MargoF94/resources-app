<script lang="ts">
  import { STATUS_LABEL } from '../lib/resources';
  import type { Status } from '../lib/types';

  let { status }: { status: Status } = $props();
</script>

<span class="status" style:--c="var(--st-{status})"><span class="dot" aria-hidden="true"></span>{STATUS_LABEL[status]}</span>

<style>
  .status {
    display: inline-flex;
    align-items: center;
    gap: 0.35em;
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--c);
    white-space: nowrap;
  }

  .dot {
    width: 0.55em;
    height: 0.55em;
    border-radius: 50%;
    background: var(--c);
  }
</style>
