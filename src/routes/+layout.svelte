<script lang="ts">
  import '$lib/styles/tokens.css';
  import '$lib/styles/base.css';
  import { onMount, tick, untrack } from 'svelte';
  import { afterNavigate, beforeNavigate, goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { invoke } from '@tauri-apps/api/core';
  import { emitTo } from '@tauri-apps/api/event';
  import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
  import { refreshAi } from '$lib/ai/service.svelte';
  import { APP_NAME, isTauri } from '$lib/app-info';
  import type { ElementKind, MediaKind } from '$lib/campaigns/types';
  import { showInCampaigns } from '$lib/campaigns/ui/navigate';
  import { applyTarget, type CampaignTarget } from '$lib/campaigns/ui/target';
  import {
    getCurrentCampaign,
    mirrorCampaigns,
    playScene,
    setCurrentCampaign
  } from '$lib/campaigns/service.svelte';
  import { rollCommand } from '$lib/commands/app-commands';
  import { findByShortcut } from '$lib/commands/command';
  import { currentCommands } from '$lib/commands/current.svelte';
  import { formatChord, KEYMAP, matches } from '$lib/commands/keymap';
  import Palette from '$lib/commands/Palette.svelte';
  import { mirrorRolls } from '$lib/dice/history/service.svelte';
  import { mirrorMacros } from '$lib/dice/macros/service.svelte';
  import { roll, showRoll } from '$lib/dice/ui/roller.svelte';
  import { mirrorHistory } from '$lib/history/undo.svelte';
  import { mirrorJournal } from '$lib/journal/service.svelte';
  import {
    appendToJournal,
    flushJournal,
    newEntry,
    releaseJournal
  } from '$lib/journal/session.svelte';
  import { getLocale, t } from '$lib/i18n';
  import { mirrorOracleHistory } from '$lib/oracles/history/service.svelte';
  import { mirrorPacks } from '$lib/oracles/packs/service.svelte';
  import { mirrorScene } from '$lib/oracles/scene/service.svelte';
  import type { Likelihood, MeaningOracle, SceneKind } from '$lib/oracles/types';
  import {
    askQuestion,
    drawFromScene,
    drawWords,
    oracleForm,
    runGenerator,
    showEntry
  } from '$lib/oracles/ui/oracle.svelte';
  import { reportReady } from '$lib/report-ready';
  import { getChoices, mirrorPreferences } from '$lib/settings/preferences.svelte';
  import { flushEditor } from '$lib/sheets/editor/pending';
  import DetachedBar from '$lib/shell/DetachedBar.svelte';
  import Icon from '$lib/shell/Icon.svelte';
  import { getModule, HOME, moduleFromPath, type ModuleId } from '$lib/shell/modules';
  import Rail from '$lib/shell/Rail.svelte';
  import StatusBar from '$lib/shell/StatusBar.svelte';
  import TabBar from '$lib/shell/TabBar.svelte';
  import { adjacentTab, closeTab, INITIAL_TABS, openTab } from '$lib/shell/tabs';
  import { applyAppearance } from '$lib/skins';
  import { getTables, mirrorTables } from '$lib/tables/library/service.svelte';
  import { draw, showDraw } from '$lib/tables/ui/drawer.svelte';
  import { screen } from '$lib/tables/ui/screen.svelte';
  import { mirrorTrash, refreshTrash } from '$lib/trash/service.svelte';
  import { followMain, ownModule, tellMain } from '$lib/windows/client';
  import { guardClose } from '$lib/windows/closing';
  import {
    attachModule,
    detachModule,
    focusWindow,
    getDetached,
    watchDetached
  } from '$lib/windows/detached.svelte';
  import { publish, serveDetachedWindows, takeSnapshot } from '$lib/windows/host';
  import { detachedLabel } from '$lib/windows/label';
  import { SHOW_EVENT } from '$lib/windows/protocol';
  import type { Snapshot } from '$lib/windows/protocol';
  import { runDetachedSelfCheck } from '$lib/windows/self-check';

  let { children } = $props();

  // The assistant is looked at again when it is turned on or its address changes, in every window
  // (a detached settings screen included), and at start. Nothing is asked while it is off (the
  // default). A string, so that another setting changing does not wake this up.
  const assistant = $derived(
    [
      getChoices().aiEnabled === true,
      getChoices().aiProvider ?? '',
      getChoices().aiUrl ?? '',
      getChoices().aiOpenAiUrl ?? ''
    ].join('|')
  );
  $effect(() => {
    void assistant;
    untrack(() => void refreshAi());
  });

  let tabs = $state.raw(INITIAL_TABS);
  let shell: HTMLElement;
  const active = $derived(moduleFromPath(page.url.pathname)?.id);

  const multiWindow = isTauri();
  const windowTitle = (id: ModuleId) => `${t(getModule(id).label)} — ${APP_NAME}`;

  // A module lives in one window: going to it leads there.
  beforeNavigate((navigation) => {
    if (navigation.type === 'leave' || !navigation.to) return;
    const target = moduleFromPath(navigation.to.url.pathname)?.id;
    if (!target) return;
    if (ownModule) {
      if (target === ownModule) return;
      navigation.cancel();
      void tellMain('open', target);
    } else if (getDetached().includes(target)) {
      navigation.cancel();
      void focusWindow(target);
    }
  });

  // The URL is the source of truth: navigating to a module opens its tab.
  afterNavigate(() => {
    if (active) tabs = openTab(tabs, active);
  });

  $effect(() => {
    document.documentElement.lang = getLocale();
  });

  // Re-runs whenever the skin or the density changes.
  $effect(() => applyAppearance(document.documentElement));

  async function detach(id: ModuleId) {
    // The new window reads what is on disk. On failure the journal says why, and stays.
    if (id === 'play' && !(await releaseJournal())) return;
    try {
      await detachModule(id, windowTitle(id));
    } catch (error) {
      console.error(error);
      return;
    }
    await close(id);
  }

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

  const attachOwn = () => ownModule && void tellMain('attach', ownModule);

  const windows = multiWindow
    ? {
        detached: ownModule !== undefined,
        detach: (id: ModuleId) => void detach(id),
        attach: attachOwn,
        close: () => ownModule && void attachModule(ownModule)
      }
    : undefined;

  // What the palette lists and the shortcuts run: rebuilt when the state they depend on changes.
  const commands = $derived(
    currentCommands({
      tabs: ownModule ? [] : tabs,
      active,
      windows,
      openModule,
      rollNotation,
      drawTable,
      consultOracle,
      suggestWords,
      drawFromScene: showSceneDraw,
      runGenerator: showGenerated,
      openCampaign,
      openScene,
      openElements,
      openMedia,
      newJournalEntry,
      closeTab: (id) => void close(id),
      cycleTab: (step) => openModule(adjacentTab(tabs, active ?? HOME, step))
    })
  );

  // From the palette, a roll is made from anywhere and shown in its module.
  function rollNotation(notation: string) {
    roll(notation);
    openModule('dice');
  }

  function drawTable(id: string) {
    const found = getTables()?.find((stored) => stored.table.id === id);
    if (found) {
      // The table drawn from must be in the list, to be shown beside it.
      screen.query = '';
      screen.favoritesOnly = false;
      draw(found.table);
    }
    openModule('tables');
  }

  function consultOracle(likelihood: Likelihood) {
    oracleForm.question = '';
    oracleForm.likelihood = likelihood;
    askQuestion('', likelihood);
    openModule('oracles');
  }

  function suggestWords(oracle: MeaningOracle) {
    oracleForm.question = '';
    drawWords('', oracle);
    openModule('oracles');
  }

  function showSceneDraw(kind: SceneKind) {
    oracleForm.question = '';
    drawFromScene('', kind);
    openModule('oracles');
  }

  function showGenerated(packId: string, generatorId: string) {
    oracleForm.question = '';
    runGenerator(packId, generatorId);
    openModule('oracles');
  }

  function openCampaign(campaignId: string) {
    void setCurrentCampaign(campaignId);
    void showInCampaigns({ view: 'campaign', campaignId });
  }

  function openScene(sceneId: string) {
    const campaign = getCurrentCampaign();
    if (!campaign) return;
    void playScene(campaign.id, sceneId);
    void showInCampaigns({ view: 'story', campaignId: campaign.id });
  }

  function openElements(kind: ElementKind) {
    const campaignId = getCurrentCampaign()?.id;
    if (campaignId) void showInCampaigns({ view: 'elements', campaignId, kind });
  }

  function openMedia(kind: MediaKind) {
    const campaignId = getCurrentCampaign()?.id;
    if (campaignId) void showInCampaigns({ view: 'media', campaignId, kind });
  }

  function newJournalEntry() {
    const campaignId = getCurrentCampaign()?.id;
    if (!campaignId) return;
    // In whichever window the journal is.
    if (!ownModule && getDetached().includes('play')) {
      void emitTo(detachedLabel('play'), SHOW_EVENT, { newEntryIn: campaignId });
    } else void newEntry(campaignId);
    openModule('play');
  }

  const suggest = (query: string) => rollCommand(query, t, rollNotation);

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

  // The title of a detached window follows the language.
  $effect(() => {
    if (ownModule) void invoke('set_window_title', { title: windowTitle(ownModule) });
  });

  // Keeps the detached windows in step with the shared state.
  $effect(() => {
    if (ownModule) return;
    const snapshot = takeSnapshot();
    if (getDetached().length > 0) void publish(snapshot);
  });

  function mirror(snapshot: Snapshot) {
    mirrorPreferences(snapshot.choices, snapshot.warning);
    mirrorHistory(snapshot);
    mirrorTrash(snapshot.trash, snapshot.trashFailed, snapshot.trashNeedsParent);
    showRoll(snapshot.roll);
    mirrorRolls(snapshot.history, snapshot.historyFailed);
    mirrorMacros(snapshot.macros, snapshot.macrosFailed);
    mirrorTables(snapshot.tables, snapshot.tablesFailed);
    showDraw(snapshot.draw);
    showEntry(snapshot.oracle);
    mirrorOracleHistory(snapshot.oracleHistory, snapshot.oracleFailed);
    mirrorScene(snapshot.scene, snapshot.sceneFailed);
    mirrorPacks(snapshot.packs, snapshot.packsFailed);
    mirrorCampaigns(snapshot.campaigns, snapshot.campaignsUnreadable, snapshot.campaignsFailed);
    mirrorJournal(snapshot.journalRevision);
  }

  async function startDetached() {
    if (ownModule === 'campaigns') {
      await getCurrentWebviewWindow().listen<CampaignTarget>(SHOW_EVENT, (event) =>
        applyTarget(event.payload)
      );
    }
    if (ownModule === 'play') {
      type Asked = { newEntryIn: string } | { append: { campaignId: string; block: string } };
      await getCurrentWebviewWindow().listen<Asked>(SHOW_EVENT, ({ payload }) => {
        if ('newEntryIn' in payload) void newEntry(payload.newEntryIn);
        else void appendToJournal(payload.append.campaignId, payload.append.block);
      });
    }
    await guardClose(flushJournal);
    await followMain(mirror);
    await runDetachedSelfCheck();
  }

  /** Closing the main window quits: a template being edited, and a detached journal, save first. */
  async function saveEverything(): Promise<boolean> {
    if (!(await flushEditor())) return false;
    if (getDetached().includes('play') && !(await attachModule('play'))) return false;
    return flushJournal();
  }

  async function startMain() {
    // For the count in the status bar.
    void refreshTrash();
    if (!isTauri()) return;
    await serveDetachedWindows(openModule);
    await watchDetached();
    await guardClose(saveEverything);
    // Used by the CI smoke test.
    await reportReady();
  }

  onMount(() => {
    void (ownModule ? startDetached() : startMain());
  });
</script>

<svelte:window {onkeydown} />

{#snippet paletteButton()}
  <button
    type="button"
    class="bar-button palette-button"
    title={t('palette.label')}
    aria-label={t('palette.open')}
    aria-keyshortcuts="Control+K"
    onclick={() => (paletteOpen = true)}
  >
    <Icon name="search" size={16} />
    <kbd>{formatChord(KEYMAP.palette[0]!, t)}</kbd>
  </button>
{/snippet}

<div class="shell" class:detached={ownModule} bind:this={shell}>
  {#if ownModule}
    <div class="tabs-area">
      <DetachedBar module={ownModule} onattach={attachOwn} />
      {@render paletteButton()}
    </div>
  {:else}
    <div class="rail-area"><Rail {active} detached={getDetached()} /></div>
    <div class="tabs-area">
      <TabBar {tabs} {active} onclose={close} />
      {#if multiWindow && active && active !== HOME}
        <button
          type="button"
          class="bar-button detach-button"
          title={t('window.detach')}
          aria-label={t('window.detach')}
          onclick={() => active && detach(active)}
        >
          <Icon name="detach" size={16} />
        </button>
      {/if}
      {@render paletteButton()}
    </div>
  {/if}
  <main>{@render children()}</main>
  <div class="status-area"><StatusBar /></div>
</div>

<Palette bind:open={paletteOpen} {commands} {suggest} />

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

  .shell.detached {
    grid-template:
      'tabs' var(--bar-height)
      'main' minmax(0, 1fr)
      'status' var(--status-height)
      / minmax(0, 1fr);
  }

  .rail-area {
    grid-area: rail;
  }

  .tabs-area {
    grid-area: tabs;
    grid-template-columns: minmax(0, 1fr);
    grid-auto-columns: auto;
    grid-auto-flow: column;
  }

  .bar-button {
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

  .bar-button:hover {
    color: var(--fg);
  }

  kbd {
    font: inherit;
    font-size: 0.75rem;
  }

  /* Positioned: what is absolute in a page (text for screen readers) scrolls with it, instead of
     making the whole window taller. */
  main {
    position: relative;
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
