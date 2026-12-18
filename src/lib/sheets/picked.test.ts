import { describe, expect, it } from 'vitest';
import { decodePicked, pickFailure } from './picked';

function framed(name: string, bytes: number[]): ArrayBuffer {
  const text = new TextEncoder().encode(name);
  const out = new Uint8Array(4 + text.length + bytes.length);
  new DataView(out.buffer).setUint32(0, text.length);
  out.set(text, 4);
  out.set(bytes, 4 + text.length);
  return out.buffer;
}

describe('picked PDF message', () => {
  it('reads the name and the file', () => {
    const picked = decodePicked(framed('Élodie – fiche.pdf', [37, 80, 68, 70]));
    expect(picked?.name).toBe('Élodie – fiche.pdf');
    expect([...(picked?.bytes ?? [])]).toEqual([37, 80, 68, 70]);
  });

  it('takes an empty message for a closed dialog', () => {
    expect(decodePicked(new ArrayBuffer(0))).toBeUndefined();
  });

  it('refuses a message cut short', () => {
    expect(() => decodePicked(new ArrayBuffer(2))).toThrow('truncated');
    expect(() => decodePicked(framed('abc', []).slice(0, 5))).toThrow('truncated');
  });
});

describe('pick failures', () => {
  it('knows the three reasons and treats anything else as unreadable', () => {
    expect(pickFailure('tooLarge')).toBe('tooLarge');
    expect(pickFailure('notPdf')).toBe('notPdf');
    expect(pickFailure('unreadable')).toBe('unreadable');
    expect(pickFailure(new Error('boom'))).toBe('unreadable');
  });
});
