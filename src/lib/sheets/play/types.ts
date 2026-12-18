/**
 * A character sheet: what was typed on a version of a template. The PDF and the zones stay with
 * the template; a sheet holds only its values, under the id of each variable (ADR-048).
 */

/** What a variable holds: text, a number, or a tick (only a ticked box is kept). */
export type SheetValue = string | number | boolean;

/** Never every variable: one that was left empty is absent. */
export type SheetValues = Readonly<Record<string, SheetValue>>;

export const SHEET_LIMITS = {
  name: 100,
  /** Characters of a text value. */
  text: 5000,
  /** Largest magnitude of a number. */
  number: 1e12,
  /** Values of one sheet. */
  values: 2000,
  /** Characters of a variable id. */
  key: 100
} as const;

export interface CharacterSheet {
  readonly id: string;
  readonly name: string;
  /** The template of the library, and the version this sheet was made on. */
  readonly templateId: string;
  readonly templateVersion: number;
  readonly values: SheetValues;
  /** ISO 8601. */
  readonly createdAt: string;
  readonly updatedAt: string;
}
