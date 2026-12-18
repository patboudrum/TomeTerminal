export type TemplateErrorCode =
  | 'unsupportedFormat'
  | 'invalidField'
  | 'tooMany'
  | 'duplicate'
  | 'unknownVariable'
  | 'mismatch'
  | 'invalidFormula'
  | 'invalidRoll'
  | 'outOfPage';

export interface TemplateErrorDetail {
  /** Dotted path of the rejected field. */
  readonly field?: string;
  /** Index of the rejected zone, variable or page. */
  readonly index?: number;
}

/** A rejected template. The interface translates `code`. */
export class TemplateError extends Error {
  readonly field: string | undefined;
  readonly index: number | undefined;

  constructor(
    readonly code: TemplateErrorCode,
    detail: TemplateErrorDetail = {}
  ) {
    super(
      `Invalid template (${code}${detail.field ? ` in ${detail.field}` : ''}${
        detail.index === undefined ? '' : ` #${detail.index}`
      })`
    );
    this.name = 'TemplateError';
    this.field = detail.field;
    this.index = detail.index;
  }
}

/** The version a sheet was made on is not edited: a newer one is made instead (ADR-048). */
export class VersionLockedError extends Error {
  constructor() {
    super('A sheet uses this version of the template');
    this.name = 'VersionLockedError';
  }
}
