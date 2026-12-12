<script lang="ts">
  import { resolve } from '$app/paths';
  import { t } from '$lib/i18n';
  import Icon from './Icon.svelte';
  import { getModule, HOME, type ModuleId } from './modules';
  import type { Tabs } from './tabs';

  let {
    tabs,
    active,
    onclose
  }: { tabs: Tabs; active: ModuleId | undefined; onclose: (id: ModuleId) => void } = $props();

  let bar: HTMLElement;

  // Keeps the active tab visible when the strip overflows.
  $effect(() => {
    if (!active || !tabs.includes(active)) return;
    const link = bar.querySelector('[aria-current="page"]');
    // The whole tab, so that its close button is visible too.
    link?.parentElement?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });

  // A vertical mouse wheel scrolls the strip sideways when tabs overflow.
  function scrollSideways(event: WheelEvent) {
    if (event.deltaX === 0) bar.scrollLeft += event.deltaY;
  }
</script>

<nav class="tabs" aria-label={t('nav.tabs')} bind:this={bar} onwheel={scrollSideways}>
  <ul>
    {#each tabs as id (id)}
      {@const module = getModule(id)}
      <li class:active={id === active}>
        <a href={resolve(module.path)} aria-current={id === active ? 'page' : undefined}>
          <Icon name={id} size={16} />
          <span>{t(module.label)}</span>
        </a>
        {#if id !== HOME}
          <button
            type="button"
            aria-label={t('tab.close', { name: t(module.label) })}
            title={t('tab.close', { name: t(module.label) })}
            onclick={() => onclose(id)}
          >
            <Icon name="close" size={14} />
          </button>
        {/if}
      </li>
    {/each}
  </ul>
</nav>

<style>
  .tabs {
    min-width: 0;
    overflow-x: auto;
    scrollbar-width: thin;
    scrollbar-color: var(--line) transparent;
    background: var(--panel);
    border-bottom: 1px solid var(--line);
  }

  ul {
    display: flex;
    height: 100%;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    flex: none;
    align-items: stretch;
    border-right: 1px solid var(--line);
    border-bottom: 2px solid transparent;
    color: var(--muted);
  }

  li.active {
    background: var(--bg);
    border-bottom-color: var(--accent);
    color: var(--fg);
  }

  li:hover {
    color: var(--fg);
  }

  a {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0 0.75rem;
    color: inherit;
    text-decoration: none;
    white-space: nowrap;
  }

  button {
    display: grid;
    place-items: center;
    flex: none;
    width: var(--close-target);
    padding: 0;
    background: none;
    border: 0;
    color: var(--muted);
    cursor: pointer;
  }

  button:hover {
    color: var(--accent);
  }
</style>
