/**
 * Validation of a template as data. Versions come from the database, from packs and from other
 * versions of the application, so nothing is trusted: the result is a fresh object holding only
 * the known fields.
 */
import { compile } from '../formula/compile';
import { ROLL_LIMITS, checkRoll } from '../roll/template';
import { TemplateError } from './errors';
import {
  ALIGNS,
  TEMPLATE_FORMAT,
  TEMPLATE_LIMITS,
  VARIABLE_TYPE_OF,
  ZONE_KINDS,
  isWidget,
  type Align,
  type PageSize,
  type PdfRef,
  type Rect,
  type StoredTemplate,
  type TemplateVersion,
  type Variable,
  type VariableType,
  type Zone,
  type ZoneKind
} from './types';

/** Ids of the template, its zones and its variables. */
export const ID = /^[a-z0-9][a-z0-9._-]{0,99}$/i;
/** Names of the copies of the PDF; the native side accepts nothing else. */
export const FILE = /^[a-z0-9][a-z0-9-]{0,63}$/;
/** What formulas call a variable. */
export const VARIABLE_NAME = /^[a-z][a-z0-9_]{0,39}$/;
const HASH = /^[0-9a-f]{64}$/;

/** A zone may overhang its page by this much, in points: form fields often do. */
export const PAGE_TOLERANCE = 1;

/** Whether a zone sits on its page, give or take the tolerance. */
export const fitsPage = (rect: Rect, page: PageSize): boolean =>
  rect.x >= -PAGE_TOLERANCE &&
  rect.y >= -PAGE_TOLERANCE &&
  rect.x + rect.width <= page.width + PAGE_TOLERANCE &&
  rect.y + rect.height <= page.height + PAGE_TOLERANCE;

type Fields = Record<string, unknown>;

function object(value: unknown, field: string, index?: number): Fields {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TemplateError('invalidField', { field, index });
  }
  return value as Fields;
}

function list(value: unknown, field: string, max: number): unknown[] {
  if (!Array.isArray(value)) throw new TemplateError('invalidField', { field });
  if (value.length > max) throw new TemplateError('tooMany', { field });
  return value;
}

/** Trimmed and no longer than `max`; blank (or absent) only where `blank` allows it. */
function text(value: unknown, max: number, field: string, index?: number, blank = false): string {
  if (value === undefined && blank) return '';
  if (typeof value !== 'string') throw new TemplateError('invalidField', { field, index });
  const trimmed = value.trim();
  if ((!blank && !trimmed) || trimmed.length > max) {
    throw new TemplateError('invalidField', { field, index });
  }
  return trimmed;
}

function identifier(value: unknown, pattern: RegExp, field: string, index?: number): string {
  if (typeof value !== 'string' || !pattern.test(value)) {
    throw new TemplateError('invalidField', { field, index });
  }
  return value;
}

function finite(value: unknown, field: string, index?: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new TemplateError('invalidField', { field, index });
  }
  return value;
}

function oneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
  field: string,
  index: number
): T {
  if (typeof value !== 'string' || !(allowed as readonly string[]).includes(value)) {
    throw new TemplateError('invalidField', { field, index });
  }
  return value as T;
}

function pageSize(data: unknown, index: number): PageSize {
  const fields = object(data, 'pdf.pages', index);
  const width = finite(fields.width, 'pdf.pages', index);
  const height = finite(fields.height, 'pdf.pages', index);
  if (width <= 0 || height <= 0)
    throw new TemplateError('invalidField', { field: 'pdf.pages', index });
  return { width, height };
}

function parsePdf(data: unknown): PdfRef {
  const fields = object(data, 'pdf');
  const pages = list(fields.pages, 'pdf.pages', TEMPLATE_LIMITS.pages);
  if (pages.length === 0) throw new TemplateError('invalidField', { field: 'pdf.pages' });
  const size = fields.size;
  if (!Number.isSafeInteger(size) || (size as number) < 0) {
    throw new TemplateError('invalidField', { field: 'pdf.size' });
  }
  return {
    file: identifier(fields.file, FILE, 'pdf.file'),
    hash: identifier(fields.hash, HASH, 'pdf.hash'),
    size: size as number,
    name: text(fields.name, 255, 'pdf.name'),
    pages: pages.map(pageSize)
  };
}

