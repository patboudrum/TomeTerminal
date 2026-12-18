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
  // A zone with no variable has nowhere to put what is typed; a roll zone has nothing to type.
  const zones = $derived(
    play.zonesOf(page).filter((zone) => zone.kind === 'roll' || play.variableOf(zone))
  );

  // What was typed in a number box and is not (yet) a number: shown as typed until the box is left.
  let drafts = $state<Record<string, string>>({});

  const place = (zone: Zone) =>
    `left:${zone.rect.x * k}px;top:${zone.rect.y * k}px;width:${zone.rect.width * k}px;height:${zone.rect.height * k}px`;

  const look = (zone: Zone) =>
    `${place(zone)};font-size:${fontPoints(zone) * k}px;text-align:${zone.align}`;

  const nameOf = (zone: Zone) =>
    zone.label ||
    play.variableOf(zone)?.label ||
    t(zone.kind === 'roll' ? 'sheets.editor.kind.roll' : 'sheets.play.field');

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

  /** The buttons of a counter or a gauge: as high as the zone, never more than a third of it. */
  const button = (zone: Zone) => Math.min(zone.rect.height, zone.rect.width / 3) * k;

  function adjust(zone: Zone, direction: 1 | -1) {
    delete drafts[zone.id];
    play.adjust(zone, direction);
  }

  /** The arrows raise and lower a number, as they do in any spin box. */
  function arrows(zone: Zone, event: KeyboardEvent) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    adjust(zone, event.key === 'ArrowUp' ? 1 : -1);
  }

  /** What a roll zone would roll now, for the tooltip. */
  const rollTitle = (zone: Zone) => {
    const notation = play.notationOf(zone);
    return notation === undefined
      ? t('sheets.play.roll.noValue', { name: nameOf(zone) })
      : t('sheets.play.roll.from', { name: nameOf(zone), notation });
  };

  const invalid = (zone: Zone) => {
    const draft = drafts[zone.id];
    return draft !== undefined && parseNumber(draft) === undefined;
  };
</script>

<!-- A number box: typed, worked out by a formula (then it only shows), or inside a widget. -->
{#snippet numberBox(zone: Zone, widget: boolean)}
  {@const calculated = play.isCalculated(zone)}
  <input
    type="text"
    inputmode="decimal"
    aria-label={nameOf(zone)}
    aria-invalid={invalid(zone)}
    aria-readonly={calculated || undefined}
    readonly={calculated}
    title={invalid(zone)
      ? t('sheets.play.notNumber')
      : calculated
        ? t('sheets.play.calculated')
        : undefined}
    class:calculated
    style={widget ? `font-size:${fontPoints(zone) * k}px;text-align:${zone.align}` : look(zone)}
    value={drafts[zone.id] ?? shown(zone)}
    autocomplete="off"
    oninput={(event) => typeNumber(zone, event.currentTarget.value)}
    onblur={() => leave(zone)}
    onkeydown={widget ? (event) => arrows(zone, event) : undefined}
  />
{/snippet}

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
    {:else if zone.kind === 'roll'}
      <button
        type="button"
        class="roll"
        aria-label={t('sheets.play.roll', { name: nameOf(zone) })}
        title={rollTitle(zone)}
        style={place(zone)}
        onclick={() => play.rollZone(zone, nameOf(zone))}
      ></button>
    {:else if zone.kind === 'multiline'}
      <textarea
        aria-label={nameOf(zone)}
        style={look(zone)}
        value={shown(zone)}
        maxlength={SHEET_LIMITS.text}
        spellcheck="false"
        oninput={(event) => play.set(zone, event.currentTarget.value)}></textarea>
    {:else if zone.kind === 'number'}
      {@render numberBox(zone, false)}
    {:else if zone.kind === 'counter' || zone.kind === 'gauge'}
      {@const fill = zone.kind === 'gauge' ? play.fill(zone) : undefined}
      {@const largest = zone.kind === 'gauge' ? play.maxOf(zone) : undefined}
      <div
        class="widget"
        role="group"
        aria-label={nameOf(zone)}
        style={place(zone)}
        style:--button={`${button(zone)}px`}
      >
        {#if fill !== undefined}
          <span class="fill" aria-hidden="true" style:width={`${fill * 100}%`}></span>
        {/if}
        <button
          type="button"
          tabindex="-1"
          aria-label={t('sheets.play.decrease', { name: nameOf(zone) })}
          onclick={() => adjust(zone, -1)}
        >
          −
        </button>
        {@render numberBox(zone, true)}
        {#if largest !== undefined}
          <span class="max" style:font-size={`${fontPoints(zone) * k}px`}>/ {largest}</span>
        {/if}
        <button
          type="button"
          tabindex="-1"
          aria-label={t('sheets.play.increase', { name: nameOf(zone) })}
          onclick={() => adjust(zone, 1)}
        >
          +
        </button>
      </div>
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

  input[type='text'].calculated {
    background: transparent;
    cursor: default;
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

  .widget {
    position: absolute;
    box-sizing: border-box;
    display: flex;
    align-items: stretch;
    overflow: hidden;
    border: 1px solid color-mix(in srgb, var(--accent) 60%, transparent);
    background: color-mix(in srgb, var(--accent) 10%, transparent);
    color: var(--ink);
    font-family: Helvetica, Arial, sans-serif;
  }

  /* How full a gauge is: behind the number, which stays readable on it. */
  .fill {
    position: absolute;
    inset-block: 0;
    inset-inline-start: 0;
    background: color-mix(in srgb, var(--accent) 35%, transparent);
    pointer-events: none;
  }

  .widget input[type='text'] {
    position: relative;
    flex: 1 1 0;
    min-width: 0;
    border: 0;
    background: transparent;
  }

  .widget button {
    position: relative;
    flex: none;
    width: var(--button);
    margin: 0;
    padding: 0;
    border: 0;
    background: color-mix(in srgb, var(--accent) 20%, transparent);
    color: var(--ink);
    font: inherit;
    line-height: 1;
    cursor: pointer;
  }

  .widget button:hover {
    background: color-mix(in srgb, var(--accent) 40%, transparent);
  }

  .widget:focus-within {
    outline: 2px solid var(--accent);
  }

  .max {
    position: relative;
    align-self: center;
    padding-inline-end: 0.2em;
    color: var(--ink);
    white-space: nowrap;
  }

  .roll {
    position: absolute;
    box-sizing: border-box;
    margin: 0;
    padding: 0;
    border: 1px dashed color-mix(in srgb, var(--accent) 60%, transparent);
    background: color-mix(in srgb, var(--accent) 10%, transparent);
    cursor: pointer;
  }

  .roll:hover {
    background: color-mix(in srgb, var(--accent) 30%, transparent);
  }

  .roll:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 0;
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
