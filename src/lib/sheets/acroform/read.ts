/**
 * The form fields (AcroForm widgets) of a PDF, as the importer takes them. Pure: the pdf.js
 * annotation is read through a structural type, so that nothing here depends on the library.
 */
import { roundRect } from '../editor/geometry';
import type { Align, Rect } from '../template/types';

/** What a field is, as far as a zone can tell. */
export type FieldType = 'text' | 'multiline' | 'checkbox' | 'choice' | 'radio' | 'button' | 'other';

export interface FormField {
  /** Fully qualified name, e.g. `Page1.Name[0]`; widgets sharing it are one field. May be empty. */
  readonly name: string;
  /** From 0. */
  readonly page: number;
  /** In points on the page as shown (rotation applied, origin at the top left). */
  readonly rect: Rect;
  readonly type: FieldType;
  /** The tooltip the form author wrote; often the only readable name. May be empty. */
  readonly label: string;
  readonly align: Align;
  /** Points; `null` when the field fits its text itself. */
  readonly fontSize: number | null;
  /** Not drawn: such a field is not a zone. */
  readonly hidden: boolean;
}

/** The part of a pdf.js annotation that is read. */
export interface RawAnnotation {
  readonly subtype?: string;
  readonly fieldType?: string;
  readonly fieldName?: unknown;
  readonly alternativeText?: unknown;
  readonly rect?: readonly number[];
  readonly hidden?: boolean;
  readonly multiLine?: boolean;
  readonly checkBox?: boolean;
  readonly radioButton?: boolean;
  readonly pushButton?: boolean;
  readonly textAlignment?: number | null;
  readonly defaultAppearanceData?: { readonly fontSize?: number } | null;
}

const ALIGNMENTS: readonly Align[] = ['left', 'center', 'right'];

function typeOf(annotation: RawAnnotation): FieldType {
  switch (annotation.fieldType) {
    case 'Tx':
      return annotation.multiLine ? 'multiline' : 'text';
    case 'Ch':
      return 'choice';
    case 'Btn':
      if (annotation.checkBox) return 'checkbox';
      return annotation.radioButton ? 'radio' : 'button';
    default:
      return 'other';
  }
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/**
 * The field of a widget, or `null` for an annotation that is not one (a link, a note) or has no
 * usable place. `toPage` turns a rectangle of the PDF into one of the page as shown.
 */
export function toFormField(
  annotation: RawAnnotation,
  page: number,
  toPage: (rect: readonly number[]) => readonly number[]
): FormField | null {
  if (annotation.subtype !== 'Widget' || !annotation.rect || annotation.rect.length < 4) {
    return null;
  }
  const [x1, y1, x2, y2] = toPage(annotation.rect);
  if (![x1, y1, x2, y2].every((value) => Number.isFinite(value))) return null;
  const rect = roundRect({
    x: Math.min(x1!, x2!),
    y: Math.min(y1!, y2!),
    width: Math.abs(x2! - x1!),
    height: Math.abs(y2! - y1!)
  });
  if (rect.width <= 0 || rect.height <= 0) return null;
  const size = annotation.defaultAppearanceData?.fontSize;
  const align = annotation.textAlignment;
  return {
    name: text(annotation.fieldName),
    page,
    rect,
    type: typeOf(annotation),
    label: text(annotation.alternativeText),
    align: typeof align === 'number' ? (ALIGNMENTS[align] ?? 'left') : 'left',
    // 0 is "auto" in a PDF.
    fontSize: typeof size === 'number' && Number.isFinite(size) && size > 0 ? size : null,
    hidden: annotation.hidden === true
  };
}
