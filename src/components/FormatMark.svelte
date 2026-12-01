<script lang="ts">
  import { FORMATS, formatOf } from '../lib/links';

  // A short badge for what a link points to: WEB, DOC, PDF, TRAIL…
  let { url }: { url: string } = $props();
  const f = $derived(formatOf(url));
  const group = $derived(['doc', 'sheet', 'slides', 'form', 'drive', 'folder'].includes(f) ? 'google' : f === 'trailhead' ? 'trail' : f === 'video' ? 'video' : 'plain');
</script>

<span class="mark {group}" title={FORMATS[f].label}>{FORMATS[f].mark}</span>

<style>
  .mark {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 3.6em;
    height: 1.7em;
    padding: 0 0.4em;
    border-radius: 5px;
    font-size: 0.66rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    background: var(--surface-2);
    color: var(--text-2);
  }

  .google {
    background: var(--ok-soft);
    color: var(--ok);
  }

  .trail {
    background: var(--wash-1);
    color: var(--series-1);
  }

  .video {
    background: var(--danger-soft);
    color: var(--danger);
  }
</style>
