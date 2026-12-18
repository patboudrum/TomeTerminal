/** Templates for the tests: valid ones, to be spoiled one field at a time. */
import { TEMPLATE_FORMAT, type PdfRef, type TemplateVersion, type Zone } from '../template/types';

export const HASH = 'a'.repeat(64);

export const pdfRef = (over: Partial<PdfRef> = {}): PdfRef => ({
  file: 'file-1',
  hash: HASH,
  size: 1234,
  name: 'Feuille.pdf',
  pages: [
    { width: 595, height: 842 },
    { width: 595, height: 842 }
  ],
  ...over
});

export const zone = (over: Partial<Zone> = {}): Zone => ({
  id: 'z1',
  page: 0,
  rect: { x: 10, y: 20, width: 100, height: 30 },
  kind: 'text',
  variable: 'v-name',
  label: 'Nom',
  align: 'left',
  fontSize: null,
  locked: false,
  ...over
});

export const version = (over: Partial<TemplateVersion> = {}): TemplateVersion => ({
  format: TEMPLATE_FORMAT,
  number: 1,
  createdAt: '2026-12-18T12:00:00.000Z',
  note: '',
  pdf: pdfRef(),
  zones: [
    zone(),
    zone({
      id: 'z2',
      page: 1,
      kind: 'checkbox',
      variable: 'v-inspired',
      label: '',
      rect: { x: 5, y: 5, width: 12, height: 12 }
    })
  ],
  variables: [
    { id: 'v-name', name: 'nom', label: 'Nom du personnage', type: 'text' },
    { id: 'v-inspired', name: 'inspire', label: 'Inspiration', type: 'boolean' },
    { id: 'v-hp', name: 'pv', label: 'Points de vie', type: 'number' }
  ],
  ...over
});
