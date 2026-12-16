<script lang="ts">
  import { t } from '$lib/i18n';
  import { fitScale, nextZoom } from './zoom';

  let { name, url, onclose }: { name: string; url: string; onclose: () => void } = $props();

  let dialog: HTMLDialogElement;
  /** `null` to fit the window. */
  let zoom = $state<number | null>(null);
  let natural = $state({ width: 0, height: 0 });
  let space = $state({ width: 0, height: 0 });
  let failed = $state(false);
  let dragged: { x: number; y: number } | null = null;

  // Nothing to zoom until the picture is there.
  const ready = $derived(!failed && natural.width > 0);
  const scale = $derived(zoom ?? fitScale(natural, space));

  const show = (node: HTMLDialogElement) => node.showModal();

  function measure(node: HTMLElement) {
    const observer = new ResizeObserver(() => {
      space = { width: node.clientWidth, height: node.clientHeight };
    });
    observer.observe(node);
    return () => observer.disconnect();
  }

  // Dragging moves a large map around; the scrollbars and arrow keys do it too.
  function onpointerdown(event: PointerEvent & { currentTarget: HTMLElement }) {
    if (event.button !== 0 || zoom === null) return;
    dragged = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onpointermove(event: PointerEvent & { currentTarget: HTMLElement }) {
    if (!dragged) return;
    event.currentTarget.scrollBy(dragged.x - event.clientX, dragged.y - event.clientY);
    dragged = { x: event.clientX, y: event.clientY };
  }

  const release = () => (dragged = null);
</script>

<dialog bind:this={dialog} aria-labelledby="viewer-title" {onclose} {@attach show}>
  <header>
    <h4 id="viewer-title">{name}</h4>
    <span class="tools">
      <button
        type="button"
        class="button"
        aria-label={t('media.zoomOut')}
        disabled={!ready || nextZoom(scale, -1) === scale}
        onclick={() => (zoom = nextZoom(scale, -1))}
      >
        −
      </button>
      <output>{t('media.zoom', { scale })}</output>
      <button
        type="button"
        class="button"
        aria-label={t('media.zoomIn')}
        disabled={!ready || nextZoom(scale, 1) === scale}
        onclick={() => (zoom = nextZoom(scale, 1))}
      >
        +
      </button>
      <button
        type="button"
        class="button"
        aria-pressed={zoom === null}
        onclick={() => (zoom = null)}
      >
        {t('media.fit')}
      </button>
      <button type="button" class="button" onclick={() => dialog.close()}>
        {t('media.close')}
      </button>
    </span>
  </header>
  <!-- Focusable so that the arrow keys scroll it. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div
    class="space"
    class:zoomed={zoom !== null}
    role="region"
    aria-label={name}
    tabindex="0"
    {onpointerdown}
    {onpointermove}
    onpointerup={release}
    onpointercancel={release}
    {@attach measure}
  >
    {#if failed}
      <p>{t('media.missing')}</p>
    {:else}
      <img
        src={url}
        alt={name}
        draggable="false"
        style:width={zoom === null ? undefined : `${natural.width * zoom}px`}
        onload={(event) => {
          const { naturalWidth: width, naturalHeight: height } =
            event.currentTarget as HTMLImageElement;
          natural = { width, height };
        }}
        onerror={() => (failed = true)}
      />
    {/if}
  </div>
</dialog>

<style>
  dialog {
    width: calc(100vw - 2rem);
    height: calc(100vh - 2rem);
    max-width: none;
    max-height: none;
    padding: 0;
    overflow: hidden;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
    background: var(--panel);
    color: var(--fg);
  }

  dialog[open] {
    display: flex;
    flex-direction: column;
  }

  dialog::backdrop {
    background: color-mix(in srgb, var(--bg) 70%, transparent);
  }

  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
    padding: 0.5rem 0.75rem;
    border-bottom: 1px solid var(--line);
  }

  h4 {
    min-width: 0;
    margin: 0;
    color: var(--accent);
    font-family: var(--font-head);
    font-size: 1rem;
    overflow-wrap: anywhere;
  }

  .tools {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }

  output {
    min-width: 4ch;
    text-align: center;
  }

  button:disabled {
    cursor: default;
    opacity: 0.5;
  }

  .space {
    display: flex;
    flex: 1;
    min-height: 0;
    overflow: auto;
    background: var(--bg);
  }

  .zoomed {
    cursor: grab;
  }

  /* Centred, and still reachable by scrolling when larger than the space. */
  img,
  p {
    margin: auto;
  }

  img {
    flex: none;
    width: 100%;
    height: 100%;
    object-fit: scale-down;
  }

  .zoomed img {
    height: auto;
  }
</style>
