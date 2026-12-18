/** SHA-256 of a file, in lowercase hexadecimal: what identifies a PDF whatever its name or place. */
export async function fingerprint(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** The first characters, in groups of four, to read and compare at a glance. */
export function shortFingerprint(hash: string, length = 16): string {
  return (hash.slice(0, length).match(/.{1,4}/g) ?? []).join(' ');
}
