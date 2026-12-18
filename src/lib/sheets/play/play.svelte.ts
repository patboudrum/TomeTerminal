/* eslint-disable svelte/prefer-svelte-reactivity -- the map is built once from the version and never changed */
/**
 * One sheet being played: its values, and the saving of them as they are typed. The zones and
 * the variables are those of the version the sheet is made on. What changes the values is in
 * `values`; this holds the state the screen reads.
 */
import { createAutosave, type SaveStatus } from '$lib/journal/autosave';
import { compile, computeValues } from '../formula/compile';
import type { TemplateVersion, Variable, Zone } from '../template/types';
import type { SheetValue, SheetValues } from './types';
import { cleanValue, valueOf, withValue } from './values';

export interface PlayDeps {
  /** Writes the values; rejects when they could not be kept. */
  save(values: SheetValues): Promise<void>;
  readonly delay?: number;
  readonly maxDelay?: number;
}

export function createPlay(version: TemplateVersion, initial: SheetValues, deps: PlayDeps) {
  let values = $state.raw<SheetValues>(initial);
  let status = $state<SaveStatus>('saved');
  const byId = new Map(version.variables.map((variable) => [variable.id, variable]));
  const autosave = createAutosave<SheetValues>(deps.save, (next) => (status = next), {
    delay: deps.delay,
    maxDelay: deps.maxDelay
  });

  // A version that was read to be kept has formulas that compile; if not, none is worked out.
  const checked = compile(version.variables);
  const calculated = $derived(checked.ok ? computeValues(checked.compiled, values) : new Map());

  const variableOf = (zone: Pick<Zone, 'variable'>): Variable | undefined =>
    zone.variable === null ? undefined : byId.get(zone.variable);

  /** What a variable shows: the result of its formula, or what was typed. */
  const valueFor = (variable: Variable): SheetValue | undefined =>
    variable.formula === undefined ? valueOf(values, variable) : calculated.get(variable.id);

  /** The most a gauge holds; none when it has no maximum or the maximum is empty or zero. */
  function maxOf(zone: Pick<Zone, 'max'>): number | undefined {
    const variable = zone.max === undefined ? undefined : byId.get(zone.max);
    const value = variable && valueFor(variable);
    return typeof value === 'number' && value > 0 ? value : undefined;
  }

  /** What a zone shows: the value of its variable, or nothing. */
  function shownBy(zone: Pick<Zone, 'variable'>): SheetValue | undefined {
    const variable = variableOf(zone);
    return variable && valueFor(variable);
  }

  /** Digits kept: a step of 0.1 does not come to 0.30000000000000004. */
  const tidy = (value: number) => Math.round(value * 1e9) / 1e9;

  /**
   * Sets the value of a zone's variable, from what was typed. Nothing is kept for a value that
   * cannot be one; `undefined` or an empty text clears it. Returns whether the value was kept.
   * A gauge is kept between 0 and its maximum; what a formula gives cannot be typed over.
   */
  function set(
    zone: Pick<Zone, 'variable'> & Partial<Pick<Zone, 'kind' | 'max'>>,
    raw: unknown
  ): boolean {
    const variable = variableOf(zone);
    if (!variable || variable.formula !== undefined) return false;
    if (zone.kind === 'gauge' && typeof raw === 'number') {
      raw = Math.max(0, Math.min(raw, maxOf(zone) ?? Infinity));
    }
    const value = cleanValue(variable, raw);
    const clearing = raw === undefined || raw === '' || raw === false;
    if (value === undefined && !clearing) return false;
    const next = withValue(values, variable.id, value);
    if (next === values) return true;
    values = next;
    autosave.change(next);
    return true;
  }

  return {
    get values() {
      return values;
    },
    get status() {
      return status;
    },

    zonesOf: (page: number): readonly Zone[] => version.zones.filter((zone) => zone.page === page),

    /** The variable a zone fills; none for a zone left unlinked. */
    variableOf,

    valueOf: shownBy,

    /** Whether a formula gives what a zone shows, so that nothing can be typed in it. */
    isCalculated(zone: Pick<Zone, 'variable'>): boolean {
      return variableOf(zone)?.formula !== undefined;
    },

    maxOf,

    /** How full a gauge is, from 0 to 1; none without a maximum. */
    fill(zone: Pick<Zone, 'variable' | 'max'>): number | undefined {
      const largest = maxOf(zone);
      const value = shownBy(zone);
      if (largest === undefined) return undefined;
      return typeof value === 'number' ? Math.min(1, Math.max(0, value / largest)) : 0;
    },

    /** A button of a counter or a gauge: its value one step up (`1`) or down (`-1`). */
    adjust(zone: Pick<Zone, 'variable' | 'step' | 'kind' | 'max'>, direction: 1 | -1): boolean {
      const value = shownBy(zone);
      const current = typeof value === 'number' ? value : 0;
      return set(zone, tidy(current + direction * (zone.step ?? 1)));
    },

    set,

    /** Saves what is not saved yet; false when it could not be. */
    flush: () => autosave.flush(),

    /** True while something typed is not yet written. */
    dirty: () => autosave.dirty()
  };
}

export type Play = ReturnType<typeof createPlay>;
