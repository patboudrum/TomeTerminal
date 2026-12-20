<script lang="ts">
  import { findLinked } from '$lib/campaigns/links';
  import type { CampaignElement } from '$lib/campaigns/types';
  import { t } from '$lib/i18n';
  import { renderMarkdown } from '../render';

  let {
    body,
    elements,
    onfollow
  }: {
    body: string;
    elements: readonly CampaignElement[];
    onfollow: (elementId: string) => void;
  } = $props();

  function find(name: string) {
    const element = findLinked(elements, name);
    if (!element) return undefined;
    const kind = t(`trash.kind.${element.kind}` as const);
    return { id: element.id, title: t('journal.link.title', { kind, name: element.name }) };
  }

  const html = $derived(renderMarkdown(body, { find, missing: t('journal.link.missing') }));

  // The buttons come with the HTML: one listener hears them all.
  function follows(node: HTMLElement) {
    const click = (event: Event) => {
      const link = (event.target as Element).closest<HTMLElement>('button[data-element]');
      if (link) onfollow(link.dataset.element!);
    };
    node.addEventListener('click', click);
    return () => node.removeEventListener('click', click);
  }
</script>

<!-- A region that scrolls must be reachable with the keyboard. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="preview" role="region" aria-label={t('journal.preview')} tabindex="0" {@attach follows}>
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

  /* Written by a model: set apart from what the player wrote, by more than a colour. */
  .preview :global(blockquote.ai-generated) {
    border-left: 3px dashed var(--accent);
    background: var(--panel);
    color: inherit;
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

  .preview :global(.wiki) {
    padding: 0;
    border: 0;
    border-radius: var(--radius);
    background: none;
    color: var(--accent);
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }

  .preview :global(.wiki.missing) {
    color: var(--muted);
    text-decoration: underline dotted;
    cursor: help;
  }

  .preview :global(.image) {
    color: var(--muted);
    font-style: italic;
  }
</style>
