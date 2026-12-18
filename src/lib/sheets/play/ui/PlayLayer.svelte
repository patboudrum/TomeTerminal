<script lang="ts">
  import { t } from '$lib/i18n';
  import type { PageSize, Zone } from '../../template/types';
  import type { Size } from '../../zoom';
  import { fontPoints, INK } from '../font';
  import type { Play } from '../play.svelte';
  import { SHEET_LIMITS } from '../types';
  import { parseNumber } from '../values';

  let {
    play,
    pages,
    page,
    size
  }: {
    play: Play;
    /** Every page of the sheet, in points. */
    pages: readonly PageSize[];
    /** From 0. */
    page: number;
    /** On screen, in CSS pixels. */
    size: Size;
  } = $props();

  // Screen pixels per point of the page.
  const k = $derived(size.width / pages[page]!.width);
  // A zone with no variable has nowhere to put what is typed.
  const zones = $derived(play.zonesOf(page).filter((zone) => play.variableOf(zone)));

  // What was typed in a number box and is not (yet) a number: shown as typed until the box is left.
  let drafts = $state<Record<string, string>>({});

  const place = (zone: Zone) =>
    `left:${zone.rect.x * k}px;top:${zone.rect.y * k}px;width:${zone.rect.width * k}px;height:${zone.rect.height * k}px`;

  const look = (zone: Zone) =>
    `${place(zone)};font-size:${fontPoints(zone) * k}px;text-align:${zone.align}`;

  const nameOf = (zone: Zone) =>
    zone.label || play.variableOf(zone)?.label || t('sheets.play.field');

  function typeNumber(zone: Zone, text: string) {
    drafts[zone.id] = text;
    const number = parseNumber(text);
    // What is not a number is not kept: the box says so, and the last number stays.
    if (number !== undefined) play.set(zone, number ?? undefined);
  }

  function leave(zone: Zone) {
    delete drafts[zone.id];
  }

  const shown = (zone: Zone) => String(play.valueOf(zone) ?? '');
</script>

<div class="layer" style:--ink={INK}>
  {#each zones as zone (zone.id)}
    {#if zone.kind === 'checkbox'}
      <span class="box" style={place(zone)}>
        <input
          type="checkbox"
          aria-label={nameOf(zone)}
          checked={play.valueOf(zone) === true}
          style:width={`${Math.min(zone.rect.width, zone.rect.height) * k}px`}
          style:height={`${Math.min(zone.rect.width, zone.rect.height) * k}px`}
          onchange={(event) => play.set(zone, event.currentTarget.checked)}
        />
      </span>
    {:else if zone.kind === 'multiline'}
      <textarea
        aria-label={nameOf(zone)}
        style={look(zone)}
        value={shown(zone)}
        maxlength={SHEET_LIMITS.text}
        spellcheck="false"
        oninput={(event) => play.set(zone, event.currentTarget.value)}></textarea>
    {:else if zone.kind === 'number'}
      {@const draft = drafts[zone.id]}
      <input
        type="text"
        inputmode="decimal"
        aria-label={nameOf(zone)}
        aria-invalid={draft !== undefined && parseNumber(draft) === undefined}
        title={draft !== undefined && parseNumber(draft) === undefined
          ? t('sheets.play.notNumber')
          : undefined}
        style={look(zone)}
        value={draft ?? shown(zone)}
        autocomplete="off"
        oninput={(event) => typeNumber(zone, event.currentTarget.value)}
        onblur={() => leave(zone)}
      />
    {:else}
      <input
        type="text"
        aria-label={nameOf(zone)}
        style={look(zone)}
        value={shown(zone)}
        maxlength={SHEET_LIMITS.text}
        autocomplete="off"
        spellcheck="false"
        oninput={(event) => play.set(zone, event.currentTarget.value)}
      />
    {/if}
  {/each}
</div>

<style>
  .layer {
    position: absolute;
    inset: 0;
    /* The sheet is white paper whatever the skin: its fields are drawn for it. */
    color-scheme: light;
  }

  input[type='text'],
  textarea,
  .box {
    position: absolute;
    box-sizing: border-box;
    margin: 0;
    color: var(--ink);
    font-family: Helvetica, Arial, sans-serif;
  }

  input[type='text'],
  textarea {
    padding: 0 0.15em;
    border: 1px solid transparent;
    border-radius: 0;
    background: color-mix(in srgb, var(--accent) 10%, transparent);
    line-height: 1.2;
  }

  textarea {
    padding-block: 0.1em;
    resize: none;
  }

  input[type='text']:hover,
  textarea:hover {
    border-color: color-mix(in srgb, var(--accent) 60%, transparent);
  }

  input[type='text']:focus,
  textarea:focus {
    border-color: var(--accent);
    outline: 2px solid var(--accent);
    outline-offset: 0;
    background: color-mix(in srgb, var(--accent) 6%, transparent);
  }

  input[aria-invalid='true'] {
    border-color: var(--accent);
    border-style: dashed;
  }

  .box {
    display: grid;
    place-items: center;
    background: color-mix(in srgb, var(--accent) 10%, transparent);
  }

  .box input {
    margin: 0;
    accent-color: var(--accent);
    cursor: pointer;
  }

  .box input:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
</style>
