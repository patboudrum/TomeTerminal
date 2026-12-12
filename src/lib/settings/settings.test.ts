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

  it('keeps only known preferences of the right type', () => {
    const document = {
      skin: 'parchment',
      density: 3,
      fontScale: 1.3,
      animations: false,
      dataDir: null,
      extra: 'x'
    };
    expect(readPreferences(document)).toEqual({
      skin: 'parchment',
      fontScale: 1.3,
      animations: false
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
    expect((await store.load()).preferences).toEqual({ skin: 'fantasy', dataDir: '/synced' });
    await Promise.all([store.save({ skin: 'parchment' }), store.save({ locale: 'en' })]);
    expect(JSON.parse(io.writes.at(-1) ?? '')).toEqual({
      dataDir: '/synced',
      future: { a: 1 },
      skin: 'parchment',
      locale: 'en'
    });
  });

  it('removes a key set back to its default', async () => {
    const io = memoryIO('{"locale":"en","dataDir":"/synced","future":1}');
    const store = createSettingsStore(io);
    await store.load();
    await store.save({ locale: undefined, dataDir: undefined });
    expect(JSON.parse(io.writes.at(-1) ?? '')).toEqual({ future: 1 });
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

describe('table tags preference', () => {
  it('keeps a list of names', () => {
    expect(readPreferences({ tableTags: ['Fantasy', ''] })).toEqual({ tableTags: ['Fantasy', ''] });
  });

  it.each([['Fantasy'], [[1]], [{}]])('ignores %j', (tableTags) => {
    expect(readPreferences({ tableTags })).toEqual({});
  });
});
