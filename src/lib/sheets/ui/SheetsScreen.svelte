<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import { getCurrentCampaign } from '$lib/campaigns/service.svelte';
  import { t, type MessageKey } from '$lib/i18n';
  import { fingerprint, shortFingerprint } from '../fingerprint';
  import { currentPage, layoutPages, pagesInView, scrollTopOf } from '../layout';
  import { createViewer } from '../viewer.svelte';
  import { MAX_ZOOM, MIN_ZOOM, nextZoom, scaleFor, type ZoomMode } from '../zoom';
  import { createEditor, type Editor } from '../editor/editor.svelte';
  import { setPendingSave } from '../editor/pending';
  import EditorPanel from '../editor/ui/EditorPanel.svelte';
  import ZoneLayer from '../editor/ui/ZoneLayer.svelte';
  import { createPlay, type Play } from '../play/play.svelte';
  import { exportMessage, exportSheetPdf } from '../export/run';
  import { takeSnapshot } from '../history/service.svelte';
  import { readSheet, saveSheetValues } from '../play/service.svelte';
  import type { CharacterSheet } from '../play/types';
  import PlayBar from '../play/ui/PlayBar.svelte';
  import PlayLayer from '../play/ui/PlayLayer.svelte';
  import { rollOnSheet } from '../play/roll';
  import SheetList from '../play/ui/SheetList.svelte';
  import { SheetFileError } from '../template/library';
  import { getTemplates, readTemplatePdf, saveTemplateContent } from '../template/service.svelte';
  import TemplateLibrary from '../template/ui/TemplateLibrary.svelte';
  import { latestVersion, type StoredTemplate, type TemplateVersion } from '../template/types';
  import { pdfEngine, pickPdf } from './engine';
  import PageCanvas from './PageCanvas.svelte';

  const viewer = createViewer({ engine: pdfEngine, pick: pickPdf, fingerprint });
  // The zones of a template being edited, on the PDF of its latest version.
  let editing = $state.raw<{ name: string; number: number; editor: Editor }>();

  // The sheet being played, on the PDF of the version it stands on.
  let playing = $state.raw<{
    campaignId: string;
    sheetId: string;
    templateId: string;
    name: string;
    template: string;
    number: number;
    version: TemplateVersion;
    play: Play;
  }>();

  function stopEditing() {
    editing = undefined;
    setPendingSave(null);
  }

  function stopPlaying() {
    playing = undefined;
    setPendingSave(null);
  }

  /** Shows the PDF of a sheet and starts playing it; says why it could not, if so. */
  async function openSheet(
    sheet: CharacterSheet,
    campaignId: string
  ): Promise<{ key: MessageKey; values?: Record<string, string | number> } | undefined> {
    const template = getTemplates()?.find((item) => item.id === sheet.templateId);
    const version = template?.versions.find((item) => item.number === sheet.templateVersion);
    if (!template || !version) return { key: 'sheets.sheet.noTemplate' };
    try {
      const bytes = await readTemplatePdf(version.pdf);
      // Read again: what was typed since the list was made is in the base, not in the list.
      const fresh = (await readSheet(campaignId, sheet.id)) ?? sheet;
      await viewer.show({ name: version.pdf.name, bytes });
      const play = createPlay(version, fresh.values, {
        save: (values) => saveSheetValues(campaignId, sheet.id, values),
        roll: rollOnSheet
      });
      playing = {
        campaignId,
        sheetId: sheet.id,
        templateId: template.id,
        name: fresh.name,
        template: template.name,
        number: version.number,
        version,
        play
      };
      setPendingSave(() => play.flush());
      return undefined;
    } catch (error) {
      console.error(error);
      if (error instanceof SheetFileError) {
        return { key: `sheets.library.error.${error.reason}`, values: { name: template.name } };
      }
      return { key: 'sheets.error.unreadable' };
    }
  }

  /** The sheet being played, with what was typed saved first: the export reads the base. */
  async function whilePlaying<T>(action: (now: NonNullable<typeof playing>) => Promise<T>) {
    const now = playing;
    if (!now) return undefined;
    if (!(await now.play.flush())) return undefined;
    return action(now);
  }

  const exportPlaying = async () =>
    (await whilePlaying(async (now) => {
      const template = getTemplates()?.find((item) => item.id === now.templateId);
      if (!template) return { key: 'sheets.export.error.other' as const };
      return exportMessage(await exportSheetPdf(now.campaignId, now.sheetId, template), now.name);
    })) ?? { key: 'sheets.play.failed' as const };

  const snapshotPlaying = async () =>
    (await whilePlaying(async (now) =>
      (await takeSnapshot(now.campaignId, now.sheetId, ''))
        ? { key: 'sheets.play.snapshotDone' as const }
        : { key: 'sheets.play.snapshotFailed' as const }
    )) ?? { key: 'sheets.play.failed' as const };

  /** The PDF of the template's latest version is shown: its zones can be edited on it. */
  function startEditing(template: StoredTemplate) {
    const version = latestVersion(template);
    const now = viewer.state;
    if (now.status !== 'ready' || now.hash !== version.pdf.hash) return;
    const { doc: pdf } = now;
    const editor = createEditor(
      { zones: version.zones, variables: version.variables },
      version.pdf.pages,
      {
        newId: () => crypto.randomUUID(),
        save: (doc) => saveTemplateContent(template.id, version.number, doc),
        fields: () => pdf.fields()
      }
    );
    editing = { name: template.name, number: version.number, editor };
    setPendingSave(() => (editor.dirty ? editor.save() : Promise.resolve(true)));
  }

  // Leaving the screen saves what is being edited, then frees the document, its worker and every canvas.
  onDestroy(() => {
    if (editing?.editor.dirty) void editing.editor.save();
    if (playing?.play.dirty()) void playing.play.flush();
    setPendingSave(null);
    void viewer.close();
  });

  const shown = $derived(viewer.state);
  const ready = $derived(shown.status === 'ready' ? shown : undefined);

  let mode = $state<ZoomMode>('width');
  let space = $state({ width: 0, height: 0 });
  let scrollTop = $state(0);
  let region = $state<HTMLElement>();

  const scale = $derived(ready ? scaleFor(mode, ready.doc.sizes[0] ?? space, space) : 1);
  const layout = $derived(ready ? layoutPages(ready.doc.sizes, scale) : undefined);
  // The pages on screen and a screenful on each side: the others hold no canvas.
  const visible = $derived(
    layout ? pagesInView(layout, scrollTop, space.height, space.height) : []
  );
  const page = $derived(layout ? currentPage(layout, scrollTop, space.height) : 0);

  // A new document starts at the top, wherever the last one was left.
  $effect(() => {
    if (ready) {
      scrollTop = 0;
      if (region) region.scrollTop = 0;
    }
  });

  const megabytes = $derived(ready ? Math.round(ready.size / 104857.6) / 10 : 0);

  function measure(node: HTMLElement) {
    const observer = new ResizeObserver(() => {
      space = { width: node.clientWidth, height: node.clientHeight };
    });
    observer.observe(node);
    // Ctrl + wheel zooms; the listener cannot be passive to keep the page from zooming itself.
    let last = 0;
    const onwheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      if (event.timeStamp - last < 120) return;
      last = event.timeStamp;
      void zoomTo(nextZoom(scale, event.deltaY < 0 ? 1 : -1));
    };
    node.addEventListener('wheel', onwheel, { passive: false });
    return () => {
      observer.disconnect();
      node.removeEventListener('wheel', onwheel);
    };
  }

  /** Changes the zoom and keeps what is at the middle of the screen at the middle. */
  async function zoomTo(next: ZoomMode) {
    if (!region || !layout) return;
    const middle = (region.scrollTop + region.clientHeight / 2) / layout.height;
    mode = next;
    await tick();
    if (region && layout) {
      region.scrollTop = middle * layout.height - region.clientHeight / 2;
    }
  }

  function goTo(number: number) {
    if (!region || !layout) return;
    const target = Math.min(layout.tops.length, Math.max(1, Math.round(number))) - 1;
    region.scrollTop = scrollTopOf(layout, target);
  }

  function onkeydown(event: KeyboardEvent) {
    // Only the viewer itself: arrows and Page Down keep their meaning in the fields.
    if (event.target !== region || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key === '+' || event.key === '=') void zoomTo(nextZoom(scale, 1));
    else if (event.key === '-') void zoomTo(nextZoom(scale, -1));
    else return;
    event.preventDefault();
  }

  const focus = (node: HTMLElement) => node.focus({ preventScroll: true });
