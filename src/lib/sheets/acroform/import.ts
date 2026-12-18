/**
 * Starting zones from the form fields of a PDF. Pure: it takes the editor's document and the
 * fields read, and gives the document with the zones and variables added, plus what it left out.
 * Fields are only ever added: importing twice, or after drawing by hand, never doubles a zone.
 */
import { slug, uniqueName, type EditorDoc } from '../editor/doc';
import { clampRect, round, sameRect } from '../editor/geometry';
import {
  TEMPLATE_LIMITS,
  VARIABLE_TYPE_OF,
  type PageSize,
  type Variable,
  type Zone,
  type ZoneKind
} from '../template/types';
import type { FieldType, FormField } from './read';

/** What each field became, and why the others did not. Every field is counted once. */
export interface ImportReport {
  /** Zones added. */
  readonly imported: number;
  /** Variables added for them (several widgets of one field share one). */
  readonly variables: number;
  /** Already a zone at that place: left alone. */
  readonly existing: number;
  /** Radio buttons, push buttons and signatures: a zone holds none of them. */
  readonly unsupported: number;
  /** Not drawn on the page. */
  readonly hidden: number;
  /** On no page of the document, or not on it at all. */
  readonly unusable: number;
  /** Left out for want of room in the template (`TEMPLATE_LIMITS`). */
  readonly overLimit: number;
}

export interface Imported {
  readonly doc: EditorDoc;
  /** The zones added, in reading order. */
  readonly ids: readonly string[];
  readonly report: ImportReport;
}

const KIND: Partial<Record<FieldType, Exclude<ZoneKind, 'roll'>>> = {
  text: 'text',
  multiline: 'multiline',
  checkbox: 'checkbox',
  // A choice is typed or picked from the list's values: text holds either.
  choice: 'text'
};

/** The last part of a qualified name, without its index: `Page1[0].Name[0]` is `Name`. */
export function leafName(name: string): string {
  const parts = name.split('.');
  const last = parts[parts.length - 1] ?? '';
  return last.replace(/\[\d+\]$/, '').trim();
}

const cut = (text: string, length: number) => text.slice(0, length);

/** Whether a field has some of the page in it (a field wholly beyond the edge is no zone). */
const onPage = (field: FormField, page: PageSize): boolean =>
  field.rect.x < page.width &&
  field.rect.y < page.height &&
  field.rect.x + field.rect.width > 0 &&
  field.rect.y + field.rect.height > 0;

/** Reading order: page by page, top to bottom, then left to right. */
const reading = (a: FormField, b: FormField) =>
  a.page - b.page || a.rect.y - b.rect.y || a.rect.x - b.rect.x;

export function importFields(
  doc: EditorDoc,
  fields: readonly FormField[],
  pages: readonly PageSize[],
  newId: () => string
): Imported {
  const counts = {
    imported: 0,
    variables: 0,
    existing: 0,
    unsupported: 0,
    hidden: 0,
    unusable: 0,
    overLimit: 0
  };
  let current = doc;
  const zones: Zone[] = [];
  // Widgets of one field show one value: they share a variable.
  const made = new Map<string, string>();

  for (const field of [...fields].sort(reading)) {
    const kind = KIND[field.type];
    const size = pages[field.page];
    if (field.hidden) counts.hidden++;
    else if (!kind) counts.unsupported++;
    else if (!size || !onPage(field, size)) counts.unusable++;
    else {
      const rect = clampRect(field.rect, size);
      if (current.zones.some((zone) => zone.page === field.page && sameRect(zone.rect, rect))) {
        counts.existing++;
        continue;
      }
      const type = VARIABLE_TYPE_OF[kind]!;
      const key = `${field.name}\u0000${type}`;
      const wanted = field.name !== '' && !made.has(key);
      if (
        current.zones.length >= TEMPLATE_LIMITS.zones ||
        (wanted && current.variables.length >= TEMPLATE_LIMITS.variables)
      ) {
        counts.overLimit++;
        continue;
      }
      const leaf = leafName(field.name);
      const label = cut(field.label || leaf, TEMPLATE_LIMITS.label);
      let variable: string | null = made.get(key) ?? null;
      let variables = current.variables;
      if (wanted) {
        const added: Variable = {
          id: newId(),
          name: uniqueName(slug(field.label || leaf, kind), current),
          label,
          type
        };
        variable = added.id;
        made.set(key, added.id);
        variables = [...variables, added];
        counts.variables++;
      }
      const zone: Zone = {
        id: newId(),
        page: field.page,
        rect,
        kind,
        variable,
        label,
        align: kind === 'checkbox' ? 'center' : field.align,
        fontSize:
          field.fontSize !== null && field.fontSize <= TEMPLATE_LIMITS.fontSize
            ? round(field.fontSize)
            : null,
        locked: false
      };
      current = { zones: [...current.zones, zone], variables };
      zones.push(zone);
      counts.imported++;
    }
  }
  return {
    doc: zones.length > 0 ? current : doc,
    ids: zones.map((zone) => zone.id),
    report: counts
  };
}
