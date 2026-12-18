/* eslint-disable svelte/prefer-svelte-reactivity -- the map is built once from the version and never changed */
/**
 * One sheet being played: its values, and the saving of them as they are typed. The zones and
 * the variables are those of the version the sheet is made on. What changes the values is in
 * `values`; this holds the state the screen reads.
 */
import type { DiceError } from '$lib/dice/errors';
import type { Roll } from '$lib/dice/history/store';
import { createAutosave, type SaveStatus } from '$lib/journal/autosave';
import { compile, computeValues } from '../formula/compile';
import { parseRoll, resolveRoll } from '../roll/template';
import type { TemplateVersion, Variable, Zone } from '../template/types';
import type { SheetValue, SheetValues } from './types';
import { cleanValue, valueOf, withValue } from './values';

/** What a roll zone gave: the roll, or why nothing was rolled. */
export type SheetRoll =
  | { readonly name: string; readonly roll: Roll }
  | { readonly name: string; readonly failure: 'noValue' | DiceError };

export interface PlayDeps {
  /** Writes the values; rejects when they could not be kept. */
  save(values: SheetValues): Promise<void>;
  /** Rolls a notation and keeps the roll where rolls are kept; says why when it cannot. */
  roll(notation: string): Roll | DiceError;
  readonly delay?: number;
  readonly maxDelay?: number;
}

export function createPlay(version: TemplateVersion, initial: SheetValues, deps: PlayDeps) {
  let values = $state.raw<SheetValues>(initial);
  let status = $state<SaveStatus>('saved');
  /** The latest roll of a roll zone, until the sheet is closed. */
  let rolled = $state.raw<SheetRoll | null>(null);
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

  /**
   * The number a name stands for in a roll: what a formula gives or what was typed (nothing is
   * 0, a ticked box is 1); `undefined` for a formula with no value or a name that is no variable.
   */
  function numberFor(name: string): number | undefined {
    const variable = checked.ok ? checked.compiled.byName.get(name) : undefined;
    if (!variable) return undefined;
    if (variable.formula !== undefined) return calculated.get(variable.id);
    const value = valueOf(values, variable);
    return typeof value === 'number' ? value : value === true ? 1 : 0;
  }

  /** The dice a roll zone rolls now, its numbers worked out; `undefined` when one has no value. */
  function notationOf(zone: Pick<Zone, 'roll'>): string | undefined {
    const parsed = zone.roll === undefined ? undefined : parseRoll(zone.roll);
    return parsed?.ok ? resolveRoll(parsed.parts, numberFor) : undefined;
  }

  return {
    get values() {
      return values;
    },
    get rolled() {
      return rolled;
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

    notationOf,

    /** Rolls a roll zone, under the name the player knows it by. */
    rollZone(zone: Pick<Zone, 'roll'>, name: string): void {
      const notation = notationOf(zone);
      if (notation === undefined) {
        rolled = { name, failure: 'noValue' };
        return;
      }
      const made = deps.roll(notation);
      rolled = 'result' in made ? { name, roll: made } : { name, failure: made };
    },

    /** Saves what is not saved yet; false when it could not be. */
    flush: () => autosave.flush(),

    /** True while something typed is not yet written. */
    dirty: () => autosave.dirty()
  };
}

export type Play = ReturnType<typeof createPlay>;
