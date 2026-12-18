/* eslint-disable svelte/prefer-svelte-reactivity -- the map is built once from the version and never changed */
/**
 * One sheet being played: its values, and the saving of them as they are typed. The zones and
 * the variables are those of the version the sheet is made on. What changes the values is in
 * `values`; this holds the state the screen reads.
 */
import { createAutosave, type SaveStatus } from '$lib/journal/autosave';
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

  const variableOf = (zone: Pick<Zone, 'variable'>): Variable | undefined =>
    zone.variable === null ? undefined : byId.get(zone.variable);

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

    /** What a zone shows: the value of its variable, or nothing. */
    valueOf(zone: Pick<Zone, 'variable'>): SheetValue | undefined {
      const variable = variableOf(zone);
      return variable && valueOf(values, variable);
    },

    /**
     * Sets the value of a zone's variable, from what was typed. Nothing is kept for a value that
     * cannot be one; `undefined` or an empty text clears it. Returns whether the value was kept.
     */
    set(zone: Pick<Zone, 'variable'>, raw: unknown): boolean {
      const variable = variableOf(zone);
      if (!variable) return false;
      const value = cleanValue(variable, raw);
      const clearing = raw === undefined || raw === '' || raw === false;
      if (value === undefined && !clearing) return false;
      const next = withValue(values, variable.id, value);
      if (next === values) return true;
      values = next;
      autosave.change(next);
      return true;
    },

    /** Saves what is not saved yet; false when it could not be. */
    flush: () => autosave.flush(),

    /** True while something typed is not yet written. */
    dirty: () => autosave.dirty()
  };
}

export type Play = ReturnType<typeof createPlay>;
