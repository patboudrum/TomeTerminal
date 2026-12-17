<script lang="ts">
  import { t } from '$lib/i18n';
  import { renderMarkdown } from '../render';

  let { body }: { body: string } = $props();

  const html = $derived(renderMarkdown(body));
</script>

<!-- A region that scrolls must be reachable with the keyboard. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="preview" role="region" aria-label={t('journal.preview')} tabindex="0">
  {#if body.trim()}
    <!-- Raw HTML of the source is escaped, see `render.ts`. -->
    <!-- eslint-disable-next-line svelte/no-at-html-tags -->
    {@html html}
  {:else}
    <p class="empty">{t('journal.preview.empty')}</p>
  {/if}
</div>

<style>
  .preview {
    height: 100%;
    min-height: 12rem;
    padding: 0 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: auto;
    overflow-wrap: anywhere;
    line-height: 1.6;
    user-select: text;
  }

  .empty {
    color: var(--muted);
  }

  .preview :global(:is(h1, h2, h3, h4)) {
    color: var(--accent);
    font-family: var(--font-head);
    line-height: 1.3;
  }

  .preview :global(blockquote) {
    margin-inline: 0;
    padding-left: 0.75rem;
    border-left: 3px solid var(--line);
    color: var(--muted);
  }

  .preview :global(:is(pre, code)) {
    background: var(--raised);
    border-radius: var(--radius);
  }

  .preview :global(pre) {
    padding: 0.5rem 0.75rem;
    overflow: auto;
  }

  .preview :global(hr) {
    border: 0;
    border-top: 1px solid var(--line);
  }

  .preview :global(:is(th, td)) {
    padding: 0.25rem 0.5rem;
    border: 1px solid var(--line);
  }

  .preview :global(table) {
    border-collapse: collapse;
  }

  .preview :global(.link) {
    color: var(--accent);
    text-decoration: underline;
  }

  .preview :global(.image) {
    color: var(--muted);
    font-style: italic;
  }
</style>
