/** A size of a model in the unit a person reads it in (Ollama counts in powers of ten). */
export function readableSize(bytes: number): { value: number; unit: 'megabyte' | 'gigabyte' } {
  return bytes >= 1e9
    ? { value: bytes / 1e9, unit: 'gigabyte' }
    : { value: bytes / 1e6, unit: 'megabyte' };
}
