<script lang="ts">
  import { renderMarkdown } from '../lib/markdown';

  // A note's Markdown, formatted. The HTML is cleaned first: no scripts, styles or forms.
  let { text }: { text: string } = $props();
  const html = $derived(renderMarkdown(text));
</script>

<div class="md">{@html html}</div>

<style>
  .md {
    overflow-wrap: anywhere;
    line-height: 1.55;
  }

  .md :global(> :first-child) {
    margin-top: 0;
  }

  .md :global(> :last-child) {
    margin-bottom: 0;
  }

  .md :global(h1),
  .md :global(h2),
  .md :global(h3),
  .md :global(h4) {
    font-family: var(--font);
    margin: 1em 0 0.4em;
  }

  .md :global(h1) {
    font-size: 1.2rem;
  }

  .md :global(h2) {
    font-size: 1.08rem;
  }

  .md :global(h3),
  .md :global(h4) {
    font-size: 1rem;
  }

  .md :global(p),
  .md :global(ul),
  .md :global(ol),
  .md :global(blockquote),
  .md :global(pre),
  .md :global(table) {
    margin: 0 0 0.7em;
  }

  .md :global(ul),
  .md :global(ol) {
    padding-left: 1.3em;
  }

  .md :global(li + li) {
    margin-top: 0.15em;
  }

  /* To-do items ("- [ ] …"): a checkbox instead of the bullet. */
  .md :global(li:has(> input[type='checkbox'])) {
    list-style: none;
  }

  .md :global(li > input[type='checkbox']) {
    margin: 0 0.45em 0 -1.25em;
    vertical-align: -0.1em;
  }

  .md :global(blockquote) {
    border-left: 3px solid var(--border);
    padding-left: 0.8em;
    color: var(--text-2);
  }

  .md :global(code) {
    background: var(--surface-2);
    padding: 0.05em 0.3em;
    border-radius: 4px;
    font-size: 0.88em;
  }

  .md :global(pre) {
    background: var(--surface-2);
    padding: 0.7em 0.9em;
    border-radius: var(--radius-sm);
    overflow-x: auto;
  }

  .md :global(pre code) {
    background: none;
    padding: 0;
  }

  .md :global(table) {
    border-collapse: collapse;
    display: block;
    overflow-x: auto;
  }

  .md :global(th),
  .md :global(td) {
    border: 1px solid var(--border);
    padding: 0.3em 0.6em;
    text-align: left;
  }

  .md :global(hr) {
    border: 0;
    border-top: 1px solid var(--border);
  }
</style>
