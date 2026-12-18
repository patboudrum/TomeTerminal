/**
 * What the editor changes: the zones and the variables of one version. Every function returns a
 * new document and leaves the one it was given as it was, so that a history is a list of them.
 */
import { compile, checkFormula, readersOf, renameInFormulas } from '../formula/compile';
import { fitsPage } from '../template/parse';
import { checkRoll, readsVariable, renameInRoll, type RollProblem } from '../roll/template';
import {
  VARIABLE_TYPE_OF,
  isWidget,
  type PageSize,
  type Rect,
  type Variable,
  type Zone,
  type ZoneKind
} from '../template/types';
import { clampRect, moveRect, sameRect } from './geometry';

export interface EditorDoc {
  readonly zones: readonly Zone[];
  readonly variables: readonly Variable[];
}

/** The fields of a zone the player may change; a zone never changes page or identity. */
export type ZonePatch = Partial<Omit<Zone, 'id' | 'page'>>;

/** Distance, in points, between a pasted zone and the one it was copied from. */
export const PASTE_OFFSET = 12;

/** What a new roll zone rolls, until the player says: a notation is what makes it a roll. */
export const DEFAULT_ROLL = '1d20';

export function newZone(id: string, page: number, rect: Rect, kind: ZoneKind): Zone {
  return {
    id,
    page,
    rect,
    kind,
    variable: null,
    label: '',
    align: kind === 'checkbox' || kind === 'roll' || isWidget(kind) ? 'center' : 'left',
    fontSize: null,
    locked: false,
    ...(kind === 'roll' ? { roll: DEFAULT_ROLL } : {})
  };
}

export const addZone = (doc: EditorDoc, zone: Zone): EditorDoc => ({
  ...doc,
  zones: [...doc.zones, zone]
});

/** The document with its zones changed; the very same document when none of them was. */
function mapZones(doc: EditorDoc, change: (zone: Zone) => Zone): EditorDoc {
  const zones = doc.zones.map(change);
  return zones.every((zone, index) => zone === doc.zones[index]) ? doc : { ...doc, zones };
}

/** The zone with this rectangle, or the very same zone when it already has it. */
const withRect = (zone: Zone, rect: Rect): Zone =>
  sameRect(zone.rect, rect) ? zone : { ...zone, rect };

/** A locked zone cannot be moved or resized, but may still be unlocked or described. */
export const isFree = (zone: Zone): boolean => !zone.locked;

export function patchZone(doc: EditorDoc, id: string, patch: ZonePatch): EditorDoc {
  return mapZones(doc, (zone) => (zone.id === id ? { ...zone, ...patch } : zone));
}

/** Gives zones new rectangles, by id; the locked ones keep theirs. */
export function setRects(doc: EditorDoc, rects: ReadonlyMap<string, Rect>): EditorDoc {
  return mapZones(doc, (zone) => {
    const rect = rects.get(zone.id);
    return rect && isFree(zone) ? withRect(zone, rect) : zone;
  });
}

/** Moves the free ones among the zones by a distance, each stopped by its page. */
export function nudgeZones(
  doc: EditorDoc,
  ids: ReadonlySet<string>,
  dx: number,
  dy: number,
  pages: readonly PageSize[]
): EditorDoc {
  return mapZones(doc, (zone) =>
    ids.has(zone.id) && isFree(zone)
      ? withRect(zone, moveRect(zone.rect, dx, dy, pages[zone.page]!))
      : zone
  );
}

/** Takes the free ones among the zones away; a locked zone is deleted only once unlocked. */
export function removeZones(doc: EditorDoc, ids: ReadonlySet<string>): EditorDoc {
  return { ...doc, zones: doc.zones.filter((zone) => !ids.has(zone.id) || zone.locked) };
}

/** Locks them all, unless they all are locked already: then unlocks them. */
export function toggleLock(doc: EditorDoc, ids: ReadonlySet<string>): EditorDoc {
  const chosen = doc.zones.filter((zone) => ids.has(zone.id));
  const locked = !chosen.every((zone) => zone.locked);
  return mapZones(doc, (zone) => (ids.has(zone.id) ? { ...zone, locked } : zone));
}

/** The zone without the settings that only some kinds have: its own step, maximum and roll. */
function withoutSettings(zone: Zone, ...settings: ('step' | 'max' | 'roll')[]): Zone {
  const rest: Record<string, unknown> = { ...zone };
  for (const setting of settings) delete rest[setting];
  return rest as unknown as Zone;
}

/** Whether a variable can be the one a zone of this kind shows and sets. */
export function suits(variable: Variable, kind: ZoneKind): boolean {
  return (
    variable.type === VARIABLE_TYPE_OF[kind] && !(isWidget(kind) && variable.formula !== undefined)
  );
}

/**
 * A zone of another kind: its variable goes when it no longer suits what the zone takes, and so
 * do the settings only the old kind had.
 */
