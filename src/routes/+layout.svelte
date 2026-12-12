<script lang="ts">
  import '$lib/styles/tokens.css';
  import '$lib/styles/base.css';
  import { onMount, tick } from 'svelte';
  import { afterNavigate, goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { isTauri } from '$lib/app-info';
  import { findByShortcut } from '$lib/commands/command';
  import { currentCommands } from '$lib/commands/current.svelte';
  import { formatChord, KEYMAP, matches } from '$lib/commands/keymap';
  import Palette from '$lib/commands/Palette.svelte';
  import { getLocale, t } from '$lib/i18n';
  import { reportReady } from '$lib/report-ready';
  import Icon from '$lib/shell/Icon.svelte';
  import { getModule, HOME, moduleFromPath, type ModuleId } from '$lib/shell/modules';
  import Rail from '$lib/shell/Rail.svelte';
  import StatusBar from '$lib/shell/StatusBar.svelte';
  import TabBar from '$lib/shell/TabBar.svelte';
  import { adjacentTab, closeTab, INITIAL_TABS, openTab } from '$lib/shell/tabs';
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

  let paletteOpen = $state(false);

  const openModule = (id: ModuleId) => void goto(resolve(getModule(id).path));

  // What the palette lists and the shortcuts run: rebuilt when the state they depend on changes.
  const commands = $derived(
    currentCommands({
      tabs,
      active,
      openModule,
      closeTab: (id) => void close(id),
      cycleTab: (step) => openModule(adjacentTab(tabs, active ?? HOME, step))
    })
  );

  function onkeydown(event: KeyboardEvent) {
    if (KEYMAP.palette.some((chord) => matches(chord, event))) {
      event.preventDefault();
      if (!event.repeat) paletteOpen = !paletteOpen;
      return;
    }
    if (paletteOpen) return;
    const command = findByShortcut(commands, event, event.target as HTMLElement);
    if (!command) return;
    event.preventDefault();
    command.run();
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
  <div class="tabs-area">
    <TabBar {tabs} {active} onclose={close} />
    <button
      type="button"
      class="palette-button"
      title={t('palette.label')}
      aria-label={t('palette.open')}
      aria-keyshortcuts="Control+K"
      onclick={() => (paletteOpen = true)}
    >
      <Icon name="search" size={16} />
      <kbd>{formatChord(KEYMAP.palette[0]!, t)}</kbd>
    </button>
  </div>
  <main>{@render children()}</main>
  <div class="status-area"><StatusBar /></div>
</div>

<Palette bind:open={paletteOpen} {commands} />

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
    grid-template-columns: minmax(0, 1fr) auto;
  }

  .palette-button {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    padding: 0 0.75rem;
    border: 0;
    border-bottom: 1px solid var(--line);
    border-left: 1px solid var(--line);
    background: var(--panel);
    color: var(--muted);
    font: inherit;
    cursor: pointer;
  }

  .palette-button:hover {
    color: var(--fg);
  }

  kbd {
    font: inherit;
    font-size: 0.75rem;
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
