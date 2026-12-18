<script lang="ts">
  import { t } from '$lib/i18n';
  import type { PdfDocument } from '../pdf';
  import type { Size } from '../zoom';

  let {
    doc,
    page,
    size,
    label
  }: {
    doc: PdfDocument;
    /** From 0. */
    page: number;
    /** On screen, in CSS pixels. */
    size: Size;
    label: string;
  } = $props();

  let canvas: HTMLCanvasElement;
  let failed = $state(false);

  // Drawn aside and copied over when done: the page on screen never goes blank while it is redrawn.
  $effect(() => {
    const aside = document.createElement('canvas');
    const job = doc.render(page, aside, size, window.devicePixelRatio);
    let current = true;
    failed = false;
    job.done
      .then(() => {
        if (!current || aside.width === 0) return;
        canvas.width = aside.width;
        canvas.height = aside.height;
        canvas.getContext('2d')?.drawImage(aside, 0, 0);
      })
      .catch(() => {
        // A failure after the page left, or the document was freed, is not worth saying.
        if (current) failed = true;
      })
      .finally(() => {
        aside.width = aside.height = 0;
      });
    return () => {
      current = false;
      job.cancel();
    };
  });

  // What is no longer on screen gives its memory back: the canvas, and what pdf.js kept of the page.
  $effect(() => {
    const own = canvas;
    const owner = doc;
    const index = page;
    return () => {
      own.width = own.height = 0;
      owner.release(index);
    };
  });
</script>

<div role="img" aria-label={label}>
  <canvas bind:this={canvas} style:width={`${size.width}px`} style:height={`${size.height}px`}
  ></canvas>
</div>
{#if failed}
  <p role="alert">{t('sheets.pageFailed')}</p>
{/if}

<style>
  canvas {
    display: block;
  }

  p {
    position: absolute;
    inset: 0;
    display: grid;
    place-content: center;
    margin: 0;
    padding: 1rem;
    text-align: center;
    color: var(--fg);
    background: color-mix(in srgb, var(--bg) 80%, transparent);
  }
</style>