export function setKind(doc: EditorDoc, id: string, kind: ZoneKind): EditorDoc {
  const variables = new Map(doc.variables.map((variable) => [variable.id, variable]));
  return mapZones(doc, (zone) => {
    if (zone.id !== id || zone.kind === kind) return zone;
    const variable = zone.variable === null ? undefined : variables.get(zone.variable);
    const kept = variable !== undefined && suits(variable, kind);
    const changed = { ...zone, kind, variable: kept ? zone.variable : null };
    const settings = withoutSettings(
      changed,
      ...(isWidget(kind) ? [] : (['step'] as const)),
      ...(kind === 'gauge' ? [] : (['max'] as const)),
      ...(kind === 'roll' ? [] : (['roll'] as const))
    );
    return kind === 'roll' ? { ...settings, roll: zone.roll ?? DEFAULT_ROLL } : settings;
  });
}

/** What a roll zone rolls. A notation that is wrong is not given (`checkRoll` says what). */
export function setRoll(doc: EditorDoc, id: string, roll: string): EditorDoc {
  const source = roll.trim();
  if (checkRoll(source, doc.variables) !== undefined) return doc;
  return mapZones(doc, (zone) =>
    zone.id === id && zone.kind === 'roll' && zone.roll !== source
      ? { ...zone, roll: source }
      : zone
  );
}

/** What is wrong with a notation a roll zone would get, if anything. */
export const checkZoneRoll = (doc: EditorDoc, roll: string): RollProblem | undefined =>
  checkRoll(roll, doc.variables);

/** What a button of a counter or a gauge adds; `null` goes back to 1. */
export function setStep(doc: EditorDoc, id: string, step: number | null): EditorDoc {
  return mapZones(doc, (zone) => {
    if (zone.id !== id || !isWidget(zone.kind)) return zone;
    return step === null ? withoutSettings(zone, 'step') : { ...zone, step };
  });
}

/** The variable a gauge cannot go over; `null` for none. Only a number other than its own. */
export function setMax(doc: EditorDoc, id: string, max: string | null): EditorDoc {
  return mapZones(doc, (zone) => {
    if (zone.id !== id || zone.kind !== 'gauge') return zone;
    if (max === null) return withoutSettings(zone, 'max');
    const largest = doc.variables.find((variable) => variable.id === max);
    return largest?.type === 'number' && max !== zone.variable ? { ...zone, max } : zone;
  });
}

/**
 * Copies of zones for a page: same place, unless the page already holds a zone just there (the
 * copies then step aside until they are free), and never beyond the page. The copies are
 * free to move, and keep the variables of their originals.
 */
export function pasteZones(
  doc: EditorDoc,
  copies: readonly Zone[],
  page: number,
  size: PageSize,
  newId: () => string
): { doc: EditorDoc; ids: string[] } {
  const taken = (shift: number) =>
    copies.some((zone) => {
      const rect = moveRect(zone.rect, shift, shift, size);
      return doc.zones.some(
        (other) =>
          other.page === page &&
          other.rect.x === rect.x &&
          other.rect.y === rect.y &&
          other.rect.width === rect.width &&
          other.rect.height === rect.height
      );
    });
  let shift = 0;
  while (taken(shift) && shift < 40 * PASTE_OFFSET) shift += PASTE_OFFSET;
  const made = copies.map((zone) => ({
    ...zone,
    id: newId(),
    page,
    rect: moveRect(clampRect(zone.rect, size), shift, shift, size),
    locked: false
  }));
  return { doc: { ...doc, zones: [...doc.zones, ...made] }, ids: made.map((zone) => zone.id) };
}

/** Whether every zone sits on its page: what a version needs to be saved. */
export const fits = (doc: EditorDoc, pages: readonly PageSize[]): boolean =>
  doc.zones.every(
    (zone) => pages[zone.page] !== undefined && fitsPage(zone.rect, pages[zone.page]!)
  );

// -- Variables ---------------------------------------------------------------------------------

/**
 * What a formula can call a label: lowercase letters, digits and underscores, starting with a
 * letter. Short enough for a number to be added after it (`VARIABLE_NAME` allows 40).
 */
export function slug(label: string, fallback: string): string {
  const plain = label
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 30)
    .replace(/_+$/, '');
  if (!plain) return fallback;
  return /^[a-z]/.test(plain) ? plain : `v_${plain}`;
}

/** The name `base` gives, or `base_2`, `base_3`… when others have it. */
export function uniqueName(base: string, doc: EditorDoc): string {
  const taken = new Set(doc.variables.map((variable) => variable.name));
  if (!taken.has(base)) return base;
  let number = 2;
  while (taken.has(`${base}_${number}`)) number++;
  return `${base}_${number}`;
}

/** A variable for a zone: named after its label, of the type its kind takes. */
export function variableFor(doc: EditorDoc, zone: Zone, id: string): Variable {
  const name = uniqueName(slug(zone.label, zone.kind), doc);
  return { id, name, label: zone.label, type: VARIABLE_TYPE_OF[zone.kind]! };
}

