<script lang="ts">
  import '$lib/styles/tokens.css';
  import '$lib/styles/base.css';
  import { onMount, tick } from 'svelte';
  import { afterNavigate, goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { isTauri } from '$lib/app-info';
  import { historyShortcut } from '$lib/history/shortcuts';
  import { redo, undo } from '$lib/history/undo.svelte';
  import { getLocale } from '$lib/i18n';
  import { reportReady } from '$lib/report-ready';
  import { getModule, HOME, moduleFromPath, type ModuleId } from '$lib/shell/modules';
  import Rail from '$lib/shell/Rail.svelte';
  import StatusBar from '$lib/shell/StatusBar.svelte';
  import TabBar from '$lib/shell/TabBar.svelte';
  import { closeTab, INITIAL_TABS, openTab } from '$lib/shell/tabs';
  import { applyAppearance } from '$lib/skins';
  import { refreshTrash } from '$lib/trash/service.svelte';

  let { children } = $props();

  let tabs = $state.raw(INITIAL_TABS);
  let shell: HTMLElement;
  const active = $derived(moduleFromPath(page.url.pathname)?.id);

  // The URL is the source of truth: navigating to a module opens its tab.
  afterNavigate(() => {
    if (active) tabs = openTab(tabs, active);
  });

  $effect(() => {
    document.documentElement.lang = getLocale();
  });

  // Re-runs whenever the skin or the density changes.
  $effect(() => applyAppearance(document.documentElement));

  async function close(id: ModuleId) {
    const next = closeTab(tabs, id, active ?? HOME);
    tabs = next.tabs;
    if (active && next.active !== active) await goto(resolve(getModule(next.active).path));
    // The focused close button is gone: keep keyboard users on the tab strip.
    await tick();
    shell.querySelector<HTMLElement>('.tabs [aria-current="page"]')?.focus();
  }

  function onkeydown(event: KeyboardEvent) {
    const action = historyShortcut(event, event.target as HTMLElement);
    if (!action) return;
    event.preventDefault();
    void (action === 'undo' ? undo() : redo());
  }

  onMount(() => {
    // For the count in the status bar.
    void refreshTrash();
    // Used by the CI smoke test.
    if (isTauri()) void reportReady();
  });
</script>

<svelte:window {onkeydown} />

<div class="shell" bind:this={shell}>
  <div class="rail-area"><Rail {active} /></div>
  <div class="tabs-area"><TabBar {tabs} {active} onclose={close} /></div>
  <main>{@render children()}</main>
  <div class="status-area"><StatusBar /></div>
</div>

<style>
  .shell {
    display: grid;
    grid-template:
      'rail tabs' var(--bar-height)
      'rail main' minmax(0, 1fr)
      'status status' var(--status-height)
      / var(--rail-width) minmax(0, 1fr);
    height: 100vh;
  }

  .rail-area {
    grid-area: rail;
  }

  .tabs-area {
    grid-area: tabs;
  }

  main {
    grid-area: main;
    overflow: auto;
  }

  .status-area {
    grid-area: status;
  }

  /* Lets each bar fill its grid cell. */
  .shell > div {
    display: grid;
    min-width: 0;
    min-height: 0;
  }
</style>
