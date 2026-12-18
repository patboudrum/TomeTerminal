/** Why a sheet cannot be exported: the PDF is not the one the version was made on. */
export class ExportError extends Error {
  constructor(readonly reason: 'mismatch' | 'encrypted' | 'unreadable') {
    super(`The sheet cannot be exported: ${reason}`);
    this.name = 'ExportError';
  }
}
