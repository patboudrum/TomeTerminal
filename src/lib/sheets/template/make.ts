/** Making templates and their versions: pure, so that the service only has to store the result. */
import { CSS_UNITS } from '../pdf';
import type { Size } from '../zoom';
import { fitsPage } from './parse';
import {
  TEMPLATE_FORMAT,
  latestVersion,
  type PageSize,
  type PdfRef,
  type StoredTemplate,
  type TemplateVersion
} from './types';

/** The pages as the viewer measures them (CSS pixels at 100 %) in points, to 1/100. */
export function pageSizesInPoints(sizes: readonly Size[]): PageSize[] {
  const points = (pixels: number) => Math.round((pixels / CSS_UNITS) * 100) / 100;
  return sizes.map(({ width, height }) => ({ width: points(width), height: points(height) }));
}

/** A version with nothing on its pages yet. */
export function firstVersion(pdf: PdfRef, createdAt: string): TemplateVersion {
  return { format: TEMPLATE_FORMAT, number: 1, createdAt, note: '', pdf, zones: [], variables: [] };
}

export interface NextVersion {
  readonly version: TemplateVersion;
  /** Zones left behind because the new PDF has no such page, or one too small for them. */
  readonly dropped: number;
}

/**
 * The version that follows `template`'s latest on `pdf`: same variables, and the zones that
 * still fit. The same PDF as before is the same copy of it.
 */
export function nextVersion(
  template: StoredTemplate,
  pdf: PdfRef,
  createdAt: string,
  note = ''
): NextVersion {
  const previous = latestVersion(template);
  const zones = previous.zones.filter((zone) => {
    const page = pdf.pages[zone.page];
    return page !== undefined && fitsPage(zone.rect, page);
  });
  const sameFile = pdf.hash === previous.pdf.hash;
  return {
    version: {
      format: TEMPLATE_FORMAT,
      number: previous.number + 1,
      createdAt,
      note,
      pdf: sameFile ? previous.pdf : pdf,
      zones,
      variables: previous.variables
    },
    dropped: previous.zones.length - zones.length
  };
}

export function newTemplate(
  id: string,
  name: string,
  version: TemplateVersion,
  now: string
): StoredTemplate {
  return { id, name: name.trim(), createdAt: now, updatedAt: now, versions: [version] };
}

/** The files a template keeps, once each: its versions may share one. */
export const filesOf = (template: StoredTemplate): string[] => [
  ...new Set(template.versions.map((version) => version.pdf.file))
];
