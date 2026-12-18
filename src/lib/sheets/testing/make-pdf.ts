/** A small valid PDF of our own, for tests and the smoke test: no real sheet is ever kept in the repository. */
export interface MadePage {
  /** In PDF points (1/72 inch). */
  readonly width?: number;
  readonly height?: number;
  /** Degrees, a multiple of 90. */
  readonly rotate?: number;
  /** Written in large black letters, so that a render has something to show. */
  readonly text?: string;
}

const ascii = (text: string) => text.replace(/[^\x20-\x7e]/g, '?').replace(/([\\()])/g, '\\$1');

export function makePdf(pages: readonly MadePage[] = [{}]): Uint8Array {
  // Objects: 1 catalog, 2 page tree, 3 font, then a page and its content per page.
  const objects: string[] = [];
  const first = (index: number) => 4 + 2 * index;
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Count ${pages.length} /Kids [${pages
    .map((_, index) => `${first(index)} 0 R`)
    .join(' ')}] >>`;
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  pages.forEach((page, index) => {
    const { width = 612, height = 792, rotate = 0, text = `Page ${index + 1}` } = page;
    const content = `0 0 1 rg 20 20 100 40 re f 0 g BT /F1 48 Tf 40 ${height / 2} Td (${ascii(text)}) Tj ET`;
    objects[first(index)] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Rotate ${rotate} ` +
      `/Resources << /Font << /F1 3 0 R >> >> /Contents ${first(index) + 1} 0 R >>`;
    objects[first(index) + 1] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
  });

  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (let number = 1; number < objects.length; number++) {
    offsets[number] = out.length;
    out += `${number} 0 obj\n${objects[number]}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let number = 1; number < objects.length; number++) {
    out += `${String(offsets[number]).padStart(10, '0')} 00000 n \n`;
  }
  out += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}
