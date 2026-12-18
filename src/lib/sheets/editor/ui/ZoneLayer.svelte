<script lang="ts">
  import { t, type MessageKey } from '$lib/i18n';
  import type { Size } from '../../zoom';
  import type { Editor } from '../editor.svelte';
  import { HANDLES, type Handle, type Point } from '../geometry';
  import { editorKey } from '../keys';
  import type { Zone } from '../../template/types';

  let {
    editor,
    page,
    size
  }: {
    editor: Editor;
    /** From 0. */
    page: number;
    /** On screen, in CSS pixels. */
    size: Size;
  } = $props();

  /** How near, on screen, an edge must come to a line to be drawn to it. */
  const MAGNET_PIXELS = 6;

  const points = $derived(editor.pages[page]!);
  // Screen pixels per point of the page.
  const k = $derived(size.width / points.width);
  const zones = $derived(editor.doc.zones.filter((zone) => zone.page === page));
  const alone = $derived(editor.selection.size === 1 ? [...editor.selection][0] : undefined);
  const guides = $derived(editor.dragPage === page ? (editor.preview?.guides ?? []) : []);
  const drawn = $derived(editor.dragPage === page ? editor.preview?.drawn : null);

  let layer: HTMLElement;
  let origin: Point | undefined;

  const rectOf = (zone: Zone) => editor.preview?.rects.get(zone.id) ?? zone.rect;

  function place(rect: { x: number; y: number; width: number; height: number }) {
    return `left:${rect.x * k}px;top:${rect.y * k}px;width:${rect.width * k}px;height:${rect.height * k}px`;
  }

  const nameOf = (zone: Zone) =>
    zone.label ||
    editor.doc.variables.find((variable) => variable.id === zone.variable)?.label ||
    '';

  const pointOf = (event: PointerEvent): Point => {
    const box = layer.getBoundingClientRect();
    return { x: (event.clientX - box.left) / k, y: (event.clientY - box.top) / k };
  };

  function onpointerdown(event: PointerEvent) {
    if (event.button !== 0 || editor.dragging) return;
    const target = event.target as Element;
    const zone = target.closest<HTMLElement>('[data-zone]');
    const handle = target.closest<HTMLElement>('[data-handle]');
    const additive = event.shiftKey || event.ctrlKey || event.metaKey;
    if (zone && handle) {
      editor.press(zone.dataset.zone!, false);
      editor.beginResize(zone.dataset.zone!, handle.dataset.handle as Handle);
    } else if (zone) {
      editor.press(zone.dataset.zone!, additive);
      if (!additive) editor.beginMove(zone.dataset.zone!);
    } else {
      editor.beginDraw(page, pointOf(event));
    }
    origin = { x: event.clientX, y: event.clientY };
    layer.setPointerCapture(event.pointerId);
    layer.focus({ preventScroll: true });
    event.preventDefault();
  }

  function onpointermove(event: PointerEvent) {
    if (!origin || !editor.dragging) return;
    editor.dragBy((event.clientX - origin.x) / k, (event.clientY - origin.y) / k, {
      // Alt held: for this move, no magnet.
      magnet: editor.magnet && !event.altKey,
      threshold: MAGNET_PIXELS / k
    });
  }

  function onpointerup() {
    origin = undefined;
    editor.endDrag();
  }

  function onkeydown(event: KeyboardEvent) {
    const zone = (event.target as Element).closest<HTMLElement>('[data-zone]');
    // Enter or Space on a focused zone chooses it, as a click does.
    if (zone && (event.key === 'Enter' || event.key === ' ') && !event.ctrlKey && !event.altKey) {
      editor.press(zone.dataset.zone!, event.shiftKey);
    } else if (!editorKey(event, editor, page)) return;
    event.preventDefault();
    // Ctrl+Z here is the editor's: the application's history is not asked.
    event.stopPropagation();
  }
</script>

