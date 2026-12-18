/**
 * A template pack (ADR-053): the zones and the variables of a template, as one JSON file that
 * can be shared. It holds **no PDF**, not a page of it, only where the zones are and the PDF's
 * fingerprint: whoever imports it must have the very file (the fingerprint says so), which the
 * sheet's publisher is free not to give away. Nothing in a pack is trusted: it goes through the
 * same validation as a version read from the database.
 */
import { TemplateError, type TemplateErrorCode } from '../template/errors';
import { parseVersion } from '../template/parse';
import {
  TEMPLATE_FORMAT,
  TEMPLATE_LIMITS,
  latestVersion,
  type PageSize,
  type PdfRef,
  type StoredTemplate,
  type TemplateVersion,
  type Variable,
  type Zone
} from '../template/types';

/** Marks a JSON file as a template pack. */
export const PACK_KIND = 'tome-terminal/sheet-template';
export const PACK_FORMAT = 1;

/** Largest file read as a pack, in characters: far above any sheet's zones. */
export const PACK_LIMITS = { chars: 3_000_000 } as const;

export type PackErrorCode =
  | 'tooLarge'
  | 'notJson'
  | 'notPack'
  | 'unsupportedFormat'
  | 'invalidName'
  /** The content is not a valid template; `reason` says why. */
  | 'invalid'
  /** The PDF is not the one the pack was made for. */
  | 'hash';

export class PackError extends Error {
  constructor(
    readonly code: PackErrorCode,
    /** What was wrong with the content, for `invalid`. */
    readonly reason?: TemplateErrorCode
  ) {
    super(`Cannot use the template pack: ${code}${reason ? ` (${reason})` : ''}`);
    this.name = 'PackError';
  }
}

/** The PDF a pack is for, as far as a file can be recognised: no name of a copy, no path. */
export interface PackPdf {
  /** SHA-256 in hexadecimal. */
  readonly hash: string;
  readonly size: number;
  /** The name the file had where the pack was made, to help find it. */
  readonly name: string;
  /** Size of every page, in points. */
  readonly pages: readonly PageSize[];
}

export interface TemplatePack {
  readonly format: typeof PACK_FORMAT;
  readonly kind: typeof PACK_KIND;
  readonly name: string;
  /** What this version of the template is or changes; may be empty. */
  readonly note: string;
  readonly pdf: PackPdf;
  readonly zones: readonly Zone[];
  readonly variables: readonly Variable[];
}

/** A date to give a version that is checked but not kept; any valid one does. */
const CHECKED_AT = '1970-01-01T00:00:00.000Z';
/** A name of a copy that passes the check; nothing is read from it. */
const NO_COPY = 'pack';

/** The version a pack stands for, validated against a PDF (the real one, once known). */
export function versionFromPack(
  pack: TemplatePack,
  pdf: Pick<PdfRef, 'file' | 'pages'> & Partial<PdfRef>,
  createdAt: string
): TemplateVersion {
  try {
    return parseVersion({
      format: TEMPLATE_FORMAT,
      number: 1,
      createdAt,
      note: pack.note,
      pdf: { ...pack.pdf, ...pdf },
      zones: pack.zones,
      variables: pack.variables
    });
  } catch (error) {
    if (error instanceof TemplateError) throw new PackError('invalid', error.code);
    throw error;
  }
}

/** The pack of a template's latest version: earlier versions are what sheets were made on, not what is shared. */
export function packOf(template: StoredTemplate): TemplatePack {
  const { pdf, note, zones, variables } = latestVersion(template);
  return {
    format: PACK_FORMAT,
    kind: PACK_KIND,
    name: template.name,
    note,
    pdf: { hash: pdf.hash, size: pdf.size, name: pdf.name, pages: pdf.pages },
    zones,
    variables
  };
}

export const writePack = (pack: TemplatePack): string => `${JSON.stringify(pack, null, 2)}\n`;

/** The pack a file holds; throws `PackError`. Everything in it is checked and copied. */
export function readPack(text: string): TemplatePack {
  if (text.length > PACK_LIMITS.chars) throw new PackError('tooLarge');
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new PackError('notJson');
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new PackError('notPack');
  }
  const fields = data as Record<string, unknown>;
  if (fields.kind !== PACK_KIND) throw new PackError('notPack');
  if (fields.format !== PACK_FORMAT) throw new PackError('unsupportedFormat');
  const name = typeof fields.name === 'string' ? fields.name.trim() : '';
  if (!name || name.length > TEMPLATE_LIMITS.name) throw new PackError('invalidName');
  const pdf = (typeof fields.pdf === 'object' && fields.pdf !== null ? fields.pdf : {}) as Record<
    string,
    unknown
  >;
  const version = versionFromPack(
    { ...(fields as unknown as TemplatePack), pdf: pdf as unknown as PackPdf },
    { file: NO_COPY, pages: pdf.pages as PageSize[] },
    CHECKED_AT
  );
  return {
    format: PACK_FORMAT,
    kind: PACK_KIND,
    name,
    note: version.note,
    pdf: {
      hash: version.pdf.hash,
      size: version.pdf.size,
      name: version.pdf.name,
      pages: version.pdf.pages
    },
    zones: version.zones,
    variables: version.variables
  };
}