/** Adds the variable and links the zone to it. */
export function linkNewVariable(doc: EditorDoc, zoneId: string, variable: Variable): EditorDoc {
  return patchZone({ ...doc, variables: [...doc.variables, variable] }, zoneId, {
    variable: variable.id
  });
}

/** The zone shows another variable; a gauge cannot be held by its own maximum. */
export function linkVariable(doc: EditorDoc, zoneId: string, variable: string | null): EditorDoc {
  return mapZones(doc, (zone) => {
    // A roll shows no variable: it reads them in its notation.
    if (zone.id !== zoneId || zone.kind === 'roll') return zone;
    const linked = { ...zone, variable };
    return zone.max !== undefined && zone.max === variable
      ? withoutSettings(linked, 'max')
      : linked;
  });
}

export type VariablePatch = Partial<Pick<Variable, 'name' | 'label'>>;

/**
 * A name already taken by another variable is not given: it is the formulas' key. The formulas
 * that call the variable follow it to its new name; a rename they could not follow is refused.
 */
export function patchVariable(doc: EditorDoc, id: string, patch: VariablePatch): EditorDoc {
  const current = doc.variables.find((variable) => variable.id === id);
  if (
    !current ||
    (patch.name !== undefined &&
      doc.variables.some((other) => other.id !== id && other.name === patch.name))
  ) {
    return doc;
  }
  let variables = doc.variables.map((variable) =>
    variable === current ? { ...variable, ...patch } : variable
  );
  if (patch.name !== undefined && patch.name !== current.name) {
    variables = renameInFormulas(variables, current.name, patch.name);
    if (!compile(variables).ok) return doc;
    const { name } = current;
    const to = patch.name;
    const zones = doc.zones.map((zone) =>
      zone.roll === undefined ? zone : { ...zone, roll: renameInRoll(zone.roll, name, to) }
    );
    return { zones, variables };
  }
  return { ...doc, variables };
}

/** Whether a variable is read by the formula of another: those cannot be removed. */
export const readBy = (doc: EditorDoc, id: string): Variable[] =>
  readersOf(doc.variables, id).filter((reader) => reader.id !== id);

/** The roll zones whose notation reads a variable: those cannot be removed either. */
export function rolledBy(doc: EditorDoc, id: string): Zone[] {
  const name = doc.variables.find((variable) => variable.id === id)?.name;
  return doc.zones.filter(
    (zone) => name !== undefined && zone.roll !== undefined && readsVariable(zone.roll, name)
  );
}

/**
 * The variable goes, and the zones that showed it are left to be linked again. One that a
 * formula or a roll reads stays: removing it would break them.
 */
export function removeVariable(doc: EditorDoc, id: string): EditorDoc {
  if (readBy(doc, id).length > 0 || rolledBy(doc, id).length > 0) return doc;
  return {
    variables: doc.variables.filter((variable) => variable.id !== id),
    zones: doc.zones.map((zone) => {
      const unlinked = zone.variable === id ? { ...zone, variable: null } : zone;
      return unlinked.max === id ? withoutSettings(unlinked, 'max') : unlinked;
    })
  };
}

/** A variable worked out by a formula, with nothing on a sheet to show it yet. */
export function calculatedVariable(
  doc: EditorDoc,
  id: string,
  label: string,
  base: string
): Variable {
  return { id, name: uniqueName(slug(label, base), doc), label, type: 'number', formula: '0' };
}

export const addVariable = (doc: EditorDoc, variable: Variable): EditorDoc => ({
  ...doc,
  variables: [...doc.variables, variable]
});

/**
 * The number variable worked out by a formula, or typed again when `formula` is null. A formula
 * that is wrong is not given (`checkFormula` says what is wrong with it). A counter or a gauge
 * is typed by the player, so those that showed the variable are left to be linked again.
 */
export function setFormula(doc: EditorDoc, id: string, formula: string | null): EditorDoc {
  const variable = doc.variables.find((one) => one.id === id);
  if (!variable || variable.type !== 'number' || variable.formula === (formula ?? undefined)) {
    return doc;
  }
  if (formula !== null && checkFormula(doc.variables, id, formula) !== undefined) return doc;
  const rest: Record<string, unknown> = { ...variable };
  delete rest.formula;
  const next = (formula === null ? rest : { ...rest, formula }) as unknown as Variable;
  return {
    variables: doc.variables.map((one) => (one === variable ? next : one)),
    zones: doc.zones.map((zone) =>
      zone.variable === id && !suits(next, zone.kind) ? { ...zone, variable: null } : zone
    )
  };
}

/** How many zones show a variable. */
export const usesOf = (doc: EditorDoc, id: string): number =>
  doc.zones.filter((zone) => zone.variable === id).length;
