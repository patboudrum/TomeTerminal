/**
 * A sheet template: a PDF, the zones laid over its pages and the variables they fill. Plain
 * data, so that it can be stored as JSON, shared in a pack (7.10) and sent between windows.
 */

export const TEMPLATE_FORMAT = 1;

/** Bounds that keep any template, made by hand or imported, small enough to check and to show. */
export const TEMPLATE_LIMITS = {
  name: 100,
  note: 500,
  label: 100,
  pages: 500,
  zones: 2000,
  variables: 500,
  versions: 100,
  /** Largest font size of a zone, in points. */
  fontSize: 200,
  /** Largest step of a counter or a gauge. */
  step: 1_000_000
} as const;

/**
 * What a zone takes: one line, a paragraph, a number, a tick; or a number with buttons to raise
 * and lower it, a counter, and one held between 0 and a maximum, a gauge (hit points); or
 * nothing at all, a button that rolls dice (7.7).
 */
export type ZoneKind = 'text' | 'multiline' | 'number' | 'checkbox' | 'counter' | 'gauge' | 'roll';
export const ZONE_KINDS: readonly ZoneKind[] = [
  'text',
  'multiline',
  'number',
  'checkbox',
  'counter',
  'gauge',
  'roll'
];

/** The kinds that are buttons around a number, typed by the player and never worked out. */
export const isWidget = (kind: ZoneKind): boolean => kind === 'counter' || kind === 'gauge';

/** What a variable holds. */
export type VariableType = 'text' | 'number' | 'boolean';

/** The variable type a kind of zone fills; none for a button that rolls. */
export const VARIABLE_TYPE_OF: Readonly<Record<ZoneKind, VariableType | null>> = {
  text: 'text',
  multiline: 'text',
  number: 'number',
  checkbox: 'boolean',
  counter: 'number',
  gauge: 'number',
  roll: null
};

export type Align = 'left' | 'center' | 'right';
export const ALIGNS: readonly Align[] = ['left', 'center', 'right'];

/**
 * In points (1/72 inch) on the page as it is shown: rotation applied, origin at the top left,
 * y pointing down. Independent of the zoom, and of the PDF's own coordinates.
 */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface PageSize {
  readonly width: number;
  readonly height: number;
}

/** The PDF of a version, as it was when the version was made. */
export interface PdfRef {
  /** Name of the copy kept by the application (`sheets/<file>.pdf`); an identifier, never a path. */
  readonly file: string;
  /** SHA-256 of the file in hexadecimal: tells whether a PDF is the one a template was made on. */
  readonly hash: string;
  /** Bytes. */
  readonly size: number;
  /** Name of the file picked, for the player to recognise it. */
  readonly name: string;
  /** Size of every page, in points. */
  readonly pages: readonly PageSize[];
}

export interface Zone {
  /** Stable inside the version. */
  readonly id: string;
  /** From 0. */
  readonly page: number;
  readonly rect: Rect;
  readonly kind: ZoneKind;
  /** Id of the variable the zone shows and sets; none for a zone left to be linked. */
  readonly variable: string | null;
  /** What the zone is, for the player; may be empty. */
  readonly label: string;
  readonly align: Align;
  /** In points; `null` fits the text to the zone. */
  readonly fontSize: number | null;
  /** Kept from being moved or resized by mistake in the editor. */
  readonly locked: boolean;
  /** What a button of a counter or a gauge adds or takes; 1 when absent. */
  readonly step?: number;
  /** Gauge only: the variable (a number) that is the most it holds; none when absent. */
  readonly max?: string;
  /**
   * Roll zone only: what it rolls, dice notation with `{formula}` for numbers of the sheet
   * (ADR-050). The zone's label names the roll.
   */
  readonly roll?: string;
}

export interface Variable {
  /**
   * Stable across versions and renames: the values of a sheet are kept under it. A variable
   * missing from a newer version was removed; one with the same id and another name was renamed.
   */
  readonly id: string;
  /** What formulas call it (7.6): lowercase letters, digits and underscores. */
  readonly name: string;
  /** What the player reads. */
  readonly label: string;
  readonly type: VariableType;
  /**
   * Only on a number: what it is worked out as (ADR-049), from the other variables, instead of
   * being typed. Absent on a variable the player fills.
   */
  readonly formula?: string;
}

export interface TemplateVersion {
  readonly format: typeof TEMPLATE_FORMAT;
  /** From 1, one after the other. */
  readonly number: number;
  /** ISO 8601. */
  readonly createdAt: string;
  /** What changed, for the player; may be empty. */
  readonly note: string;
  readonly pdf: PdfRef;
  readonly zones: readonly Zone[];
  readonly variables: readonly Variable[];
}

/** A template of the library: its versions, from the first to the latest. */
export interface StoredTemplate {
  readonly id: string;
  readonly name: string;
  /** ISO 8601. */
  readonly createdAt: string;
  readonly updatedAt: string;
  /** At least one. */
  readonly versions: readonly TemplateVersion[];
}

export const latestVersion = (template: StoredTemplate): TemplateVersion =>
  template.versions[template.versions.length - 1]!;