function parseRect(data: unknown, index: number): Rect {
  const fields = object(data, 'zones.rect', index);
  const rect = {
    x: finite(fields.x, 'zones.rect', index),
    y: finite(fields.y, 'zones.rect', index),
    width: finite(fields.width, 'zones.rect', index),
    height: finite(fields.height, 'zones.rect', index)
  };
  if (rect.width <= 0 || rect.height <= 0) {
    throw new TemplateError('invalidField', { field: 'zones.rect', index });
  }
  return rect;
}

function parseZone(data: unknown, index: number, pages: readonly PageSize[]): Zone {
  const fields = object(data, 'zones', index);
  const page = fields.page;
  if (!Number.isSafeInteger(page) || (page as number) < 0 || (page as number) >= pages.length) {
    throw new TemplateError('invalidField', { field: 'zones.page', index });
  }
  const rect = parseRect(fields.rect, index);
  if (!fitsPage(rect, pages[page as number]!)) {
    throw new TemplateError('outOfPage', { field: 'zones.rect', index });
  }
  const { variable = null, fontSize = null, locked = false, align = 'left' } = fields;
  if (variable !== null && (typeof variable !== 'string' || !ID.test(variable))) {
    throw new TemplateError('invalidField', { field: 'zones.variable', index });
  }
  if (
    fontSize !== null &&
    (typeof fontSize !== 'number' ||
      !Number.isFinite(fontSize) ||
      fontSize <= 0 ||
      fontSize > TEMPLATE_LIMITS.fontSize)
  ) {
    throw new TemplateError('invalidField', { field: 'zones.fontSize', index });
  }
  if (typeof locked !== 'boolean') {
    throw new TemplateError('invalidField', { field: 'zones.locked', index });
  }
  const kind = oneOf<ZoneKind>(fields.kind, ZONE_KINDS, 'zones.kind', index);
  const { step, max } = fields;
  // A step belongs to a counter or a gauge, a maximum to a gauge: nothing else would use them.
  if (
    step !== undefined &&
    (!isWidget(kind) || typeof step !== 'number' || !(step > 0) || step > TEMPLATE_LIMITS.step)
  ) {
    throw new TemplateError('invalidField', { field: 'zones.step', index });
  }
  if (max !== undefined && (kind !== 'gauge' || typeof max !== 'string' || !ID.test(max))) {
    throw new TemplateError('invalidField', { field: 'zones.max', index });
  }
  // The notation of a roll belongs to a roll zone, which shows no variable: it has nothing typed.
  const { roll } = fields;
  if (
    kind === 'roll'
      ? typeof roll !== 'string' || roll.trim() === '' || roll.length > ROLL_LIMITS.length
      : roll !== undefined
  ) {
    throw new TemplateError('invalidField', { field: 'zones.roll', index });
  }
  return {
    id: identifier(fields.id, ID, 'zones.id', index),
    page: page as number,
    rect,
    kind,
    variable,
    label: text(fields.label, TEMPLATE_LIMITS.label, 'zones.label', index, true),
    align: oneOf<Align>(align, ALIGNS, 'zones.align', index),
    fontSize,
    locked,
    ...(step === undefined ? {} : { step }),
    ...(max === undefined ? {} : { max }),
    ...(roll === undefined ? {} : { roll: roll as string })
  };
}

function parseVariable(data: unknown, index: number): Variable {
  const fields = object(data, 'variables', index);
  const { formula } = fields;
  // Read for real with the others, once every name is known (`parseVersion`).
  if (formula !== undefined && typeof formula !== 'string') {
    throw new TemplateError('invalidField', { field: 'variables.formula', index });
  }
  return {
    id: identifier(fields.id, ID, 'variables.id', index),
    name: identifier(fields.name, VARIABLE_NAME, 'variables.name', index),
    label: text(fields.label, TEMPLATE_LIMITS.label, 'variables.label', index, true),
    type: oneOf<VariableType>(fields.type, ['text', 'number', 'boolean'], 'variables.type', index),
    ...(formula === undefined ? {} : { formula })
  };
}

