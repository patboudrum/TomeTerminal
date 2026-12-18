/**
 * What the editor changes: the zones and the variables of one version. Every function returns a
 * new document and leaves the one it was given as it was, so that a history is a list of them.
 */
import { fitsPage } from '../template/parse';
import {
  VARIABLE_TYPE_OF,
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

export function newZone(id: string, page: number, rect: Rect, kind: ZoneKind): Zone {
  return {
    id,
    page,
    rect,
    kind,
    variable: null,
    label: '',
    align: kind === 'checkbox' ? 'center' : 'left',
    fontSize: null,
    locked: false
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

/**
 * A zone of another kind: its variable goes when it no longer holds what the zone takes.
 */
export function setKind(doc: EditorDoc, id: string, kind: ZoneKind): EditorDoc {
  const types = new Map(doc.variables.map((variable) => [variable.id, variable.type]));
  return mapZones(doc, (zone) => {
    if (zone.id !== id) return zone;
    const keeps = zone.variable !== null && types.get(zone.variable) === VARIABLE_TYPE_OF[kind];
    return { ...zone, kind, variable: keeps ? zone.variable : null };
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
  return { id, name, label: zone.label, type: VARIABLE_TYPE_OF[zone.kind] };
}

/** Adds the variable and links the zone to it. */
export function linkNewVariable(doc: EditorDoc, zoneId: string, variable: Variable): EditorDoc {
  return patchZone({ ...doc, variables: [...doc.variables, variable] }, zoneId, {
    variable: variable.id
  });
}

export const linkVariable = (doc: EditorDoc, zoneId: string, variable: string | null): EditorDoc =>
  patchZone(doc, zoneId, { variable });

export type VariablePatch = Partial<Pick<Variable, 'name' | 'label'>>;

/** A name already taken by another variable is not given: it is the formulas' key. */
export function patchVariable(doc: EditorDoc, id: string, patch: VariablePatch): EditorDoc {
  if (
    patch.name !== undefined &&
    doc.variables.some((other) => other.id !== id && other.name === patch.name)
  ) {
    return doc;
  }
  return {
    ...doc,
    variables: doc.variables.map((variable) =>
      variable.id === id ? { ...variable, ...patch } : variable
    )
  };
}

/** The variable goes, and the zones that showed it are left to be linked again. */
export function removeVariable(doc: EditorDoc, id: string): EditorDoc {
  return {
    variables: doc.variables.filter((variable) => variable.id !== id),
    zones: doc.zones.map((zone) => (zone.variable === id ? { ...zone, variable: null } : zone))
  };
}

/** How many zones show a variable. */
export const usesOf = (doc: EditorDoc, id: string): number =>
  doc.zones.filter((zone) => zone.variable === id).length;
