import { describe, expect, it } from 'vitest';
import { parseSettings, readPreferences, serializeSettings } from './settings';
import { createSettingsStore } from './store';

function memoryIO(initial: string | null) {
  const writes: string[] = [];
  return {
    writes,
    load: async () => initial,
    save: async (text: string) => void writes.push(text)
  };
}

describe('parseSettings', () => {
  it('treats a missing file as empty settings', () => {
    expect(parseSettings(null)).toEqual({ document: {}, invalid: false });
  });

  it.each(['{ broken', '[1]', '"text"', ''])('flags %j as invalid', (text) => {
    expect(parseSettings(text)).toEqual({ document: {}, invalid: true });
  });

  it('keeps only textual preferences', () => {
    expect(readPreferences({ skin: 'parchment', density: 3, extra: 'x' })).toEqual({
      skin: 'parchment'
    });
  });

  it('writes readable JSON', () => {
    expect(serializeSettings({ skin: 'fantasy' })).toBe('{\n  "skin": "fantasy"\n}\n');
  });
});

describe('createSettingsStore', () => {
  it('merges changes and preserves unknown keys', async () => {
    const io = memoryIO('{"dataDir":"/synced","future":{"a":1},"skin":"fantasy"}');
    const store = createSettingsStore(io);
    expect((await store.load()).preferences).toEqual({ skin: 'fantasy' });
    await Promise.all([store.save({ skin: 'parchment' }), store.save({ locale: 'en' })]);
    expect(JSON.parse(io.writes.at(-1) ?? '')).toEqual({
      dataDir: '/synced',
      future: { a: 1 },
      skin: 'parchment',
      locale: 'en'
    });
  });

  it('writes nothing before the file was read', async () => {
    const io = memoryIO('{"dataDir":"/synced"}');
    await expect(createSettingsStore(io).save({ locale: 'en' })).rejects.toThrow();
    expect(io.writes).toEqual([]);
  });

  it('keeps writing after a failed write', async () => {
    let fail = true;
    const writes: string[] = [];
    const store = createSettingsStore({
      load: async () => null,
      save: async (text) => {
        if (fail) throw new Error('disk full');
        writes.push(text);
      }
    });
    await store.load();
    await expect(store.save({ locale: 'en' })).rejects.toThrow('disk full');
    fail = false;
    await store.save({ skin: 'parchment' });
    expect(JSON.parse(writes[0] ?? '')).toEqual({ locale: 'en', skin: 'parchment' });
  });
});