function checkUnique(values: readonly string[], field: string): void {
  const seen = new Set<string>();
  values.forEach((value, index) => {
    if (seen.has(value)) throw new TemplateError('duplicate', { field, index });
    seen.add(value);
  });
}

/** Whether a string is a date `toISOString` could have written. */
const isDate = (value: unknown): value is string =>
  typeof value === 'string' && !Number.isNaN(Date.parse(value));

export function parseVersion(data: unknown): TemplateVersion {
  const fields = object(data, 'version');
  if (fields.format !== TEMPLATE_FORMAT) throw new TemplateError('unsupportedFormat');
  const number = fields.number;
  if (!Number.isSafeInteger(number) || (number as number) < 1) {
    throw new TemplateError('invalidField', { field: 'number' });
  }
  if (!isDate(fields.createdAt)) throw new TemplateError('invalidField', { field: 'createdAt' });
  const pdf = parsePdf(fields.pdf);
  const zones = list(fields.zones, 'zones', TEMPLATE_LIMITS.zones).map((zone, index) =>
    parseZone(zone, index, pdf.pages)
  );
  const variables = list(fields.variables, 'variables', TEMPLATE_LIMITS.variables).map(
    parseVariable
  );
  checkUnique(
    zones.map((zone) => zone.id),
    'zones.id'
  );
  checkUnique(
    variables.map((variable) => variable.id),
    'variables.id'
  );
  checkUnique(
    variables.map((variable) => variable.name),
    'variables.name'
  );
  const checked = compile(variables);
  if (!checked.ok) {
    const index = variables.findIndex((variable) => variable.id === checked.issue.id);
    throw new TemplateError('invalidFormula', { field: 'variables.formula', index });
  }
  const byId = new Map(variables.map((variable) => [variable.id, variable]));
  zones.forEach((zone, index) => {
    if (zone.max !== undefined) {
      const largest = byId.get(zone.max);
      if (largest === undefined) {
        throw new TemplateError('unknownVariable', { field: 'zones.max', index });
      }
      if (largest.type !== 'number' || zone.max === zone.variable) {
        throw new TemplateError('mismatch', { field: 'zones.max', index });
      }
    }
    if (zone.roll !== undefined) {
      if (zone.variable !== null) throw new TemplateError('mismatch', { field: 'zones', index });
      if (checkRoll(zone.roll, variables) !== undefined) {
        throw new TemplateError('invalidRoll', { field: 'zones.roll', index });
      }
    }
    if (zone.variable === null) return;
    const variable = byId.get(zone.variable);
    if (variable === undefined) {
      throw new TemplateError('unknownVariable', { field: 'zones', index });
    }
    // A counter or a gauge is typed by the player: a variable worked out by a formula has none.
    if (
      variable.type !== VARIABLE_TYPE_OF[zone.kind] ||
      (isWidget(zone.kind) && variable.formula !== undefined)
    ) {
      throw new TemplateError('mismatch', { field: 'zones', index });
    }
  });
  return {
    format: TEMPLATE_FORMAT,
    number: number as number,
    createdAt: fields.createdAt,
    note: text(fields.note, TEMPLATE_LIMITS.note, 'note', undefined, true),
    pdf,
    zones,
    variables
  };
}

/** A template as the library keeps it: versions numbered 1, 2, 3… with nothing missing. */
export function parseTemplate(data: unknown): StoredTemplate {
  const fields = object(data, 'template');
  if (!isDate(fields.createdAt) || !isDate(fields.updatedAt)) {
    throw new TemplateError('invalidField', { field: 'createdAt' });
  }
  const versions = list(fields.versions, 'versions', TEMPLATE_LIMITS.versions).map(parseVersion);
  if (versions.length === 0 || versions.some((version, index) => version.number !== index + 1)) {
    throw new TemplateError('invalidField', { field: 'versions' });
  }
  return {
    id: identifier(fields.id, ID, 'id'),
    name: text(fields.name, TEMPLATE_LIMITS.name, 'name'),
    createdAt: fields.createdAt,
    updatedAt: fields.updatedAt,
    versions
  };
}