</script>

<section>
  <header>
    <h1 class="ornate">{t('module.sheets')}</h1>
    <button
      type="button"
      class="button"
      disabled={shown.status === 'loading' || editing !== undefined || playing !== undefined}
      onclick={() => void viewer.choose()}
    >
      {t(ready ? 'sheets.openAnother' : 'sheets.open')}
    </button>
  </header>

  {#if playing}
    <PlayBar
      play={playing.play}
      name={playing.name}
      template={playing.template}
      version={playing.number}
      onexport={exportPlaying}
      onsnapshot={snapshotPlaying}
      onclose={stopPlaying}
    />
  {:else if !editing}
    <SheetList
      disabled={shown.status === 'loading'}
      onopen={(sheet) => openSheet(sheet, getCurrentCampaign()?.id ?? '')}
    />
    <TemplateLibrary {ready} show={viewer.show} onedit={startEditing} />
  {/if}

  {#if shown.status === 'loading'}
    <p role="status" class="note">{t('sheets.loading', { name: shown.name })}</p>
  {:else if shown.status === 'failed'}
    <div class="alert" role="alert">
      {#if shown.name}<p><strong>{shown.name}</strong></p>{/if}
      <p>{t(`sheets.error.${shown.reason}`)}</p>
    </div>
  {:else if ready && layout}
    <div class="info">
      <strong class="name">{ready.name}</strong>
      <span>{t('sheets.pages', { count: ready.doc.pageCount })}</span>
      <span>{t('sheets.size', { megabytes })}</span>
      <details>
        <summary>
          {t('sheets.fingerprint')} <code>{shortFingerprint(ready.hash)}</code>
        </summary>
        <p><code class="hash">{ready.hash}</code></p>
        <p class="note">{t('sheets.fingerprintHelp')}</p>
      </details>
    </div>

    <div class="tools">
      <span class="group">
        <button
          type="button"
          class="button"
          aria-label={t('sheets.zoomOut')}
          disabled={scale <= MIN_ZOOM}
          onclick={() => void zoomTo(nextZoom(scale, -1))}
        >
          −
        </button>
        <output>{t('sheets.zoom', { scale })}</output>
        <button
          type="button"
          class="button"
          aria-label={t('sheets.zoomIn')}
          disabled={scale >= MAX_ZOOM}
          onclick={() => void zoomTo(nextZoom(scale, 1))}
        >
          +
        </button>
        <button
          type="button"
          class="button"
          aria-pressed={mode === 'width'}
          onclick={() => void zoomTo('width')}
        >
          {t('sheets.fitWidth')}
        </button>
        <button
          type="button"
          class="button"
          aria-pressed={mode === 'page'}
          onclick={() => void zoomTo('page')}
        >
          {t('sheets.fitPage')}
        </button>
      </span>
      <span class="group">
        <button
          type="button"
          class="button"
          aria-label={t('sheets.previousPage')}
          disabled={page === 0}
          onclick={() => goTo(page)}
        >
          ‹
        </button>
        <input
          type="number"
          aria-label={t('sheets.pageNumber')}
          min="1"
          max={ready.doc.pageCount}
          value={page + 1}
          onchange={(event) => {
            const input = event.currentTarget;
            if (input.valueAsNumber) goTo(input.valueAsNumber);
            else input.value = String(page + 1);
          }}
        />
        <span>{t('sheets.pageOf', { count: ready.doc.pageCount })}</span>
        <button
          type="button"
          class="button"
          aria-label={t('sheets.nextPage')}
          disabled={page >= ready.doc.pageCount - 1}
          onclick={() => goTo(page + 2)}
        >
          ›
        </button>
      </span>
    </div>
  {:else}
    <div class="empty">
      <p>{t('sheets.help')}</p>
      <p class="note">{t('sheets.limits')}</p>
    </div>
  {/if}

  {#if ready && layout}
    <div class="work">
      <!-- Focusable so that the arrow keys scroll it and + and − zoom it. -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
      <div
        class="viewer"
        role="region"
        aria-label={t('sheets.viewer', { name: ready.name })}
        tabindex="0"
        bind:this={region}
        onscroll={(event) => (scrollTop = event.currentTarget.scrollTop)}
        {onkeydown}
        {@attach measure}
        {@attach focus}
      >
        <div class="column" style:width={`${layout.width}px`} style:height={`${layout.height}px`}>
          {#each visible as index (index)}
            {@const size = layout.sizes[index]!}
            <div
              class="page"
              style:top={`${layout.tops[index]}px`}
              style:width={`${size.width}px`}
              style:height={`${size.height}px`}
            >
              <PageCanvas
                doc={ready.doc}
                page={index}
                {size}
                label={t('sheets.page', { number: index + 1, count: ready.doc.pageCount })}
              />
              {#if editing}
                <ZoneLayer editor={editing.editor} page={index} {size} />
              {:else if playing}
                <PlayLayer
                  play={playing.play}
                  pages={playing.version.pdf.pages}
                  page={index}
                  {size}
                />
              {/if}
            </div>
          {/each}
        </div>
      </div>
      {#if editing}
        <div class="side">
          <EditorPanel
            editor={editing.editor}
            name={editing.name}
            version={editing.number}
            {page}
            onclose={stopEditing}
          />
        </div>
      {/if}
    </div>
  {/if}
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    height: 100%;
    min-height: 0;
    padding: 0.75rem 1rem;
    /* In a small window, or at a large text size, the controls and the sheet scroll together. */
    overflow-y: auto;
  }

  section > :not(.work, .empty) {
    flex: none;
  }

  header,
  .info,
  .tools,
  .group {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1rem;
  }

  header {
    justify-content: space-between;
  }

  .group {
    gap: 0.5rem;
  }

  h1 {
    margin: 0;
    color: var(--accent);
    font-family: var(--font-head);
    font-size: 1.25rem;
  }

  .name {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .note,
  .info span {
    color: var(--muted);
  }

  p {
    margin: 0;
  }

  details {
    min-width: 0;
  }

  summary {
    cursor: pointer;
  }

  code {
    font-family: ui-monospace, monospace;
  }

  .hash {
    overflow-wrap: anywhere;
    user-select: all;
  }

  output {
    min-width: 4ch;
    text-align: center;
  }

  input {
    width: 4.5rem;
    padding: 0.25rem 0.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--bg);
    color: var(--fg);
    font: inherit;
  }

  button:disabled {
    cursor: default;
    opacity: 0.5;
  }

  .button[aria-pressed='true'] {
    border-color: var(--accent);
    color: var(--accent);
  }

  .alert {
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
    overflow-wrap: anywhere;
  }

  .empty {
    display: grid;
    flex: 1;
    place-content: center;
    gap: 0.5rem;
    text-align: center;
  }

  /* Never squeezed out of sight by the controls above it. */
  .work {
    display: flex;
    flex: 1 0 12rem;
    gap: 0.5rem;
    min-height: 0;
  }

  .viewer {
    flex: 1 1 0;
    min-width: 0;
    overflow: auto;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
  }

  .side {
    display: flex;
    flex: 0 0 22rem;
    min-width: 0;
  }

  .side > :global(.panel) {
    flex: 1 1 auto;
    min-height: 0;
  }

  /* In a narrow window the panel goes under the sheet. */
  @media (max-width: 56rem) {
    .work {
      flex-direction: column;
      flex-basis: auto;
    }

    .viewer {
      flex: 1 0 14rem;
    }

    .side {
      flex: none;
      max-height: 24rem;
    }
  }

  /* As wide as its widest page, and no narrower than the viewer: pages are centred in it. */
  .column {
    position: relative;
    min-width: 100%;
  }

  .page {
    position: absolute;
    left: 50%;
    transform: translateX(-50%);
    background: var(--raised);
    box-shadow: 0 0 0 1px var(--line);
  }
</style>
