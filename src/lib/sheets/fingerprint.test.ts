import { describe, expect, it } from 'vitest';
import { fingerprint, shortFingerprint } from './fingerprint';

describe('fingerprint', () => {
  it('is the SHA-256 of the bytes', async () => {
    expect(await fingerprint(new TextEncoder().encode('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
    expect(await fingerprint(new Uint8Array())).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    );
  });

  it('does not depend on the name, only on the content', async () => {
    const a = await fingerprint(new Uint8Array([1, 2, 3]));
    expect(await fingerprint(new Uint8Array([1, 2, 3]))).toBe(a);
    expect(await fingerprint(new Uint8Array([1, 2, 4]))).not.toBe(a);
  });

  it('is shortened in groups of four', () => {
    expect(shortFingerprint('ba7816bf8f01cfea414140de')).toBe('ba78 16bf 8f01 cfea');
    expect(shortFingerprint('ba78', 16)).toBe('ba78');
    expect(shortFingerprint('')).toBe('');
  });
});