<!-- The pointer draws and drags here; the keys (arrows, Delete, copy, paste) work where it last pressed. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  bind:this={layer}
  class="layer"
  class:drawing={editor.dragging}
  role="group"
  aria-label={t('sheets.editor.layer', { number: page + 1 })}
  tabindex="-1"
  {onpointerdown}
  {onpointermove}
  {onpointerup}
  onpointercancel={() => editor.cancelDrag()}
  {onkeydown}
>
  {#each zones as zone (zone.id)}
    {@const selected = editor.selection.has(zone.id)}
    <div
      class="zone"
      class:selected
      class:locked={zone.locked}
      data-zone={zone.id}
      role="button"
      tabindex="0"
      aria-pressed={selected}
      aria-label={t(zone.locked ? 'sheets.editor.zone.aria.locked' : 'sheets.editor.zone.aria', {
        kind: t(`sheets.editor.kind.${zone.kind}` as MessageKey),
        label: nameOf(zone)
      })}
      style={place(rectOf(zone))}
    >
      <span class="tag">{nameOf(zone)}</span>
      {#if zone.id === alone && !zone.locked}
        {#each HANDLES as handle (handle)}
          <span class="handle {handle}" data-handle={handle} aria-hidden="true"></span>
        {/each}
      {/if}
    </div>
  {/each}
  {#if drawn}
    <div class="zone selected" aria-hidden="true" style={place(drawn)}></div>
  {/if}
  {#each guides as guide, index (index)}
    <div
      class="guide {guide.axis}"
      aria-hidden="true"
      style={guide.axis === 'x' ? `left:${guide.at * k}px` : `top:${guide.at * k}px`}
    ></div>
  {/each}
</div>

<style>
  .layer {
    position: absolute;
    inset: 0;
    cursor: crosshair;
    outline: none;
  }

  .layer:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }

  .zone {
    position: absolute;
    box-sizing: border-box;
    border: 1px solid var(--accent);
    background: color-mix(in srgb, var(--accent) 14%, transparent);
    /* A thin light edge, so that the zone shows on dark parts of the sheet as well. */
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--bg) 70%, transparent);
    cursor: move;
    overflow: visible;
  }

  .zone:hover {
    background: color-mix(in srgb, var(--accent) 24%, transparent);
  }

  .zone.selected {
    border-width: 2px;
    background: color-mix(in srgb, var(--accent) 28%, transparent);
  }

  .zone:focus-visible {
    outline: 2px solid var(--fg);
    outline-offset: 1px;
  }

  /* A locked zone shows it cannot be moved: dashed, and the arrow instead of the cross. */
  .zone.locked {
    border-style: dashed;
    cursor: default;
  }

  .tag {
    display: block;
    overflow: hidden;
    padding: 0 0.2rem;
    color: var(--fg);
    font-size: 0.7rem;
    line-height: 1.2;
    text-overflow: ellipsis;
    white-space: nowrap;
    pointer-events: none;
    text-shadow: 0 0 2px var(--bg);
  }

  .handle {
    position: absolute;
    width: 10px;
    height: 10px;
    box-sizing: border-box;
    border: 1px solid var(--accent);
    background: var(--bg);
    transform: translate(-50%, -50%);
  }

  .handle.n,
  .handle.s {
    left: 50%;
    cursor: ns-resize;
  }
  .handle.e,
  .handle.w {
    top: 50%;
    cursor: ew-resize;
  }
  .handle.n,
  .handle.ne,
  .handle.nw {
    top: 0;
  }
  .handle.s,
  .handle.se,
  .handle.sw {
    top: 100%;
  }
  .handle.w,
  .handle.nw,
  .handle.sw {
    left: 0;
  }
  .handle.e,
  .handle.ne,
  .handle.se {
    left: 100%;
  }
  .handle.ne,
  .handle.sw {
    cursor: nesw-resize;
  }
  .handle.nw,
  .handle.se {
    cursor: nwse-resize;
  }

  .guide {
    position: absolute;
    background: var(--accent);
    opacity: 0.8;
    pointer-events: none;
  }

  .guide.x {
    top: 0;
    bottom: 0;
    width: 1px;
  }

  .guide.y {
    left: 0;
    right: 0;
    height: 1px;
  }
</style>
